## @c15t/backend@3.4.1

### Serve self-hosted scripts with Turbopack

Next.js Server Components can now import `@c15t/backend` without a CSS
build error. The script routes read the installed `@c15t/browser` files
without requiring `serverExternalPackages` or embedding them in server
JavaScript. Standalone deployments must include those files.

## @c15t/backend@3.4.0

### Build self-hosted Next.js routes with one database driver

Turbopack can now bundle `@c15t/backend` when you install only the driver
for your database. You can remove `@c15t/backend` from `serverExternalPackages`
if you added it to work around missing driver errors.

### Add Cloudflare D1 support

`@c15t/backend` accepts `database: { dialect: 'd1', db }`, where `db` is a
Worker's D1 binding, and runs on Cloudflare Workers with the optional
`@effect/sql-d1` driver. D1 has no interactive transactions, so writes that
other databases commit together, such as an identity link and its audit row,
run as one D1 batch. Migrations recognize D1 when you pass a client layer
created with `toLayer`. If migration 7 needs to rebuild the decision table,
it stops when `consent` has triggers to protect existing links.
Schema adoption skips D1's reserved `_cf_*` tables.

`c15t self-host migrate` migrates a D1 database described by
`{ dialect: 'd1', binding, wranglerConfigPath }`. It opens the binding through
Wrangler, an optional peer dependency, and follows the binding's `remote` flag
to choose the local or the Cloudflare database.

Schema adoption on SQLite now excludes internal tables by exact name prefix, so
it no longer skips application tables whose names match `_cf_` as a `like`
pattern.

### Choose a consent SDK by who runs the backend

The setup guides now point new managed apps to the Inth SDK and show how to
self-host the c15t community edition. Existing c15t apps can keep their SDK
and backend URL, including Inth hosting. The c15t CLI setup prompt now
leaves v2 installs in place unless you ask for an upgrade.

### Revalidate scripts and manifests behind a CDN

The backend script routes and public manifest routes now return `304` when a CDN
adds `W/` to a matching `ETag`. They also accept a matching tag in an
`If-None-Match` list or the wildcard `*`.

## @c15t/backend@3.2.0

### Stricter input on subject writes: JSON bodies, trusted domains and verified links

`POST /subjects` and `PATCH /subjects/:id` accept JSON bodies only. A request
with another `Content-Type`, or none, gets `415 UNSUPPORTED_MEDIA_TYPE` and
writes nothing. 2.x backends refused these bodies in their request validators,
and the c15t clients and `@c15t/node-sdk` send JSON.

A save's `domain` must be 1 to 253 characters with no control characters.
Other values get `400 INPUT_VALIDATION_FAILED`.

With `trustedOrigins` set, a save's `domain` must be a host the list covers.
Other saves get `400 DOMAIN_NOT_ALLOWED` and create no row. This applies to
same-origin saves too, so list every site that saves consent, including the
one the backend is mounted on. Only an entry's host counts, so
`localhost:3000` covers `localhost`, and `*` covers every site. Empty or
absent `trustedOrigins` accepts any domain.

Save domains may include a port, including the default HTTPS port `:443`.

`identityToken.requireVerifiedLinks`, off by default, stores identity links
only when an API key or identity token proves them. `PATCH /subjects/:id`
without either gets `401 IDENTITY_TOKEN_REQUIRED` and creates nothing. A save
still records its consent, without the external ID.

`@c15t/node-sdk` types the new codes: `subjects.create` can return
`DOMAIN_NOT_ALLOWED`, and `subjects.identify` can return
`IDENTITY_TOKEN_REQUIRED`.

### Stop bundling docs in `@c15t/backend` and `@c15t/cli`

The packages no longer ship `docs/`, `AGENTS.md` or `SKILL.md`. These Markdown
files added size to every install and deploy without being read at runtime.
Read the docs at [c15t.com/docs](https://c15t.com/docs) or through
[llms.txt](https://c15t.com/docs/llms.txt).

### Accept consent saves from clocks a little ahead of the server

`POST /subjects` refused a save with 400 `INPUT_VALIDATION_FAILED` when
`givenAt`, a category receipt's `confirmedAt` or `vendorChoice.confirmedAt` was
later than the backend's clock by any amount. A visitor whose clock ran a few
hundred milliseconds ahead lost the live save, and the backend held no record
unless the visitor loaded another page. The backend now accepts these times up
to ten minutes ahead, the same tolerance it allows a replayed save, and records
them as sent. A time further ahead is still refused.

### Record the tenant on identity-link audit entries

On an instance configured with a `tenantId`, `PATCH /subjects/:id` wrote its
`identify_user` audit entry with a NULL tenant, while the subject and the
`consent_given` entry carried the configured one. Identity-link entries now
carry the tenant too. Entries written before this fix keep a NULL tenant; their
subject's `tenantId` identifies the tenant they belong to.

### Give every visitor a subject ID from the first page load

A browser runtime now has `snapshot.subject.subjectId` from the first
snapshot, before the visitor decides anything. Before, the ID appeared only
at the first save. You can link activity to a visitor from the first page
load and still find it when they opt out.

- Persistence stores the ID in a new `<storageKey>-sid` cookie and
  localStorage key (`c15t-sid` by default). The first save records the same
  ID with the choice.
- The ID alone is not a choice. The banner still shows and `hasConsented()`
  stays `false` until the visitor decides.
- `clear()`, a revocation and `clearOnRevocation` patterns keep the ID.
  `kernel.set.subjectId(null)` starts over with a new one.
- An ID a tab generated, or read from `c15t-sid` alone, follows one another
  tab stores until this tab saves or identifies the visitor. IDs the app or
  the server supplies, IDs the stored records carry when the page loads, and
  a new ID `set.subjectId(null)` writes into existing records do not follow.
  `subject:resolved` now carries `previousSubjectId`, the ID it replaced, so
  you can move anything recorded under the old one.
- With `persistence: false`, the ID lives in memory and each page load gets a
  new one.

`identify()` works before the first save. `PATCH /subjects/:id` in
`@c15t/backend` now creates the subject and links the identity in one request
when no save has created the subject yet. Before, the link needed a save
first. Like `POST /subjects`, it needs no API key. The backend has no rate or
body-size limit of its own, so set them in front of it; see the self-host
configuration guide. The client treats a `404` from an older self-hosted
backend as success and sends the identity with the next save.

### Validate identity links before writing, and skip repeated links

`PATCH /subjects/:id` now checks that `externalId` and `identityProvider` are
strings before it writes anything. Other values get a 400 with
`INPUT_VALIDATION_FAILED`. Before, a number or an object could create the
subject and then fail the link, with a misleading 409 or a 500, or store the
value as text such as `"[object Object]"`.

Creating a subject and linking it now happen in one transaction. A link the
database rejects leaves no subject behind.

A link that matches the stored identity, provider and verification state writes
nothing, so client retries no longer add an `identify_user` audit entry each
time. A link that verifies the identity or changes the provider is still stored
and audited.

### Rewrite npm descriptions for search

npm search scores a phrase in the description far above the same words in
keywords or the README. Each package description now names the phrases
people search for that package: "cookie banner", "cookie consent manager",
"consent management platform" and "Google Consent Mode v2" on `c15t`,
"React cookie banner" on `@c15t/react`, "Vue cookie consent" on `@c15t/vue`,
and so on. `c15t` keeps "The open standard for cookie banners". Supporting
packages describe their role in c15t instead of repeating the main
package's phrases. Keyword lists are shorter. No code changes.

## @c15t/backend@3.2.0-canary.0 (canary)

### Rewrite npm descriptions for search

npm search scores a phrase in the description far above the same words in
keywords or the README. Each package description now names the phrases
people search for that package: "cookie banner", "cookie consent manager",
"consent management platform" and "Google Consent Mode v2" on `c15t`,
"React cookie banner" on `@c15t/react`, "Vue cookie consent" on `@c15t/vue`,
and so on. `c15t` keeps "The open standard for cookie banners". Supporting
packages describe their role in c15t instead of repeating the main
package's phrases. Keyword lists are shorter. No code changes.

### Give every visitor a subject ID from the first page load

A browser runtime now has `snapshot.subject.subjectId` from the first
snapshot, before the visitor decides anything. Before, the ID appeared only
at the first save. You can link activity to a visitor from the first page
load and still find it when they opt out.

- Persistence stores the ID in a new `<storageKey>-sid` cookie and
  localStorage key (`c15t-sid` by default). The first save records the same
  ID with the choice.
- The ID alone is not a choice. The banner still shows and `hasConsented()`
  stays `false` until the visitor decides.
- `clear()`, a revocation and `clearOnRevocation` patterns keep the ID.
  `kernel.set.subjectId(null)` starts over with a new one.
- An ID a tab generated, or read from `c15t-sid` alone, follows one another
  tab stores until this tab saves or identifies the visitor. IDs the app or
  the server supplies, IDs the stored records carry when the page loads, and
  a new ID `set.subjectId(null)` writes into existing records do not follow.
  `subject:resolved` now carries `previousSubjectId`, the ID it replaced, so
  you can move anything recorded under the old one.
- With `persistence: false`, the ID lives in memory and each page load gets a
  new one.

`identify()` works before the first save. `PATCH /subjects/:id` in
`@c15t/backend` now creates the subject and links the identity in one request
when no save has created the subject yet. Before, the link needed a save
first. Like `POST /subjects`, it needs no API key. The backend has no rate or
body-size limit of its own, so set them in front of it; see the self-host
configuration guide. The client treats a `404` from an older self-hosted
backend as success and sends the identity with the next save.

### Record the tenant on identity-link audit entries

On an instance configured with a `tenantId`, `PATCH /subjects/:id` wrote its
`identify_user` audit entry with a NULL tenant, while the subject and the
`consent_given` entry carried the configured one. Identity-link entries now
carry the tenant too. Entries written before this fix keep a NULL tenant; their
subject's `tenantId` identifies the tenant they belong to.

### Validate identity links before writing, and skip repeated links

`PATCH /subjects/:id` now checks that `externalId` and `identityProvider` are
strings before it writes anything. Other values get a 400 with
`INPUT_VALIDATION_FAILED`. Before, a number or an object could create the
subject and then fail the link, with a misleading 409 or a 500, or store the
value as text such as `"[object Object]"`.

Creating a subject and linking it now happen in one transaction. A link the
database rejects leaves no subject behind.

A link that matches the stored identity, provider and verification state writes
nothing, so client retries no longer add an `identify_user` audit entry each
time. A link that verifies the identity or changes the provider is still stored
and audited.

## @c15t/backend@3.1.0

### Clearer npm descriptions and keywords

Each package's npm description now says what it does in the words people
search for, such as cookie consent, cookie banner, GDPR, Google Consent Mode v2
and IAB TCF. Keywords add common search terms while preserving existing
framework, brand and integration terms. The schema and UI packages now link
to their directories in the repository. Framework, browser and core READMEs
now explain how consent policies handle GDPR and other privacy laws before
the setup instructions.

### Support Google Additional Consent

IAB TCF setups can pass consent to Google ad tech providers that are not on
the Global Vendor List. List their Google ATP IDs in the manifest's
`iab.additionalConsent.providers`: the self-hosted backend loads their names
and privacy policies like the vendor list, caches them and sends them in
`/init`, and framework servers and browsers that resolve `/init` from the
manifest load them the same way. Setups without such a backend can pass
`additionalConsent.providers` to the browser instead. The React, Vue, Svelte
and script-tag preference centres show each provider with its privacy policy
and a consent switch, and the banner's partner count includes them.

`__tcfapi` returns an Additional Consent v2 string as `addtlConsent` beside
`tcString`, for example `2~89~dv.2572`. A provider counts as consented only
when its switch is on and the visitor consented to TCF purposes 1, 3 and 4.
c15t stores the string in the `addtl_consent` cookie and localStorage entry
with the TC String, restores it for returning visitors, and removes it when it
withdraws the TC String. Consent saves send it with the TC String, and the
self-hosted backend records it in a new `consent.addtlConsent` column. Run the
backend migrations to add the column. Provider names and policy links load from
`https://gvl.inth.app/additional-consent` unless an endpoint is configured.
The backend keeps serving the last list it loaded when that endpoint fails.

`IABPreferenceCenterTranslations.vendorList` gains two required keys,
`adTechProvidersHeading` and `adTechProvidersNotice`, translated for every
built-in locale. Custom translation sets need both.

## @c15t/backend@3.1.0-canary.0 (canary)

### Support Google Additional Consent

IAB TCF setups can pass consent to Google ad tech providers that are not on
the Global Vendor List. List their Google ATP IDs in the manifest's
`iab.additionalConsent.providers`: the self-hosted backend loads their names
and privacy policies like the vendor list, caches them and sends them in
`/init`, and framework servers and browsers that resolve `/init` from the
manifest load them the same way. Setups without such a backend can pass
`additionalConsent.providers` to the browser instead. The React, Vue, Svelte
and script-tag preference centres show each provider with its privacy policy
and a consent switch, and the banner's partner count includes them.

`__tcfapi` returns an Additional Consent v2 string as `addtlConsent` beside
`tcString`, for example `2~89~dv.2572`. A provider counts as consented only
when its switch is on and the visitor consented to TCF purposes 1, 3 and 4.
c15t stores the string in the `addtl_consent` cookie and localStorage entry
with the TC String, restores it for returning visitors, and removes it when it
withdraws the TC String. Consent saves send it with the TC String, and the
self-hosted backend records it in a new `consent.addtlConsent` column. Run the
backend migrations to add the column. Provider names and policy links load from
`https://gvl.inth.app/additional-consent` unless an endpoint is configured.
The backend keeps serving the last list it loaded when that endpoint fails.

`IABPreferenceCenterTranslations.vendorList` gains two required keys,
`adTechProvidersHeading` and `adTechProvidersNotice`, translated for every
built-in locale. Custom translation sets need both.

## @c15t/backend@3.0.0

### c15t v3

c15t v3 is stable and published under the `latest` tag. See the
[3.0.0 changelog](https://c15t.com/changelog/3.0.0) for new features, breaking
changes and upgrade guides.

## @c15t/backend@3.0.0-alpha.10 (alpha)

### Install the OpenAPI packages the backend loads at runtime

`@c15t/backend` now depends on `@hono/standard-validator`,
`@standard-community/standard-json`, `@standard-community/standard-openapi`,
`quansync` and `@valibot/to-json-schema`. Its OpenAPI layer loads them but
lists them only as peers. pnpm skipped the optional ones and Yarn skipped all
of them, so the backend failed with `ERR_MODULE_NOT_FOUND` before serving a
request. Without `@valibot/to-json-schema`, which no package manager installs
on its own, `/spec.json` returned a 500.

### Link v3 package docs to v3.c15t.com

The `AGENTS.md` files and bundled docs in v3 packages linked to `c15t.com`,
which documents v2. Those links now point at `v3.c15t.com`, so an agent that
follows them from `node_modules` reads docs for the installed version.

### Send cross-origin `/init` without a CORS preflight

A browser calling a backend on another origin no longer waits for an
`OPTIONS` preflight before `GET /init`. On a first visit that saves a round
trip before the banner shows, about 150 ms on desktop and more on mobile.

The client version, policy contract, country, region and GPC overrides and
the experiment arm now travel as query parameters instead of `x-c15t-*`
headers: `v`, `contract`, `country`, `region`, `gpc` and `experiment`, as in
`/init?v=3.0.0&country=GB`. `Accept-Language` stays a header. The hosted
transport, the inline prefetch script, the early init in Next.js and the IAB
vendor-list reference all build the same request. Server-to-server init calls
keep the headers.

The journey parameters lose their prefix too: `c15tJourney`,
`c15tJourneyScope` and `c15tStored` are now `journey`, `journeyScope` and
`stored`, on both `/init` and `POST /subjects`. `@c15t/backend` still reads the
old names from `3.0.0-alpha.8` and `alpha.9` clients.

c15t reserves these names on an init URL. If a custom `initURL` already
carries one, c15t replaces it with its own value, so each name appears once.

`/init` now defaults to `credentials: 'same-origin'`: it reads and sets no
cookie, so a cross-origin init no longer sends one. Saves still default to
`'include'`. An explicit `credentials` option still applies to both.

`@c15t/backend` reads the new parameters first and the old headers second, so
older clients keep working. `GET /init` now answers any origin with
`Access-Control-Allow-Origin: *` and no credentials, and keeps reflecting a
trusted origin with credentials for older clients. Consent saves and every
other route still answer only `trustedOrigins`. Same-origin init routes in the
framework adapters read the parameters too.

Upgrade the backend before or together with the clients. A backend that
predates this release ignores the parameters: it serves current clients
without contract negotiation, overrides, experiment attribution or journey
ids, and it blocks their `/init` for an origin outside `trustedOrigins`.

A caller-supplied `headers` option on the hosted transport is still sent as
headers. In a browser, any of them except `accept-language` brings the
preflight back. If your edge strips incoming `x-c15t-*` headers, strip
`country`, `region` and `gpc` from `/init` requests too.

## @c15t/backend@3.0.0-alpha.8 (alpha)

### Link a page's `/init` to the save that follows

c15t now sends a random journey id on `GET /init` and `POST /subjects` as query
parameters (`c15tJourney`, `c15tJourneyScope`, plus `c15tStored` on `/init`).
Session reports gain `journey: { id, scope, storedChoice, prompt, domain }`, so
a backend can link a page load to the choice that follows without
fingerprinting or extra requests.

Set `journey` to choose how long the id lives: `'page'` (default, in memory),
`'tab'` (in `sessionStorage` while a prompt is due, on pages the browser
resolves) or `false`. In Next.js set it in `defineConsentConfig`; in TanStack
Start pass it to both `resolveConsent` and `ConsentRoot`. Vue, Svelte, Astro and
the script tag use `'page'` for now.

Request URLs now carry a query string. If you pass `hosted()` a `fetch` that
routes on the exact URL, match the path instead.

## @c15t/backend@3.0.0-alpha.7 (alpha)

### Verified identity links

`GET /subjects?externalId=` and `GET /consents/check` now count only verified links between a subject and your user ID. A link is verified by an API key, or by an `identityToken` from `createIdentityToken` in `@c15t/node-sdk`, passed to `identify({ externalId, identityToken })` and checked against the new `identityToken.signingKey` option.

- `GET /consents/check` requires an API key, so `consents.check` moves to the node-sdk client created with `apiKey`.
- Existing links, including those made by v2, stay unverified until relinked.
- Migration 8 adds `subject.verifiedExternalId`.

## @c15t/backend@3.0.0-alpha.6 (alpha)

### Report who runs the backend as `window.c15t.hosting`

`c15tInstance()` takes a `hosting` option, `'self-hosted'` by default or `'inth'` on Inth's platform. `/init` and `/manifest` report it, and the browser exposes it as `window.c15t.hosting` and the snapshot's `hosting`. It is not signed, so treat it as a debugging signal.

### Make hosted mode the default browser bundle

`c15t.js` is the hosted script-tag bundle and requires a backend URL
or a hosted transport factory. Use the new `c15t.offline.js` for browser-only
policy resolution. For manifest or custom mode with the stock UI, use the
`@c15t/browser` ES module. The headless and IAB scripts still support those
modes.

New `@c15t/browser/hosted` and `@c15t/browser/offline` ES module entries keep
the stock UI and leave out code for other modes. Each rejects configuration
for another mode.

The self-hosted backend's `/c15t.js` route serves the hosted bundle with its
backend URL configured and resolves policies through `/init`.

## @c15t/backend@3.0.0-alpha.5 (alpha)

### Save consent when the decision table's unique index differs

On Postgres and SQLite, runtime policy decisions were inserted with `on conflict ("dedupeKey")`. A database whose `runtimePolicyDecision` table had no unique index on `dedupeKey` alone, such as one indexed on `(tenantId, dedupeKey)`, rejected that statement, so every consent save that recorded a decision failed with a 500. When the database has no index for that conflict target, decision inserts now retry with a conflict on any unique index treated as the duplicate. Databases with the expected index keep the targeted statement.

`createMigrator().plan()` and `apply()` report schema problems they do not repair in a new `drift` field, and `c15t self-host migrate --plan` prints them as warnings. The first check flags a decision table without a unique index on `dedupeKey` alone and gives the `create unique index` statement to add it. A composite index on `(tenantId, dedupeKey)` does not deduplicate single-tenant rows, because `tenantId` is null there.

### Send the consent model as `model` on save

The `/subjects` save body names the consent model `model`, the same name the rest of the v3 API uses. It was `jurisdictionModel`, the last v2 jurisdiction name on the v3 wire.

- `@c15t/core` and the native iOS and Android cores send `model`.
- The backend reads `model` and still accepts `jurisdictionModel` from 2.x clients. When a save carries both, `model` wins.
- `postSubjectInputSchema` adds `model` and marks `jurisdictionModel` deprecated.

The backend only reads this field when a save has no policy decision. Deploy this backend with these clients: an older v3 alpha backend ignores `model`, so its consent records for such saves have no model.

### Share a database with a v2 backend

The backend now reads consents that a v2 backend stored as `{"json": [...]}`. When a v2 client retries a save that a v2 backend already recorded, the backend accepts the retry instead of returning `409`.

Timestamps are now stored in UTC on PostgreSQL and MySQL connections built from a `database` config. If you pass your own client layer, set UTC on it. If a backend stored timestamps in another zone, convert them first; see [backend database setup](/docs/self-host/guides/database-setup#store-timestamps-in-utc).

### Remove the v2 `jurisdiction` label and `disableGeoLocation`

v3 decides consent from policy rules, so the regulation label v2 derived from a fixed country table (`GDPR`, `CCPA`, `NONE` and so on) is gone from the API.

- `/init` responses and session reports no longer carry `jurisdiction`, so `sessions.onReport` no longer receives it. Read the matched policy from `policyResolution`, or the report's `policy`, `country` and `region`.
- `@c15t/schema` removes `jurisdictionCodes`, `jurisdictionCodeSchema`, `JurisdictionCode` and `checkJurisdiction`. `@c15t/core` and `c15t` remove the unused `LocationInfo`, `ConsentBannerResponse` and `JurisdictionCode` types.
- The `disableGeoLocation` manifest option is removed. To show every visitor the same banner, configure one policy rule with `match: { isDefault: true }`; the browser resolves it without a location. To test a region's rule, set the country in the client's `overrides`, for example `overrides: { country: 'US' }`.
- The `/init` translations schema is now one shape with optional keys. `completeTranslationsSchema`, `partialTranslationsSchema` and the `partial*` section schemas are removed, along with the deprecated `frame` key, which the backend already folds into `consentGate`. `titleDescriptionSchema` now accepts a pair with `title` or `description` missing, so its inferred type has both fields optional.
- The backend still accepts `jurisdiction` in a save request from a 2.x client and ignores it. Policy snapshot tokens no longer carry the claim, and tokens that still do are accepted.
- Migration 7 makes `runtimePolicyDecision.jurisdiction` nullable; new decisions store `null` and 2.x rows keep their value. Apply it with `@c15t/cli self-host migrate --apply` before deploying this backend.

### Record one decision per visit whichever way the save arrives

A save with a policy snapshot token keyed its runtime decision on the raw `Accept-Language` header. A save without one keyed it on the language the client was served. One visit could therefore produce two decision rows, for example with `Accept-Language: en;q=0.1,de;q=0.9`. Both paths now key on the served language: tokens carry it in a new `servedLanguage` claim, tokens from earlier alphas resolve it from their header, and a save without a token records the language the client says it was shown.

The dedupe key is now built from the policy fingerprint, match reason, country, region and language, and is hashed for single-tenant deployments as well as multi-tenant ones, so it always fits MySQL's indexed `varchar(255)`. v3 keys never matched 2.x rows, because v3 policy fingerprints differ, so a database records each decision once more after the upgrade and then deduplicates as before.

## @c15t/backend@3.0.0-alpha.4 (alpha)

### Count each experiment arm's visitors through `/init`

The backend now learns which arm a visitor runs before they choose, so a dashboard can compute an opt-in rate per arm without any analytics setup. While a visitor has no stored choice, `/init` carries their arm in an `x-c15t-experiment: <id>=<arm>` header, and the backend adds `experiment: { id, arm }` to that request's session report. Manifest-mode renders and init routes put it on the report they send to `POST /sessions`. A visitor who already chose is not counted, because they are not shown the banner.

On a server-rendered page, pass the experiment with the visitor's arm to `resolveConsent({ experiment: { ...bannerShape, arm } })` in `c15t/next`, `@c15t/tanstack-start` and `@c15t/svelte`. The server sends only `{ id, arm }` to the backend, and the returned state carries the experiment to the client, so the provider needs no `experiment` option of its own. A streamed (unawaited) state arrives after the provider mounts, so pass the experiment to the client too; the provider warns in development when you forget. Astro and Nuxt send the arm they rendered on their own. `@c15t/schema` exports `CONSENT_EXPERIMENT_HEADER`, `formatExperimentHeader` and `parseExperimentHeader`, and the session report schema gains an optional `experiment`.

The `choice:recorded` kernel event and `onChoiceRecorded` payload now include `uiSource` and `consentAction`, and `onSurfaceShown` and `onChoiceRecorded` carry the arm, so forwarding experiment events to GTM, PostHog or any other tool is one callback.

Opt-out experiments are measurable too. The `notice:dismissed` kernel event now carries `surface`, `timeToDecisionMs` and `experiment`. The surface is the snapshot's `activeUI`, so a programmatic `dismissNotice()` with no prompt open reports `surface: 'none'` and no timing, the same as a programmatic `save()`.

Dev-tools show the assigned experiment arm and the first impression time of each surface on the Policy tab.

### Rename the remaining `frame` names to `consentGate`

**Breaking.** `ConsentGate` was called `Frame`, and several names still said so. They now say `consentGate`:

- The translations section `frame` is now `consentGate` (`consentGate.title`, `consentGate.actionButton`, `consentGate.policyBlocked`, `consentGate.loading` and `consentGate.error`) in every bundled language, in `CompleteTranslations` and `Translations`, in the `/init` response schema, in `@c15t/backend` responses and in the React Native translation types. `FrameTranslations` is now `ConsentGateTranslations`, and the old name stays as a deprecated alias.
- The stylesheet `@c15t/ui/styles/components/frame` is now `@c15t/ui/styles/components/consent-gate`, and its custom properties are `--consent-gate-*` instead of `--frame-*`.
- The placeholder's test ids are `consent-gate-placeholder` and `consent-gate-button` instead of `frame-placeholder` and `frame-open-dialog`. Its title now has `consent-gate-title`.

Copy under the old key still works. When custom translations, `i18n.messages`, stored copy or an older backend's `/init` response has `frame`, c15t reads it as `consentGate`, with `consentGate` winning key by key when both are set, and logs a warning once outside production. `@c15t/translations` exports the conversion as `migrateLegacyTranslationKeys`. The `frame` stylesheet subpaths stay as deprecated aliases of `consent-gate` for this alpha.

`theme.slots` has a `consentGate` family for the placeholder: `consentGate` for the card, `consentGateTitle` and `consentGateButton`. React, Next.js, TanStack Start, Vue and Svelte apply them. React and Vue also take the same parts as `components['consent-gate'].root`, `.title` and `.button`, and `components` wins where both set an attribute. `consentGateButton` applies on top of `buttonPrimary`.

### One tenant setting, refused when it is unsafe, and recovery for visitors whose subject ID another tenant holds

A self-hosted backend now names its tenant in one place: the instance's `tenantId`. `manifest.tenantId` is removed from the backend configuration. It never scoped a database query, but it did scope policy snapshot tokens when the instance had no `tenantId`, so a config that set only that one issued tokens for a tenant while writing every consent with a null tenant. Built manifests no longer carry it. `ConsentManifest.tenantId` stays on the wire type for other manifest producers.

`c15tInstance` and `createApp` check the tenant when the instance is built. They throw when `tenantId` is empty, padded with whitespace or not a string (a `null` from a JavaScript config used to scope every query to `tenantId = NULL`, which matches nothing), and when the config still sets `manifest.tenantId`, rather than ignoring it. The new `requireTenantId: true` option makes a missing `tenantId` throw too. Set it on every instance that shares a database with other tenants. Without it, an instance whose tenant lookup returned `undefined` starts in the single-tenant scope and writes consents with a null tenant, which the tenant that owns them never reads.

Subject IDs are chosen by the browser and are unique across the whole database. A save naming a subject ID that another tenant holds was answered `400 CONFLICT`, on every save, with no way for the visitor to recover. It is now `409 SUBJECT_CONFLICT`. `@c15t/core` responds by giving the visitor a new subject ID, moving any queued saves to it, and sending the choice once more. Every open tab moves to the same new ID. A consent recorded again with different receipts, purposes or vendor grants is now `409 CONFLICT` instead of `400`. The hosted and manifest transports treat both as permanent refusals, so the kernel no longer replays them from its queue.

### Migration

- Remove `tenantId` from the backend's `manifest` block and set it on the instance. If the instance already sets the same value, delete the manifest one. If it set only `manifest.tenantId`, the instance has been writing rows with a null tenant: setting `tenantId` scopes it to that tenant, and those rows stop appearing in its reads.
- Code that matched `400` with `cause.code: 'CONFLICT'` from `POST /subjects` should expect `409`, and `SUBJECT_CONFLICT` for a subject ID held by another tenant. `PUT /legal-documents` conflicts are still `400 CONFLICT`.
- A manifest built from a config that set `tenantId` gets a new `revision`, so cached manifests refresh once.

### Index experiment attribution and summarise choices per arm

Summarise banner experiments from the backend. Migration `6-experiment-attribution` adds `experimentId`, `experimentArm` and `timeToDecisionMs` columns to `consent`, indexed on `(tenantId, experimentId, experimentArm)`, and `POST /subjects` fills them from `metadata.experiment` and `metadata.timeToDecisionMs` while leaving `metadata` untouched. Values over 128 characters or malformed are dropped rather than failing the save. `GET /experiments/:id/summary` (API key) returns `arms: [{ arm, choices, byAction, bySurface, medianTimeToDecisionMs }]`, choices per arm split by stored `consentAction` (`byAction` always carries `accept_all`, `reject_all`, `opt_out`, `custom` and `unknown`) and `uiSource`, with the median time to decision, filtered by `from`, `to` and `domain`; the response is validated against the new `experimentSummaryOutputSchema` in `@c15t/schema`, and `@c15t/node-sdk` exposes it as `client.experiments.summary(id, { from, to, domain })`. The summary counts choices; the visitors each arm was owed to arrive on the session reports `/init` produces, so an opt-in rate divides the two.

### Support IAB TCF 2.4

c15t now follows TCF 2.4 and TCF Policies v5.0.b. Existing TC strings stay valid.

- The IAB preference centre shows Features in their own section with the IAB standard text and no controls. Special Purposes stay locked.
- `__tcfapi` TC data includes `vendor.disclosedVendors`.
- `isServiceSpecific` is deprecated. TC strings always set IsServiceSpecific=1.
- Vendors that declare only Special Purposes no longer get a legitimate interest bit.
- GVL schemas keep unknown fields, so `standardTexts` survives the backend cache.

### Migration

Headless IAB UIs: `resolveIABDialogDisplayModel` now returns Features in `featureRows` instead of `essentialRows`. Render them without a control, under `featuresStandardText` or your `features.description` translation when it is `null`.

### Ship a c15t skill and the v3 guides in every package

Each package now ships a `SKILL.md` next to `AGENTS.md`, telling coding agents
how to pick a setup, which rules to follow and how to verify consent, with
links into the bundled Markdown. `@c15t/core`, `@c15t/react`, `@c15t/nextjs`,
`@c15t/scripts`, `@c15t/browser`, `@c15t/integrations` and `@c15t/cli` publish
it for the first time.

The bundled docs follow the rewritten v3 guides: concept pages, a setup
chooser, a full page set for every framework, and a new HTML guide for the
script tag in `@c15t/browser`. `@c15t/iab` points its homepage and README at
the new IAB page.

### Run the backend on Effect 4.0.0

`@c15t/backend` now depends on the stable `effect@4.0.0` instead of `4.0.0-beta.102`. Its database driver peers moved to match, so install `@effect/sql-pg`, `@effect/sql-mysql2` or `@effect/sql-sqlite-node` at `4.0.0`. A beta driver no longer satisfies the peer range. If you pass your own `SqlClient` layer, import from `effect/sql` instead of `effect/unstable/sql`.

`@effect/sql-pg` 4.0.0 replaces the `pg` package with its own PostgreSQL client and caches named prepared statements by default. Direct connections need no change. Behind a pooler in transaction mode, such as PgBouncer or a provider's pooled URL, queries can fail because the next connection never prepared the statement. Pass `PgClient.layer({ url, prepare: false })` as `database`; the [database setup guide](https://c15t.com/docs/self-host/guides/database-setup) shows the full config.

## @c15t/backend@3.0.0-alpha.3 (alpha)

### Encode and enforce IAB publisher restrictions

Configure TCF publisher restrictions with `publisherRestrictions` on `createIAB`, `IABProvider`, the runtime's `iab` options or the Astro integration's `iab` options. c15t writes them into the TC string's `PubRestrictions` section, decodes them from stored strings, and reports them through `__tcfapi('getTCData')` as `publisher.restrictions`. Previously that map was always empty and configured restrictions were not encoded.

Consent-gated scripts, network rules and iframes with a `vendorId` now apply the confirmed restrictions: type 0 blocks the purpose, type 1 requires consent and type 2 requires legitimate interest for purposes the vendor list marks as flexible. Accept all grants the vendor signal a restriction needs. Legitimate interest a restriction introduces applies until the visitor objects, so Save Settings encodes it as allowed, matching what the preference centres show.

The React, Vue, Svelte and `@c15t/browser/iab` preference centres list each vendor under the legal basis the restrictions leave it, so a vendor moved to legitimate interest gets an objection control instead of a consent toggle. A purpose whose vendors all use legitimate interest shows no consent switch, only the objection, and display-model rows report this as `hasConsentBasis`. Such a purpose no longer decides its c15t category, so a granular save no longer records a denial that blocks its legitimate-interest vendors; legitimate interest never grants a category on its own. Custom UIs can use `applyPublisherRestrictionsToGVL` from `@c15t/iab/headless` or pass `publisherRestrictions` to `processGVLForDialog`.

IAB gates no longer let a refused c15t category block a target that uses only legitimate interest after publisher restrictions. Such a target needs no consent under TCF, so its purpose and vendor legitimate interest signals, and the visitor's objection, decide. Previously every restriction on a referenced category blocked IAB targets; GPC, opt-out directives and strict scope still do, and the refused category still blocks scripts that name only the category or declare a consent purpose.

Unsupported restrictions throw `PublisherRestrictionError` instead of being dropped. This covers reserved type 3, vendors or purposes missing from the vendor list, legitimate interest for purposes 1 and 3 to 6, basis changes on purposes the vendor does not declare as flexible, conflicting types for one vendor, and restrictions in a string that is not service-specific. `whenReady()`, `save()` and `generateTCString()` reject, and no TC string is written. Retrying `whenReady()` does not fetch another vendor list. With an explicit `gvl`, the error lasts for the handle and saving keeps failing even if the kernel later holds a different list; a CMP following the kernel's list checks a replacement list again. When a replacement vendor list makes a restriction unsupported, the TC authority confirmed under the previous list is cleared. Whenever the CMP withdraws its own authority, including on expiry, it also removes the `euconsent-v2` cookie and localStorage entry. A stored TC string whose restrictions differ from the configuration is not restored; the banner opens again for a returning visitor and closes once they save, IAB gates stay denied until then, and the superseded `euconsent-v2` cookie and localStorage entry are removed. Decoding a string written under TCF policy version 2 or 3 accepts legitimate interest required for purposes 3 to 6, which those versions allowed.

### Record consent saves replayed after the policy token expired

A save that fails in the browser is queued and replayed on the next page load or when the browser comes back online, for up to 7 days, with the original click time and policy snapshot token. The self-hosted backend's tokens expire after 30 minutes, so a replay after that was refused with `409 POLICY_SNAPSHOT_INVALID` and the choice stayed in the browser only. The queue then retried it until its 10 attempts ran out.

The backend now records a late save when the token was valid at the save's `givenAt`: the signature, issuer and tenant audience verify, `givenAt` is within the token's lifetime (with 10 minutes of slack for the visitor's clock), the request arrives within `policySnapshot.replayWindowSeconds` of expiry (default 7 days; `0` turns it off), and the manifest still has the policy the token names under the same fingerprint. The record keeps `givenAt` as sent and gets `runtimePolicySource: 'snapshot_token_replayed'`. Saves that arrive while their token is valid are unchanged.

Refusals are now specific. A choice made after the token expired, or a replay after the window, is `409 POLICY_SNAPSHOT_EXPIRED`. A token naming a policy that has since changed is `422 STALE_POLICY` with reason `policy-changed`, live or late, so a choice is never recorded against a policy the visitor didn't see. A token that doesn't verify is still `409 POLICY_SNAPSHOT_INVALID`.

`@c15t/core`'s hosted and manifest transports throw a `ConsentSaveRejectedError` for these refusals, and the kernel drops the save instead of queueing or retrying it. The choice stays recorded in the browser. Queued older saves for the same categories are dropped too, so a grant queued while offline can't replay after the visitor's newer choice was refused. `save:replayed` events carry the backend's code in `rejected`. A custom transport can throw `ConsentSaveRejectedError` to get the same behaviour; `isConsentSaveRejection()` checks for one. Both are exported from `@c15t/core` and `@c15t/core/transports`.

### Migration

- Code that reads consent records and switches on `runtimePolicySource` should handle `snapshot_token_replayed`.
- Code that matched `409 POLICY_SNAPSHOT_INVALID` from `POST /subjects` should also expect `409 POLICY_SNAPSHOT_EXPIRED` and `422 STALE_POLICY` with reason `policy-changed`.
- To keep refusing every save that arrives after its token expired, set `policySnapshot.replayWindowSeconds: 0`.

## @c15t/backend@3.0.0-alpha.2 (alpha)

### Fix declaration imports for Node16 and NodeNext

Fix declaration imports for TypeScript consumers using Node16 or NodeNext resolution. Preserve explicit JavaScript filenames so exported APIs retain their types without requiring `skipLibCheck`.

### Session reports from manifest mode

A host that resolves init from a cached manifest never calls `/init`, so the backend could not count the visitors it served. Every server-side resolution now sends `POST /sessions` to the backend after the fact, server-to-server and detached from the response: the Next.js, TanStack Start, SvelteKit, Nuxt and Astro init routes, and the Next.js, TanStack Start and Astro render-time prefetches. The report carries the manifest revision, the matched policy, the jurisdiction, country, region, language and GPC signal. The visitor's user agent travels as `User-Agent` and the visitor's single client address on a dedicated `X-C15T-Client-IP` header, which the backend masks and records under its `ipAddress` settings; the forwarding chain itself is not sent, and neither are cookies. The browser makes no request.

`@c15t/backend` adds the `POST /sessions` route and a `sessions.onReport` option. Reports are written to the request's wide event and handed to the sink; nothing is stored. The backend's own `/init` emits the same event, so one sink sees hosted and manifest traffic alike.

Reports are handed to the same `onBackgroundRevalidate` hook as a background manifest refresh, so a host that already passes `after` or a platform `waitUntil` needs no change. `resolveConsent` in `@c15t/nextjs/server` gains `waitUntil` for the App Router. Set `reportSessions: false` on any adapter to send none. `createManifestTransport` in `@c15t/core` gains a `report` option; `@c15t/schema` adds `consentSessionReportSchema` and `buildConsentSessionReport`.

### Granular consent

Grant a category and still turn one vendor off, outside IAB TCF. Declare vendors with the `vendors` option or the backend manifest, then name them with `vendor` on scripts and network rules and `data-vendor` on iframes. A target loads when its category passes and its vendor is not off; `alwaysLoad` scripts see the result in their callbacks.

The preference centers in React, Next.js, TanStack Start, Vue, Nuxt and Svelte list each category's vendors with a switch per vendor. Switches edit the draft and record on Save, disable while the category is off, and clear on Accept all and Reject all. React adds `useVendorDraft`, `useVendorAllowed`, `useDeclaredVendors` and `useVendorChoice`; `useConsentDraft` gains `vendors` and `setVendor`; the Svelte manager state gains `selectedVendors` and `setSelectedVendor`.

Denials persist in a `<storageKey>-vendors` cookie and localStorage entry and reach the backend as `vendorChoice`. Migration `4-vendor-choice` adds the column, so run the migrator before deploying. A denial has no expiry and does not delete cookies the vendor already set.

Also fixed: the Vue preference center rendered its switches and category rows unstyled in Nuxt, and the Vue and Svelte category description colour differed from React's.

# @c15t/backend

## 3.0.0-alpha.1

### Patch Changes

- Updated dependencies [dd44a61]
  - @c15t/browser@3.0.0-alpha.1

## 3.0.0-alpha.0

### Major Changes

- 4460e3e: This v3 alpha is for internal use only. APIs are unstable, and breaking changes will occur between alpha releases.

  Introduce the c15t umbrella package, shared consent runtime and policy rules, rewritten backend, and new framework and script-tag integrations. Update the CLI, IAB support, DevTools, and shared styles for v3.

  Packages now ship ESM only. Keep related packages on compatible v3 alpha versions.

  Export `defineTheme` and the `Theme` type from the React, Next.js, TanStack Start, and Vue entries so themes can use the same imports as their framework integration.

  Restrict iframe-blocker URL activation to HTTP and HTTPS. Replace backtracking URL and theme parsing expressions, correct the PostHog hostname boundary, and fix CLI layout detection for nested route groups and locale directories.

  Serve a stale consent manifest from the server adapters' in-process cache inside the backend's `stale-while-revalidate` window while one background request revalidates it, instead of blocking every request after `s-maxage` expires; a failed or timed-out revalidation keeps the stale manifest. The backend sends its manifest cache policy as `CDN-Cache-Control` too, so Vercel's CDN forwards it. Add `onBackgroundRevalidate` to the core cache and every server adapter for runtimes that stop detached work after the response.

### Patch Changes

- Updated dependencies [4460e3e]
  - @c15t/browser@3.0.0-alpha.0
  - @c15t/schema@3.0.0-alpha.0
  - @c15t/translations@3.0.0-alpha.0
