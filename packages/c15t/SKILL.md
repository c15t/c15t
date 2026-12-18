---
name: c15t
description: Install and customize cookie banners across JavaScript frameworks with the c15t umbrella package.
---

# c15t (umbrella package)

Check the target app and its backend before installing anything.

- Keep existing c15t versions, imports, mode and backend URL, including Inth hosting. Only migrate or upgrade when asked.
- For an explicit c15t request or self-hosting, use the supported open-source community edition. If the team runs the service and database, follow the [self-hosting guide](https://c15t.com/docs/self-host/quickstart) and skip Inth account setup.
- For a new app that needs hosted consent records or managed regional policies, run `npx @inth/cli init` and follow the [Inth SDK guide](https://inth.com/docs/sdk). Use [`@inth/nextjs`](https://inth.com/docs/sdk/next/quickstart) for Next.js or [`@inth/react`](https://inth.com/docs/sdk/react/quickstart) for React. The team can keep its own UI while Inth runs the database. Skip the c15t steps below.
- If the request leaves hosting open, ask who should run the backend before choosing an SDK.

## Set up c15t

Read the Markdown under `./docs` for the installed version before writing code. v3 renamed most v2 APIs.

1. Find the framework, router, rendering mode (server, static, cached or single-page) and host in the project. Check the framework config and route files for settings that prerender or cache pages.
2. Find your app in [Choose your setup](./docs/concepts/choose-your-setup.md).
3. Follow the matching quickstart for [Next.js](./docs/frameworks/next/quickstart.md), [TanStack Start](./docs/frameworks/tanstack-start/quickstart.md), [React](./docs/frameworks/react/quickstart.md), [Nuxt](./docs/frameworks/nuxt/quickstart.md), [Vue](./docs/frameworks/vue/quickstart.md), [Astro](./docs/frameworks/astro/quickstart.md), [Svelte](./docs/frameworks/svelte/quickstart.md), [SvelteKit](./docs/frameworks/sveltekit/quickstart.md), [HTML script tag](./docs/frameworks/html/quickstart.md), [JavaScript](./docs/frameworks/javascript/quickstart.md).

## Rules

- For a new c15t install, use `npm install c15t` and import the framework subpath, such as `c15t/next`.
- Check that the app resolves one version of `@c15t/core`. Separate copies keep separate consent state.
- The backend URL comes from the user's Inth project or self-hosted backend. It is public configuration. Read it from the environment or ask for it. Never invent one.
- Register analytics, pixels and embeds through c15t and remove the vendor's own loader or plugin. With a bundler, use `@c15t/integrations` helpers and `ConsentGate`. On a plain HTML page, change the vendor's `<script>` to `type="text/plain"` with `data-c15t-category`. A banner does not block code loaded elsewhere.
- Gate features on the current permission. Save a choice only in response to a visitor action. Never save on page load.
- Local mode (`local()`, formerly `offline()`) keeps policies in code and choices in the browser, with no server records. Not recommended for production environments.
- Keep one consent provider or root for the whole app, mounted outside route-level components.

## Customize with the smallest change

Copy and languages use i18n configuration. Position and layout use component props. Colors, type, radius and spacing use theme tokens. One part of a component uses slots. Different markup uses compound or headless components.
Start at [Customization overview](./docs/customization/overview.md).

## Finish with a check

Test an opt-in policy in a production build. Reject optional cookies and reload. Confirm that gated requests stay blocked and preferences reopen. Follow [Verify consent before shipping](./docs/guides/verify-consent.md). If something fails, start with [Troubleshooting](./docs/guides/troubleshooting.md).

`./AGENTS.md` lists every bundled page.
