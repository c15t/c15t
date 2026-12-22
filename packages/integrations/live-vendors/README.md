# Live vendor monitor

Live browser probes for every built-in `@c15t/integrations` integration, run every
six hours and on pushes to the publishing branches by
`.github/workflows/script-vendor-monitor.yml` (issue
[#899](https://github.com/c15t/c15t/issues/899)). Unlike the jsdom contract
tests in `src/`, these probes load the **real** vendor loader scripts in real
Chromium, so they catch remote loader changes that static tests cannot — like
the Microsoft Clarity loader change that silently broke bootstrap assumptions.

## Running locally

The probes import `#inline-start` from this package's `dist/`, so build
integrations and its dependencies first:

```sh
bun turbo run build --filter=@c15t/integrations
bunx playwright install --with-deps chromium
```

Then:

```sh
# All vendors
bun run --filter @c15t/integrations test:live-vendors

# One vendor
bun run --filter @c15t/integrations test:live-vendors -- --vendor microsoft-clarity

# Custom report path
bun run --filter @c15t/integrations test:live-vendors -- --report ./report.json
```

The runner exits non-zero when any probed vendor fails and always writes a
JSON report (`live-vendors-report.json` by default, gitignored).

## What a probe asserts

Each vendor runs through five phases in a fresh browser context, with one
retry before a failure is reported:

1. **consent** — with denied consent, the script must not load and no loader
   request may leave the page. `alwaysLoad` vendors (which manage consent
   internally) instead get a denied-consent **egress assertion** in an
   isolated context: the script loads, and the probe asserts zero requests to
   the vendor's collection endpoints and no vendor cookies/localStorage
   (per-vendor violation lists in `vendors.ts`; consent-safe traffic like
   Google Consent Mode pings and opt-out markers is excluded by design).
2. **bootstrap** — immediately after `loadScripts()` with granted consent,
   the manifest's queue stubs/globals must exist (before the network answers).
3. **load** — the real vendor loader must respond. `full` tier requires a
   2xx JavaScript response; `loader-only` accepts any HTTP answer, including
   Chromium ORB-filtered error pages, because placeholder ids are rejected by
   some vendors (GTM 404s, Clarity answers 204).
4. **runtime** — the real vendor runtime must initialize, polled for up to
   10s. Always asserted at `full` tier, and also for any `loader-only` vendor
   that declares `runtimeCheck` or `runtimeReplacedGlobals`.
5. **network** — every third-party request outside the loader allowlist is
   answered with an empty 204, so probes never send real analytics data. The
   count is reported.

Probe tiers are declared per vendor in `vendors.ts` with a comment justifying
anything below `full`. Vendors that cannot be probed at all use `skip` with a
`skipReason` so coverage gaps stay visible in the report instead of silently
disappearing.

## GitHub issue lifecycle

`manage-issues.ts` matches each result to an open issue by its full title.
The default is `[vendor-script-monitor] <vendor> live script contract failed`.
If a probe changes what a pass proves, give it a distinct `contract` name.
For example, `customer-io (standalone SDK)` cannot update or close an issue
about the old `customer-io` regional snippet. Maintainers can retire the
old issue separately.

The monitor updates an issue when the failing phases change and closes it
when the same check passes. Focused runs only touch the checks they ran.
Tests in `report.test.ts` cover these decisions.

## Files

- `types.ts` — probe config, harness protocol, and report types
- `vendors.ts` — per-vendor probe configs (shared by runner and harness)
- `harness/entry.ts` — browser-side harness bundled by `Bun.build`, drives
  the production `c15t` script loader inside the probed page
- `runner.ts` — Playwright orchestration, phase assertions, JSON report
- `report.ts` — pure report/issue helpers (unit-tested)
- `manage-issues.ts` — GitHub issue sync used by the workflow

## Known limitations

- Customer.io's regional snippet requires an active JavaScript source. The
  monitor has no test source, so it loads the published standalone SDK from
  jsDelivr and serves project settings locally with no destinations. A pass
  means the SDK replaced the queue and initialized after consent. It says
  nothing about a particular write key, regional snippet or event delivery.
- `loader-only` vendors that declare neither `runtimeCheck` nor a nonempty
  `runtimeReplacedGlobals` list get bootstrap, consent, and endpoint-reachability
  coverage without runtime validation. Upgrading them to `full` needs real
  test account ids provided as repo secrets, tracked as a follow-up.
- Loader body provenance is limited to 2 MiB of decoded bytes. Browser capture
  also requires a valid `Content-Length` within that limit and no compression,
  because Playwright cannot stream response bodies. Missing, oversized, or
  unreadable bodies omit the hash and byte count while retaining HTTP metadata.
  These limits apply to provenance capture, not Chromium's script execution.
- The runner needs `--tsconfig-override live-vendors/tsconfig.json` (already
  baked into the package scripts) because Bun otherwise applies the package
  tsconfig's `c15t → dist-types` path mapping at runtime.
- That tsconfig maps `~/*` to `../../core/src/*`. `stub-contract.test.ts`
  reaches `src/e2e-test-utils.ts`, which imports the core script loader by
  relative path, so core's own `~/*` sources join this project's type program.
  The package tsconfig sidesteps this by excluding `e2e-test-utils.ts`
  outright; excluding it here would leave the meta-test untyped instead. Keep
  the mapping narrow — Bun reads these paths at runtime too, so adding a
  `c15t` entry here would point the runner at `.d.ts` files.
