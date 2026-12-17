# c15t × Nuxt Vapor example

c15t in a Nuxt 4.6 app with [Vue Vapor](https://nuxt.com/blog/v4-6) turned
on. Every page and component in `app/` is a Vapor component
(`<script setup vapor>`). The c15t components stay on the virtual DOM and
render inside them through Nuxt's Vapor interop:

- `app/app.vue` mounts `ConsentRoot` and `ConsentDialogLink`.
- `app/components/VideoEmbed.vue` passes its default and `placeholder` slots
  to `ConsentGate`.
- `app/components/ConsentPrompt.vue` is a headless banner built on the
  composables, used on `/headless` in place of `ConsentRoot`.
- `app/pages/privacy.vue` renders `ConsentWidget`.

Vapor needs Vue 3.6, which is a release candidate, so this example pins
`vue@3.6.0-rc.10` and `nuxt@4.6.0`. The rest of the repository stays on Vue
3.5.

```bash
bun install
bun run --cwd internals/fixtures/nuxt-vapor dev
```

Open `/consent-example`. Without a backend URL the demo uses a self-hosted
`@c15t/backend` at `/api/self-host` with an embedded PGlite database, the same
setup as `internals/fixtures/nuxt`. The route uses `defineEventHandler` from
`nuxt/server`, whose event carries a standard `Request` for the backend
handler. A production build needs `DATABASE_URL`, or set
`NUXT_PUBLIC_C15T_BACKEND_URL` to a hosted backend.

## Nuxt 5 preview

`C15T_NUXT_FUTURE=1` builds with `future.compatibilityVersion: 5`,
`experimental.early404` and `experimental.prerenderErrorPages`:

```bash
C15T_NUXT_FUTURE=1 bun run --cwd internals/fixtures/nuxt-vapor build
```

## Nuxt 5

`future.compatibilityVersion: 5` still runs Nitro v2. To build on Nuxt 5
itself, which runs Nitro v3, switch the fixture's dependencies for one run and
restore them afterwards. Commit or set aside your own changes to `bun.lock`
and this fixture's `package.json` first, because the restore step discards
them. The journeys need the Chromium that
[`internals/fixtures/acceptance`](../acceptance/README.md) installs.

```bash
cd internals/fixtures/nuxt-vapor
bun add "nuxt@^5.0.0-0" nitro@latest --minimum-release-age=0
cd ../../..
bun turbo run build --filter="@c15t/fixture-nuxt-vapor^..."
EXAMPLE_TARGET=nuxt-vapor bun run --cwd internals/fixtures/acceptance test
git checkout bun.lock internals/fixtures/nuxt-vapor/package.json
bun install
```

`.github/workflows/nuxt-compat.yml` runs these steps every night. The lockfile
stays on Nuxt 4 because `bunfig.toml` holds back package versions newer than
three days, and a prerelease is often newer than that.

## Tests

The `nuxt-vapor` and `nuxt-vapor-future` targets in `internals/fixtures/acceptance` run the
shared consent journeys against both builds:

```bash
EXAMPLE_TARGET=nuxt-vapor,nuxt-vapor-future bun run --cwd internals/fixtures/acceptance test
```
