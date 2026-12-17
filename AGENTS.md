# c15t Monorepo

c15t is a developer-first consent management platform (CMP): cookie banners, consent dialogs, preference centers, consent-gated script loading, Google Consent Mode v2, and IAB TCF 2.4 for JavaScript, React, Next.js, Vue, Svelte, Astro, and TanStack Start. This repo contains the published npm packages, the MDX source for the c15t.com docs, benchmarks, Storybook apps, and a demo.

This file is the canonical agent guide. `CLAUDE.md` imports it. Deeper task guides live in `.agents/skills/` (symlinked into `.claude/skills/`, `.cursor/skills/`, and `.github/skills/`). Third-party skills are managed with the [skills CLI](https://skills.sh) and pinned in `skills-lock.json` — add or refresh them with `bunx skills add <owner>/<repo>` / `bunx skills update -y`, never by hand-editing their files. The first-party skills (`writing-docs`, `releasing`, `creating-a-package`) are maintained in this repo.

## Repo map

| Path | What it is |
| --- | --- |
| `packages/c15t` | `c15t` — the umbrella package users install; re-exports the adapters as `c15t/next`, `c15t/react`, `c15t/vue`, `c15t/astro`, `c15t/tanstack-start`, `c15t/svelte` |
| `packages/core` | `@c15t/core` — headless consent engine (storage, script gating, callbacks) |
| `packages/react` | `@c15t/react` — banner/dialog/preference-center components + headless hooks |
| `packages/nextjs` | `@c15t/nextjs` — Next.js integration (App + Pages Router, SSR) |
| `packages/tanstack-start` | `@c15t/tanstack-start` — TanStack Start integration (server routes, server functions, request middleware, SSR) |
| `packages/ui` | `@c15t/ui` — framework-agnostic primitives, CSS, theme system |
| `packages/vue` | `@c15t/vue` — Vue plugin and Nuxt module (`c15t/vue`) |
| `packages/svelte` | `@c15t/svelte` — Svelte components and SvelteKit helpers (`c15t/svelte`) |
| `packages/astro` | `@c15t/astro` — Astro integration (`c15t/astro`) |
| `packages/browser` | `@c15t/browser` — script-tag build and stock UI for sites without a framework |
| `packages/integrations` | `@c15t/integrations` — consent-aware loaders for GTM, GA4, pixels, widgets |
| `packages/scripts` | `@c15t/scripts` — deprecated v3 compatibility re-exports of `@c15t/integrations`; retire in v4 |
| `packages/iab` | `@c15t/iab` — IAB TCF 2.4 addon (TC String, GVL, vendor consent) |
| `packages/backend` | `@c15t/backend` — self-hostable consent backend (policies, audit, geo) |
| `packages/cli` | `@c15t/cli` — scaffolding/setup CLI |
| `packages/node-sdk`, `packages/schema`, `packages/translations`, `packages/logger`, `packages/dev-tools` | Node API client, Valibot schemas, i18n, logger, devtools |
| `packages/shared` | Not a package — shared build helpers (`rslib-utils.ts`) |
| `docs/` | MDX source for c15t.com **and** the docs bundled into published packages |
| `internals/` | `@c15t/typescript-config`, `@c15t/vitest-config`, storybook tests, bundle-analysis action |
| `apps/` | Storybook apps per framework + bundle bench |
| `apps/playground` | Next.js demo app (`bun run dev` runs this) |
| `benchmarks/` | Bundle-size, runtime, and CSS-compat benchmark harnesses |
| `scripts/` | Repo tooling: docs generation, readme generation, publish checks |

## Toolchain

Bun `1.3.11` is the package manager and script runner. Turborepo orchestrates tasks. Packages build with **rslib** (ESM only into `dist/`, types into `dist-types/`). Tests run with **Vitest — not `bun test`** — including Playwright-backed browser tests. **Oxlint** handles linting and **Oxfmt** handles formatting through Ultracite presets. Versioning/publishing is **Tegami**. Lefthook installs a pre-commit hook (Oxfmt on staged files) on `bun install`.

## Commands

```bash
bun install                                          # postinstall sets up lefthook

bun run build                                        # everything, via turbo
bun turbo run build --filter=@c15t/react             # one package (+ its deps)

bun run test                                         # affected packages + dependents vs origin/canary
bun run test:full                                    # every package, via turbo (builds first)
bun run test:scripts                                 # root repository tooling tests
bun turbo run test --filter=@c15t/react              # one package
bun run --cwd packages/react test src/foo.test.tsx   # one file — runs the package's `test` script
                                                     # (handles prebuild/version.ts); build deps once first.
                                                     # NOTE: `bun run --cwd <dir> <script>`, not `bun --cwd <dir> run`
                                                     # — the latter silently lists scripts instead of running

bun run check-types                                  # tsc --noEmit per package (depends on build)
bun run lint                                         # Oxlint via turbo + repo-wide backstop
bun run fmt                                          # repo-wide Oxfmt
bun run lint:docs && bun run fmt:docs                # remark for docs/**/*.mdx

bun run dev                                          # apps/playground + watch-builds of its deps
bun run --cwd apps/playground dev:localhost         # plain `next dev` (no portless/https)
```

Browser tests (react, nextjs, tanstack-start) need Chromium: `bunx playwright@1.58.2 install`.

`check-types` and `test` depend on `build` in `turbo.json` — if types look stale or imports of workspace packages fail, build first.

`bun run test` selects affected packages **and their dependents** against `origin/canary`, counting committed, staged, unstaged, and untracked non-ignored changes. Its Bun wrapper forwards additional Turbo arguments unchanged. Because `c15t` and `@c15t/ui` sit near the root of the graph, a change to either still fans out to most packages; the saving is real for leaf packages (`cli`, `node-sdk`, `dev-tools`, the `vue`/`svelte` wrappers) and docs-only work. Use `bun run test:full` before a release or when you want the whole suite. On a stacked branch, override the base with `TURBO_SCM_BASE=origin/<parent> bun run test`, and fetch `origin/canary` in long-lived worktrees so the remote-tracking ref is current. `bun run test:scripts` covers root repository tooling outside the package Turbo graph and runs on every CI event.

Touching `bun.lock` or the root `package.json` marks **every** package affected, so dependency bumps always get a full run — intended, since a dependency change can affect anything. If `--affected` unexpectedly selects everything, check for an uncommitted lockfile change first.

`--affected` combined with `--filter` requires turbo ≥ 2.10; 2.9.x rejects the two flags together.

Keep `cacheDir` unset — Turborepo detects a linked Git worktree and automatically redirects its cache to the **main** worktree's `.turbo/cache`, so worktrees share build artifacts for free. Setting an explicit `cacheDir` disables that sharing and gives each worktree its own cache. This is local-only: CI runners do a fresh clone, not a linked worktree, so it does nothing for CI. Install dependencies separately in each worktree rather than symlinking `node_modules`; Bun's global cache already deduplicates package contents.

## Code style

Enforced by `oxlint.config.ts` and `oxfmt.config.ts` (root):

- Tabs, line width 80, single quotes, semicolons, LF. JSX uses double quotes.
- Oxlint extends Ultracite's core, React, and Vue presets. Rules with existing violations are listed as deferred in `oxlint.config.ts`; all other preset rules remain errors.
- Oxfmt deliberately leaves import, package JSON, and Tailwind sorting disabled to avoid unrelated reorder-only diffs.
- `@c15t/ui` component CSS takes colors, shadows, fonts, font sizes and weights, line heights, radii, spacing and motion from `var()`: a `--c15t-*` theme token, or a component variable that defaults or falls back to one. A literal fallback on a component variable counts as a literal. `packages/ui/src/styles/__tests__/design-token-literals.test.ts` fails on new literals. Older ones are listed in `design-token-baseline.json`, which should only shrink.

Conventions not enforced by tooling (hold new code to these; older code has exceptions):

- Avoid TypeScript `enum`s — use `as const` objects.
- File names use ASCII **kebab-case**.
- TypeScript is strict (`strict`, `noUncheckedIndexedAccess` via `@c15t/typescript-config`). Avoid `any`; prefer `unknown`.
- Public APIs carry TSDoc (`@param`, `@returns`, `@throws`, `@example`, `@internal` where relevant); descriptive generic names (`ResponseType`, not `T`).
- React UI uses compound components (`Component.Root`/`Component.Child`), context with throwing accessor hooks, and `asChild` composition.
- Commits follow conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).

## Generated files — never hand-edit

| File(s) | Generated by | Source of truth |
| --- | --- | --- |
| `AGENTS.md`, `SKILL.md` + `docs/` in the packages listed in `scripts/generate-package-docs.ts` | `scripts/generate-package-docs.ts` (leadtype — see the `leadtype` skill), runs during those packages' builds | `docs/**/*.mdx` + `docs/docs.config.ts` |
| `README.md` in packages that have a `readme.json` | `bun run generate:readmes` | that package's `readme.json` |
| `packages/*/src/version.ts` | `genversion` via each package's `prebuild` | package.json version |
| `packages/cli/src/generate/version.ts` | `packages/cli/scripts/write-version.ts` via `prebuild`, `pretest`, and `check-types` | package.json version |
| `dist/`, `dist-types/`, `coverage/` | builds/tests | — |
| `.docs/` | `bun run setup:docs` (private docs-site template; maintainers only) | — |

To change package-bundled docs or READMEs, edit the source (`docs/**/*.mdx` or `readme.json`) and regenerate.

The package-level `AGENTS.md` files are **consumer-facing** documentation indexes that ship in the published tarballs (they are listed in each package's `files`), so an agent in a user's app can read the docs offline from `node_modules`. They are not contribution guidance and are regenerated by each build; some are also tracked, so commit the regenerated copies when a docs change touches them. Keep them useful to that audience — don't add monorepo-only instructions to them. This file's rules still apply when you work inside those packages.

## Change hygiene

When adding or changing user-facing package behavior:

- Update or add docs in `docs/**/*.mdx` when the change affects public APIs, integration behavior, setup steps, configuration, migration paths, or user-visible defaults. Use the `writing-docs` skill for docs work, and the `leadtype` skill when touching docs components, navigation/config, MDX conversion, linting, or generated package docs.
- If the docs are bundled into packages, regenerate with `bun run generate:package-docs` or the relevant package `build:docs` script.
- Add a `.tegami/*.md` release note for user-facing published-package changes with `RELEASE_BRANCH=canary bun run tegami`, using the PR target branch. Include explicit package bumps and a Markdown heading. Write the body as the changelog entry.
- Do not hand-edit package `CHANGELOG.md` files during normal feature work; Tegami generates them. Only amend an unpublished generated changelog as part of release/version PR cleanup.

## Branches and releases

- **`canary`** is the default branch and PR target. It publishes `X.Y.Z-canary.N` prereleases with the `canary` npm tag.
- **`main`** is stable and publishes with the `latest` tag. `sync-canary.yml` syncs main → canary.
- On both branches, a push opens or updates a version PR, and merging that PR publishes.
- User-facing package changes need a `.tegami/*.md` release note. Read `scripts/tegami.ts` for the linked package list. Selected linked packages share a version; unchanged members do not release automatically. See `.tegami/README.md` for release channels, version PRs, and prerelease note replay. Publishing stays in `release.yml` to preserve npm trusted publishing.
- See the `releasing` skill for the full flow.

## CI on pull requests

Vercel CI runs on every push. It runs the Turborepo tasks tagged `ci` in
`turbo.json` for affected packages, plus the builds they depend on: repository
lint, formatting, tooling tests and docs generation (root `//#` tasks), package
types, package tests on Node 26, Vitest browser mode (`test:chromium`, inside
the Playwright image) and the backend database tests (`test:databases`, with
Postgres and MySQL in Docker). It reports a `Vercel CI` commit status, and
`release.yml` waits for it before publishing. Each task gets only its own
dependencies' outputs, so a test that imports another package's source must
depend on that package's build in `turbo.json`. Tag a new task with `ci` only
when it needs no secrets. `vercel.json` pins the Bun release that installs
dependencies; tasks run with the Bun 1 release on the Vercel CI image. Debug
runs with `vercel ci inspect`, `vercel ci logs --failed` and `vercel ci rerun`
(`--scope inth`). See [.github/CI.md](.github/CI.md) for task sizing and
images.

`ci.yml` keeps what Vercel CI cannot run: package tests on Node 22 and 24,
browser groups, and bundle and runtime comparisons. It selects checks from
changed files and the workspace dependency graph.
Runtime changes select affected packages and their dependents; lockfile, root
configuration and unknown inputs select the full graph. Package code builds
once and downstream jobs restore its outputs and Turbo cache from `ci-build`.
Docs generation is a separate `build:docs` task. Root `build` and release
commands include both tasks.

Package tests and browser integration groups
report through Actions summaries and artifacts. Coverage reports show changed
instrumented lines and branches. Bundle and runtime comparisons fail on
missing measurements. These workflows do not post PR comments. Superseded PR
runs are cancelled.

Browser groups own example acceptance, supported Next router/build contracts,
framework parity and Storybook interactions, SSR consent journeys, and CSS
compatibility. `scripts/ci-plan.ts` selects the groups; `scripts/ci-browser.ts`
runs them. See [.github/CI.md](.github/CI.md) for commands and assertion ownership.

`release.yml` calls CI with runtime benchmarks skipped before publishing,
preserving its npm trusted-publisher identity. Pushes to `main` and `canary`
start it.
On `canary`, checks select changes since the last successful ancestor release run;
unavailable history falls back to full validation. Version-only workspace manifests
select forward builds, while version-only lockfile updates and publish-lock metadata
do not select runtime suites. Real dependency changes still select full checks.
Publishing restores CI builds and checks only the packages Tegami will upload.
Jobs save their completed Turbo tasks under separate cache scopes after their work.
`benchmark-regression.yml` runs full runtime comparisons independently on `canary`
pushes, nightly, and manually. Scheduled runs explicitly check out `canary` and
activate once the workflow is on the default branch. `validation.yml` runs full
CI nightly. `next-compat.yml` separately probes Next canary releases as advisory
checks, and `nuxt-compat.yml` switches the `nuxt-vapor` fixture to the Nuxt 5
prerelease (Nitro v3) for one run of the acceptance journeys. Runtime benchmarks use one runner per package, except core-benchmarks,
which splits across three, measuring base and head in alternating rounds on each
runner. Routine PR comparisons use four quick-profile jobs; full validation uses
ten jobs including browser performance. Historical v2 improvement
comparisons remain an explicit release-profile benchmark command.

`autofix.ci` runs `bun fmt` and `bun fmt:docs` and pushes formatting fixes.
Pull before adding commits after it runs. PR Preview publishes package previews
for org members or PRs labeled `deploy:preview`.

## Contributing rules

Create an issue before starting feature work; features/refactors/architecture changes need a maintainer to remove the `needs-approval` label first. Bug fixes, docs, and perf improvements can start immediately. See `.github/CONTRIBUTING.md`.

## Gotchas

- `bunfig.toml` delays newly published npm versions by 3 days (`minimumReleaseAge`) — a just-released dependency version won't resolve.
- Root scripts intentionally mix runners (`bun`, `bunx`, `tsx`) — copy the existing script's invocation style rather than "fixing" it.
- `scripts/check-publish-artifacts.ts` fails the release if test/snapshot/mock artifacts leak into the publish tarball; keep test files under `__tests__/` or `*.test.*` patterns so rslib excludes them.
- The docs site app is a private template; external contributors edit `docs/**/*.mdx` only and preview via the PR's docs preview action.
