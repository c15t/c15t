---
title: Google Tag Manager
description: Set Google Consent Mode v2 defaults with c15t or make Google Tag
  Manager wait for measurement or marketing consent.
seoTitle: Google Tag Manager Consent Mode v2 for c15t
seoDescription: Set Consent Mode v2 defaults before Google Tag Manager starts,
  delay the container until consent with c15t and check tags in Tag Assistant.
icon: google-tag-manager
group: integrations
---

Under an opt-in policy, delay Google Tag Manager by setting
`loadMode: 'after-consent'` on the c15t `googleTagManager` helper.
The container then waits for either `measurement` or `marketing` consent.
By default, c15t queues Google Consent Mode v2 signals and loads GTM before
the visitor chooses.

## Pick a setup method

| Method                                   | Use it when                                                                                    | Go to                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **`googleTagManager` helper**            | You control site code in a supported web framework or bundled JavaScript app. Recommended.     | [Load GTM from your code](#load-gtm-from-your-code)           |
| **c15t Consent Management GTM template** | Your site loads the standard GTM container snippet and you manage consent and tags inside GTM. | [Use the GTM template instead](#use-the-gtm-template-instead) |

Pick one setup per site. Leaving a hard-coded GTM `<script>` snippet next to the SDK helper loads the container twice; running the SDK helper alongside the GTM template sends duplicate consent signals and can load c15t twice.

## Load GTM from your code

Copy your `GTM-XXXXXXX` container ID from Google Tag Manager and remove any existing GTM `<script>` snippet, `<noscript>` iframe, or framework plugin (`@next/third-parties`, `@nuxt/scripts`) loading the same container. Then install `@c15t/integrations` and add `googleTagManager` to your scripts array:

| Package manager | Command                          |
| :-------------- | :------------------------------- |
| npm             | `npm install @c15t/integrations` |
| pnpm            | `pnpm add @c15t/integrations`    |
| yarn            | `yarn add @c15t/integrations`    |
| bun             | `bun add @c15t/integrations`     |

```ts title="src/consent-scripts.ts"
import { googleTagManager } from '@c15t/integrations/google-tag-manager';

export const scripts = [
	googleTagManager({ id: 'GTM-XXXXXXX', loadMode: 'after-consent' }),
];
```

## Register the scripts

Complete your [framework quickstart](https://c15t.com/docs/frameworks) first. Keep its Inth
endpoint, policy, styles and consent UI. Remove the vendor's original script,
SDK initializer or tag-manager entry, so the vendor loads only through c15t.

The vendor pages put the helper in `src/consent-scripts.ts`. If your framework
quickstart already has a `scripts` array, such as the one in `c15t.config.ts`
in the Next.js guide, add the helper to that array instead of creating a
second file.
The `scripts` export is a configuration, not an initializer. Add it to the c15t provider you already have, at the registration
point for your framework below. These are edits to that provider, not a second
provider.

**Next.js**

Add the configuration to `scripts` in `c15t.config.ts`, next to
`next.config.ts`:

```ts title="c15t.config.ts"
import { defineConsentConfig } from 'c15t/next';
import { scripts } from './src/consent-scripts';

export default defineConsentConfig({ scripts });
```

Keep the rest of your config, such as `mode` and `routePrefix`, in the
same call. `ConsentRoot` reads the config in the browser, so the layout
keeps passing only `state`. App Router, Pages Router and static export all
read the same file. See
[Next.js scripts and embeds](../frameworks/next/scripts.md).

**TanStack Start**

Import the configuration into your root route and pass it to the existing
`ConsentRoot` as a top-level prop. Keep the loader from the
[TanStack Start quickstart](https://c15t.com/docs/frameworks/tanstack-start/quickstart):

```tsx title="src/routes/__root.tsx"
import { scripts } from '../consent-scripts';

<ConsentRoot state={consent} scripts={scripts}>
```

Import vendor helpers in the root route module, not in a server function.
A server function's return value must be serializable, and script
configurations carry callbacks. See
[TanStack Start scripts](../frameworks/tanstack-start/scripts.md).

**React**

Add the configuration to the existing `ConsentProvider` options, next to
`mode`:

```tsx title="src/consent.tsx"
import { scripts } from './consent-scripts';

<ConsentProvider options={{ mode, scripts }}>
```

`mode` is the `manifest()` value from the
[React quickstart](https://c15t.com/docs/frameworks/react/quickstart). Keep the banner,
dialog and preferences link inside the provider. See
[React scripts and embeds](../frameworks/react/scripts.md).

**Nuxt**

Register the scripts under the `c15t` key in `app/app.config.ts`. Adjust the
relative import to where you created `consent-scripts.ts`:

```ts title="app/app.config.ts"
import { scripts } from '../src/consent-scripts';

export default defineAppConfig({
  c15t: { scripts },
});
```

The Nuxt module merges this over its options in `nuxt.config.ts` and starts
one script loader in the browser after hydration, once it has applied the
visitor's stored choice and privacy signals. Keep `scripts` out of
`nuxt.config.ts`, which reaches the browser as JSON and drops the vendor
callbacks. Write the vendor IDs into `consent-scripts.ts`. See
[Nuxt scripts and embeds](../frameworks/nuxt/scripts.md).

**Vue**

Pass the scripts to the existing `c15tVue` plugin call in `src/main.ts`:

```ts title="src/main.ts"
import { c15tVue, manifest } from 'c15t/vue/vue-plugin';
import { scripts } from './consent-scripts';

app.use(c15tVue, {
  mode: manifest(),
  scripts,
});
```

Keep your existing `mode` and other options. The plugin starts one
script loader when the app mounts, after it has applied the visitor's stored
choice. Do not also call `createScriptLoader` from a component. See
[Vue scripts and embeds](../frameworks/vue/scripts.md).

**Astro**

Add the scripts to the client entrypoint from the
[Astro quickstart](https://c15t.com/docs/frameworks/astro/quickstart), `src/c15t.client.ts`,
which the integration finds on its own. Keep `astro.config.mjs` as it is.
If the module already exports scripts, combine the two arrays.

```ts title="src/c15t.client.ts"
import type { C15tClientOptionsExtension } from 'c15t/astro';
import { scripts } from './consent-scripts';

export default { scripts } satisfies C15tClientOptionsExtension;
```

Vendor helpers contain callbacks, and the integration options in
`astro.config.mjs` are serialized into the page, so do not put helpers in
the integration's `scripts` option. The integration passes the client
entrypoint to the one runtime every page shares, including across
`ClientRouter` navigation.

**Svelte**

Import the scripts in the component that owns your existing provider and
pass them as a top-level prop:

```svelte title="src/App.svelte"
<script lang="ts">
  import { ConsentProvider, manifest } from 'c15t/svelte';
  import { scripts } from './consent-scripts';
</script>

<ConsentProvider mode={manifest()} {scripts}>
  <!-- Keep your application, consent UI and preferences link here. -->
</ConsentProvider>
```

Retain the styles and consent UI from the [Svelte quickstart](https://c15t.com/docs/frameworks/svelte/quickstart).
The provider owns the loader and disposes it on unmount.

**SvelteKit**

Add the scripts to the existing `ConsentRoot` in the root layout. Keep the
handle and the layout load from the [SvelteKit quickstart](https://c15t.com/docs/frameworks/sveltekit/quickstart).

```svelte title="src/routes/+layout.svelte"
<script lang="ts">
  import { ConsentRoot } from 'c15t/svelte';
  import { scripts } from '../consent-scripts';

  let { children, data } = $props();
</script>

<ConsentRoot state={data.consent} {scripts}>
  {@render children()}
  <!-- Keep your consent UI and preferences link here. -->
</ConsentRoot>
```

Import vendor helpers in the layout component, not in `+layout.server.ts`:
a server load cannot send functions to the browser. Prerendered, static and
SPA-mode pages use the same `scripts` prop. If you pass an externally owned
`runtime` to the provider, register scripts when creating that runtime instead.

**HTML**

The helpers in `@c15t/integrations` are ES modules that need a bundler. On a
page that loads the c15t script tag, paste the vendor's own snippet instead
and keep it inert until its category is allowed:

```html
<script type="text/plain" data-c15t-category="measurement">
  // The vendor's snippet, unchanged
</script>
```

Use the category this guide names for the vendor. c15t runs the snippet
once that category is allowed, and reloads the page when the visitor
withdraws it. Helper options on this page, such as `loadMode`, do not apply
to a pasted snippet. See [HTML scripts](../frameworks/html/scripts.md).

**JavaScript**

Pass the scripts to `init()` from `@c15t/browser`, next to your mode:

```ts
import { init, manifest } from '@c15t/browser';
import { scripts } from './consent-scripts';

const consent = init({
  mode: manifest(),
  scripts,
});
```

Keep the mode from your quickstart. With
`createConsentRuntime` from `c15t/runtime`, pass `scripts` to it instead.
A kernel you create yourself needs a loader from
`c15t/modules/script-loader`. Attach one loader per kernel. See
[JavaScript scripts](../frameworks/javascript/scripts.md).

After you register the helper, complete [configure consent inside the container](#configure-consent-inside-the-container) so non-Google tags in GTM respect c15t consent.

## Choose when the container loads

`loadMode` controls whether the browser contacts Google before the visitor grants consent.

| `loadMode`           | Before consent is allowed                                                                                                          | After consent is allowed                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `'always'` (default) | Loads `gtm.js` under `necessary` and sends `gtag('consent', 'default', ...)` with current permissions before the container starts. | Sends `gtag('consent', 'update', ...)`, then pushes a `consent-update` event to `dataLayer`.                                 |
| `'after-consent'`    | Sends no requests to Google and creates no `dataLayer` or `gtag`.                                                                  | Loads `gtm.js` once with `consent` `default` carrying current permissions. Later changes send `update` and `consent-update`. |

When you use `'after-consent'`:

* **Policy behavior.** Under `opt-out` or `none`, optional categories start allowed, so `gtm.js` loads on the first page unless restricted by a saved refusal or privacy signal. See [policies](../concepts/policies.md).
* **Category default.** Because `necessary` is always allowed, `'after-consent'` defaults to `{ or: ['measurement', 'marketing'] }`. Pass `category: 'measurement'` if your container holds only analytics tags.
* **No cookieless modeling.** Denied visitors send zero requests to Google, so Google cannot model conversions for them.
* **First-page firing and revocation.** On the page where a visitor accepts, `gtm.js` starts with `default` already granted and does not push `consent-update`, so keep your normal page trigger on every page-load and vendor initialization tag alongside `consent-update`. Withdrawing consent reloads the page by default so `gtm.js` does not load on the next page when the configured loading condition becomes false. With `reloadOnConsentRevoked: false`, the container stays mounted and receives a denied `update` followed by `consent-update`.

## Configure consent inside the container

Complete these steps in Google Tag Manager whether you use the `googleTagManager` helper or the **c15t Consent Management** template. Google tags with built-in Consent Mode obey `default` and `update` signals automatically, while non-Google tags and Custom HTML scripts ignore them unless you add consent checks in GTM.

### 1. Enable consent overview

In Google Tag Manager, open **Admin > Container Settings**. Under **Additional settings**, check **Enable consent overview**, then click **Save**. This adds the container-wide **Consent Overview** view so you can audit every tag's consent status and edit consent checks in bulk.

![Google Tag Manager Container Settings with Enable consent overview checked](../assets/google-tag-manager/container-settings.png)

### 2. Create a consent-update trigger

When a visitor grants consent on the page, c15t updates Google Consent Mode and pushes a `consent-update` event to `dataLayer`. A non-Google tag that GTM blocked at page load does not fire again on its own when consent changes, so it needs this trigger.

1. Open **Triggers** and click **New**.
2. Name the trigger **Consent Update** and choose **Custom Event** as the trigger type.
3. Set **Event name** to `consent-update` (or the value you passed to `updateEventName`).
4. Leave **This trigger fires on** set to **All Custom Events** and click **Save**.

![Google Tag Manager Custom Event trigger configured for the consent-update event](../assets/google-tag-manager/custom-event.png)

### 3. Configure Google tags and third-party tags

| Tag type                                       | Examples                                                                | Consent Settings                                                                                           | Triggers and firing                                                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Google tags (built-in consent)**             | Google Tag (GA4), Google Ads, Floodlight, Conversion Linker             | Leave as **No additional consent required**. These tags read `analytics_storage` and `ad_*` automatically. | Keep your normal page or event triggers (`Initialization - All Pages`, `All Pages`, or custom events).                                     |
| **Non-Google page-load and vendor init tags**  | Hotjar, Meta Pixel base code, LinkedIn Insight Tag, Custom HTML loaders | Select **Require additional consent for tag to fire** and pick the matching Google consent type.           | Attach both your page trigger (such as **All Pages**) and **Consent Update**, and set **Tag firing options** to **Once per page**.         |
| **Non-Google conversion and interaction tags** | Custom HTML purchase, signup, or click event tags                       | Select **Require additional consent for tag to fire** and pick the matching Google consent type.           | Keep only their existing event triggers and firing options. Do not attach **Consent Update**, or accepting consent will fire false events. |

For each non-Google page-load or vendor initialization tag in your container:

1. Open the tag and expand **Advanced Settings**.
2. Set **Tag firing options** to **Once per page** so the tag cannot fire twice if a returning visitor already has consent and another update runs.
3. Expand **Consent Settings**, select **Require additional consent for tag to fire**, and add the consent type for the tag's purpose (for example `analytics_storage` for measurement or `ad_storage` for marketing; see [how categories map to Google consent types](#how-categories-map-to-google-consent-types)).
4. Under **Triggering**, keep your page trigger (such as **All Pages**) and add **Consent Update** as a second trigger. Do not put third-party tags on **Consent Initialization - All Pages**; reserve that trigger for CMP tags.
5. Save the tag and publish your container.

![Non-Google tag in Google Tag Manager with Once per page firing, analytics\_storage consent requirement, and All Pages plus Consent Update triggers](../assets/google-tag-manager/tag-consent-settings.png)

For non-Google conversion and interaction tags, add the matching consent type under **Consent Settings** and keep their original event triggers and firing options without adding **Consent Update** or **Once per page**.

If a third-party vendor must make zero requests before consent and you cannot gate it reliably inside GTM, remove it from GTM and register its own [c15t integration helper](./overview.md) instead.

## Use the GTM template instead

Use the **c15t Consent Management** Community Template when your site already loads the standard GTM container snippet and you manage consent and tags inside GTM rather than through the SDK helper. Never run the template and the `googleTagManager` helper on the same page.

1. **Add the template.** In GTM, open **Templates**, click **Search Gallery** under **Tag Templates**, search for **c15t Consent Management**, and add it to your workspace. If the gallery does not list it yet, download [`template.tpl`](https://github.com/c15t/c15t/blob/canary/packages/browser/gtm-template/template.tpl) and import it under **Tag Templates > New > ⋮ > Import**.
2. **Configure the script URL.** Open **Tags > New**, choose **c15t Consent Management**, and set **c15t script URL** to one of:
   * `https://your-project.inth.app/c15t.js` for an Inth project (sets the backend URL automatically).
   * `https://cdn.jsdelivr.net/npm/@c15t/browser@<version>/dist/c15t.js` with **Backend URL** set to your backend.
   * `https://cdn.jsdelivr.net/npm/@c15t/browser@<version>/dist/c15t.local.js` for local mode (v3.2.0 or later; earlier versions use `c15t.offline.js`), with **Backend URL** left blank.
     Pin an exact version such as `3.1.0`; tags such as `latest` and ranges such as `3.1` are rejected.
3. **Select categories and defaults.** Check every purpose your container's tags serve under **Consent categories**. Leave **Default consent state** empty to deny every type except `security_storage`, or add region rows with one extra row whose **Region** cell is blank as a fallback for all other regions.
4. **Set the trigger and publish.** Under **Triggering**, select **Consent Initialization - All Pages** so consent defaults run before any other tag fires. Save and publish your container.

![c15t Consent Management tag in Google Tag Manager showing c15t script URL, consent categories, default consent state, and Consent Initialization - All Pages trigger](../assets/google-tag-manager/c15t-cmp-template.png)

For a self-hosted backend, add the c15t script tag to your page source first, with `data-backend-url` set to your backend, then uncheck **Load c15t from this tag**. Only uncheck **Load c15t from this tag** when another script tag or integration already loads c15t on the page; otherwise the banner will not start.

When c15t starts, the template sends a Consent Mode `update` and pushes `consent-update`. Complete [configure consent inside the container](#configure-consent-inside-the-container) for every non-Google tag in your workspace.

## How categories map to Google consent types

| c15t category   | Google consent types                               |
| --------------- | -------------------------------------------------- |
| `necessary`     | `security_storage`                                 |
| `functionality` | `functionality_storage`                            |
| `measurement`   | `analytics_storage`                                |
| `marketing`     | `ad_storage`, `ad_user_data`, `ad_personalization` |
| `experience`    | `personalization_storage`                          |

Each Google type is `granted` when its category is allowed and `denied`
otherwise. If a visitor turns off the helper's vendor, every optional type is
sent as `denied`. The `consentMapping` option replaces the whole table, so
include every category you still want signalled.

Under an opt-out policy, the default command can grant types before the
visitor has chosen anything. That is a permission, not a recorded choice.

## Options

Options for the `googleTagManager()` helper in `@c15t/integrations/google-tag-manager`:

| Option            | Default                                                                         | Behavior                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `id`              | Required                                                                        | Container ID such as `GTM-1234XXX`. Trimmed automatically; blank values log an error and skip loading.    |
| `loadMode`        | `'always'`                                                                      | `'always'` or `'after-consent'`. See [choose when the container loads](#choose-when-the-container-loads). |
| `category`        | `'necessary'`, or `{ or: ['measurement', 'marketing'] }` with `'after-consent'` | Consent condition for loading in `'after-consent'` mode, or callback permission in `'always'` mode.       |
| `updateEventName` | `'consent-update'`                                                              | `dataLayer` event pushed after every consent update for use as a GTM trigger.                             |
| `dataLayer`       | `'dataLayer'`                                                                   | Custom queue name. Appends `&l=<name>` to the container URL and renames the queue helper to `<name>Gtag`. |
| `consentMapping`  | Standard mapping above                                                          | Replaces the full category-to-Google consent type table.                                                  |

To send banner experiment arms to GTM, forward `onSurfaceShown` and `onChoiceRecorded` as shown in [banner experiments](../guides/banner-experiments.md#send-the-events-to-your-own-analytics-too).

## Verify Google Tag Manager

Test in a private browser window with an opt-in policy using **Preview** in GTM ([Google Tag Assistant](https://tagassistant.google.com/)):

**loadMode: 'always' (and GTM template)**

1. Load your site through GTM **Preview** or [Google Tag Assistant](https://tagassistant.google.com/). Select **Consent Default** in the left summary, open the **Consent** tab, and confirm **On-page default** lists `Denied` for `analytics_storage`, `ad_storage`, `ad_user_data`, and `ad_personalization`, and `Granted` for `security_storage`.
2. Click **Reject all** and reload. Confirm optional types remain `Denied` and no non-Google tag fires in Tag Assistant's **Tags** tab or DevTools **Network**.
3. Reopen Privacy settings and allow `measurement`. Confirm **Consent Update** followed by **consent-update** appear in the left summary. Select **consent-update** (Tag Assistant shows the updated state on the event after **Consent Update**), open the **Consent** tab, and confirm `analytics_storage` shows `Granted` under **On-page update** and **Current state**, and that your analytics tags fire once.
4. Withdraw `measurement` and save. Confirm c15t reloads the page and `analytics_storage` starts `Denied` again.

![Google Tag Assistant Consent tab on the consent-update event showing On-page default Denied and On-page update and Current state Granted for analytics\_storage](../assets/google-tag-manager/tag-assistant-consent.png)

**loadMode: 'after-consent'**

1. Open DevTools **Network**, filter by `google`, and load the page. Confirm zero requests go to Google and `window.dataLayer` is `undefined` in the Console.
2. Allow `measurement`. Confirm `gtm.js` loads once and Tag Assistant shows **Consent Default** with `analytics_storage` set to `Granted` before **Container loaded**.
3. Allow `marketing`. Confirm Tag Assistant shows **Consent Update** followed by **consent-update**, with `ad_storage`, `ad_user_data`, and `ad_personalization` set to `Granted` under **On-page update** on **consent-update**, and no second `gtm.js` load.
4. Turn both categories off and save. Confirm c15t reloads the page and sends zero requests to Google.

See the [consent verification guide](../guides/verify-consent.md) for navigation and hosting checks.

## Frequently asked questions

### How do I make Google Tag Manager wait for analytics consent?

Set `category: 'measurement'` alongside `loadMode: 'after-consent'` on
`googleTagManager`. With an opt-in policy, visitors who allow only marketing
will still have `gtm.js` blocked.

### Does Consent Mode v2 block every tag in GTM?

No. Google tags can send cookieless pings when storage is denied. For a
third-party tag that must wait, [configure a consent check](#configure-consent-inside-the-container)
for its purpose in GTM.
