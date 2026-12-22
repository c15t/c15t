## @c15t/svelte@3.3.1-canary.0 (canary)

### Choose a consent SDK by who runs the backend

The setup guides now point new managed apps to the Inth SDK and show how to
self-host the c15t community edition. Existing c15t apps can keep their SDK
and backend URL, including Inth hosting. The c15t CLI setup prompt now
leaves v2 installs in place unless you ask for an upgrade.

## @c15t/svelte@3.3.0

### Fix Svelte `ConsentGate` and `ConsentDialogTrigger`

- `ConsentGate` shows the blocked message with no button when a strict policy
  leaves its category out. It also registers its category so preferences list
  it, which can ask a returning visitor about that category again.
- `ConsentDialogTrigger` answers Enter and Space after a drag.
- `ConsentDialogTrigger` shows the same brand mark as the branding tag.

### Prevent partially parsed consent banners from shifting

Keep styled React, Vue/Nuxt, Svelte and Astro consent banners hidden until
their serialized contents finish parsing in browsers that support CSS
`:has()`. Vue/Nuxt, Svelte and Astro IAB banners now do the same, as React's
already did. Completed banners appear without waiting for hydration.

Banner roots now end with a hidden `[data-c15t-stream-end]` element.
Selectors such as `:last-child` and Tailwind `last:` on the root's children
match that marker. Target the content's part, class or test ID instead.

### Add an optional close button to the preference dialog

The stock preference dialog can now show a close button in its header, like
the IAB dialog. It closes the dialog without saving, the same as Escape: the
banner comes back if the policy still owes a choice. On touch screens it is
the only way out besides a consent choice, since the backdrop does not close
the dialog.

It is off by default, so existing dialogs look the same.

- React, Next.js and TanStack Start: `<ConsentDialog showCloseButton />`. In a
  composed dialog, `<ConsentDialog.Header showCloseButton>` renders it after the
  header's children.
- Vue and Nuxt: `dialogShowCloseButton: true` in the plugin options.
- Svelte and SvelteKit: `<ConsentDialog showCloseButton />`.
- Script tag: `ui: { dialog: { showCloseButton: true } }`.

The button is labelled with the `common.close` translation and has
`data-testid="consent-dialog-close"`. Style it with the `dialog.closeButton`
component slot or the `consentDialogCloseButton` theme slot.

### Fix IAB TCF signals and vendor disclosures

- Restricting two vendors no longer restricts the vendors between them.
- Purposes that allow consent only (1, 3, 4, 5 and 6) no longer get a
  legitimate interest signal from a custom vendor.
- Legitimate interest switches show what Save records.
- Vendor links render only for absolute `http` and `https` URLs.
- Vendor disclosures show the standard TCF Features text.

### Stop storing `c15t-sid` before a choice

c15t no longer writes the `c15t-sid` cookie or localStorage key on first load.
The subject ID is stored with the visitor's first saved record, and a leftover
`c15t-sid` is removed on start. `identify()` before the first save is sent
with that save.

`resolveRequestSubject()` is deprecated, returns `null` without a saved
consent record cookie, and no longer returns a cookie to set. Each adapter's
`subjectCookie` option (along with the cookie-writing `storage` and
`trustForwardedHeaders` middleware options) does nothing. v4 removes them.

If your cookie policy lists `c15t-sid`, remove it.

### Fix Escape with stacked dialogs, legal links and phone padding

- Escape closes only the top dialog across preference and IAB dialogs.
- The preference dialog close button reserves header space without relying on CSS `:has()`.
- Vue leaves out a legal link that has no URL instead of linking to `#`.
- Legal links that open in a new tab get `rel="noopener noreferrer"` by
  default.
- The banner and preferences dialog use even padding on phones.

### Fix the IAB banner and dialog

- The script-tag UI shows a registered vendor's data categories.
- The script-tag IAB banner shows the partner count once.
- In Vue, the partners link opens the dialog on the vendor list.
- A failed IAB save is reported once. `saveIABConsentSurface` resolves
  `{ ok: false }` instead of rejecting.
- Vue records no IAB choice when no CMP is mounted.

## @c15t/svelte@3.2.2

### Consent provider works again in browsers before Safari 15.4

Since 3.0, the consent provider has used `structuredClone`, `Object.hasOwn`,
`Array.prototype.at` and `Array.prototype.findLast`. Safari 15.4 was the first
Safari to ship them, and Chrome added them between 92 and 98. Without them, the
provider failed to mount or the banner did not render: Chrome and Android
WebView before 98, Firefox before 104, Safari and iOS Safari before 15.4, and
Samsung Internet before 18.

c15t no longer calls these built-ins in browser code. You can remove a polyfill
you added only for c15t.

## @c15t/svelte@3.2.1

### Consent provider works again in browsers before Safari 15.4

Since 3.0, the consent provider has used `structuredClone`, `Object.hasOwn`,
`Array.prototype.at` and `Array.prototype.findLast`. Safari 15.4 was the first
Safari to ship them, and Chrome added them between 92 and 98. Without them, the
provider failed to mount or the banner did not render: Chrome and Android
WebView before 98, Firefox before 104, Safari and iOS Safari before 15.4, and
Samsung Internet before 18.

c15t no longer calls these built-ins in browser code. You can remove a polyfill
you added only for c15t.

## @c15t/svelte@3.2.0

### Set the subject ID cookie on the server

The framework adapters now give a new visitor a subject ID on their first
request. The server sets it in the `c15t-sid` cookie and the server render
uses the same ID, so the browser starts with it instead of creating its own.
The cookie holds only the ID: the banner still shows until the visitor
decides.

- Next.js: `c15tProxy` sets the cookie and forwards it on the request, so
  `resolveConsent` in the same request reads it. `withConsentProps` sets it
  for Pages Router pages. Both accept `storage`, `trustForwardedHeaders`
  and `subjectCookie`. Without the proxy, App Router pages leave it to the
  browser.
- TanStack Start: `consentRequestMiddleware` sets it and accepts the same
  options. Prerendered pages get none.
- Astro: the c15t middleware sets it on server-rendered pages, named from
  `storageConfig`. `middleware.trustForwardedHeaders` and
  `middleware.subjectCookie` are new. With a `consentSource`, pass
  `subjectCookie: false`.
- SvelteKit: `c15tHandle` sets it and exposes the request cookie as
  `locals.c15t.cookie`. `storage`, `trustForwardedHeaders` and
  `subjectCookie` are new options. With `persistence: false` or a
  `consentSource` on `ConsentProvider`, pass `subjectCookie: false`.
- Nuxt: the plugin sets it during server rendering, except for prerendered
  and cached routes.

Prefetch and prerender requests, and responses marked as shared, never get a
cookie, because every visitor who received it would share the ID. Neither does
the consent route, which renders no page and serves its manifest as public
data a shared cache keeps: Next.js skips the `routePrefix` in
`c15t.config.ts`, SvelteKit and Astro skip their `routePrefix`, and each falls
back to `/api/c15t`. The Next.js proxy and the SvelteKit handle run before
the response exists, so pass `subjectCookie: false` for requests to other
routes a shared cache keeps, such as a public API route or feed; the
consent headers are still normalized. TanStack Start sees the response: a
page whose `resolveConsent` read the visitor's cookies holds the visitor's
consent and subject ID, so it is sent `private` with the cookie, keeping
its browser directives, and without the CDN cache fields, such as
`CDN-Cache-Control` and `Surrogate-Control`, that a CDN honouring them reads
in place of `Cache-Control`. A response with no such render that sets
`public`, `s-maxage`, `max-age`, `no-cache` or `Expires`, or a CDN cache field
that lets the CDN store it, gets no cookie, and
TanStack Start sends the consent route's responses unchanged, wherever it is
mounted. Render HTML you cache for every
visitor with `shared: true`. Pass the same `storage` options as the
browser so the cookie has the same name, domain and lifetime. With
`persistence={false}` or a `consentSource` on `ConsentRoot`, pass
`subjectCookie: false` so the server sets no cookie.

On another server, `resolveRequestSubject()` from `c15t/server` returns the
visitor's ID, the `Set-Cookie` value to send and the request `Cookie` header
to render with.

A subject ID with an unpaired UTF-16 surrogate gets no subject cookie, and the
server keeps the ID its records carry. TanStack Start's server-render state
replaces that surrogate with U+FFFD on the way to the browser; see the
TanStack Start docs for when the browser keeps the changed ID.

The server helpers read a Node-style header record under any header-name
casing. `resolveRequestSubject()` and `readRequestConsent()` find a `Cookie` or
`COOKIE` header, and the request origin finds `Host`. Forwarding headers are
still read only with `trustForwardedHeaders: true`.

The server and the adapters never replace a `c15t-sid` cookie the request
already has. While the browser's cookie writes succeed, the server render and
the browser use the same ID. The server reads cookies only, though. If the
browser refuses to rewrite a record cookie after the subject ID changes, a
server render keeps reporting the old ID that cookie holds, and the browser
starts with the new ID from its localStorage. This happens even when the
request's `c15t-sid` cookie already holds the new ID. It lasts until a later
write of that record reaches the cookie, which may never happen while the
browser keeps refusing it.

With `crossSubdomain`, a visitor whose only record is a vendor decision can hold
a local vendor copy and a shared cookie copy with the same decision time but
different subject IDs, because a rekey keeps the original decision time. As
before, a page that hydrates from storage starts with the local copy's ID.
Server-rendered pages now do the same. The runtime does not write that ID over a
shared `c15t-sid` cookie the record cookies agree with, but a later vendor save
from this origin stores it in the shared vendor cookie, and after that a later
page load can store it in the shared `c15t-sid` cookie too. The ID mismatch on
its own grants no optional category and lifts no denial; that vendor save
changes only the vendor decisions it names.

### Rename offline mode to `local()` and warn that it keeps no consent records

`offline()` is now `local()` in every framework package, in `c15t` and in
`c15t/modes`. `offline()` still works and is marked deprecated. c15t v4 removes
it.

In development builds, local mode logs one `console.warn` per page: c15t keeps
no server-side record of consent, and with no geolocation every visitor gets
the same policy. Production builds never log it, and it blocks nothing. Pass
`local({ acknowledgeNoRecords: true })` to hide it once you have decided a
browser-only record is enough. c15t v4 will require that option.

The script tag's local-mode file is now `c15t.local.js`. `c15t.offline.js`
still ships until v4, and on development hosts it logs its new name. Script-tag files are production builds, so
they log the warning only on development hosts such as `localhost`. Add
`data-acknowledge-no-records` to the tag to hide it. `c15t.local()` joins the
script-tag global.

`c15t setup` labels local mode "Development and tests only, no consent records"
and generates `local()`.

### Install Svelte and SvelteKit through c15t

Use `c15t/svelte` for Svelte components and consent modes, with SvelteKit
helpers at `c15t/svelte/kit`, server resolution at `c15t/svelte/server` and
the Vite plugin at `c15t/svelte/vite`. The package also includes headless
APIs, dev tools, locals types and stylesheets. Svelte and SvelteKit docs now
install `c15t` and use these imports.

The CLI now installs `c15t` and generates `c15t/svelte` imports for Svelte
and SvelteKit. Runtime setup errors recommend the same import paths.

### Export banner copy and button labels for headless UIs

`resolvePromptCopy(translations, prompt)` returns the banner's title and
description, and reads the notice copy when the prompt is a notice.
`resolveActionLabels(translations)` labels each banner action, and
`resolvePreferenceControlLabels(translations)` labels the opt-out and
preferences buttons. All three use the active language and fall back to
English for a missing key. Import them from `c15t`, `@c15t/svelte`,
`@c15t/svelte/headless`, `c15t/vue/vue-plugin` or `@c15t/browser/headless`.
`@c15t/browser/headless` also exports `resolveConsentPresentation` now.

React adds `useBannerCopy()` and `useConsentLabels()` to
`c15t/react/headless`, `c15t/next/headless` and
`c15t/tanstack-start/headless`. They return the same strings the stock
banner renders and update when the language changes. The same headless
entries now export `useVendorsListedUnder(category)`, which returns the
vendors the stock dialog lists under a category.

When a notice offers only a dismiss button, `primaryActions` from
`resolveConsentPresentation` now contains `dismiss`, so a headless banner can
style it as the primary button. The browser banner now styles that button as
primary too. The React, Vue and Svelte banners already did.

### The banner keeps its corner for right-to-left text

A floating or widget banner in its default corner used to jump to the other
side of the page when the visitor's language ran right to left, so a
`bottom-left` banner showed at the bottom right in Hebrew. The IAB banner in
`@c15t/browser` did the same. The page layout doesn't change with the
banner's language, so the banner shouldn't move either. It now stays in the
same corner in every language, and only its text runs right to left.

To put the banner on the right for right-to-left pages, set `position`
yourself.

### Allowed scripts start from the server HTML

Next.js, TanStack Start, Nuxt and SvelteKit now start the `scripts` entries a
visitor's consent already allows from the server-rendered HTML, before the page
hydrates. An inline script runs after first paint and inserts their tags; the
script loader adopts them. On a throttled mobile profile, vendors started about
800 ms sooner. This covers React 18 and 19, and every vendor helper in
`@c15t/integrations` except Cloudflare Zaraz and Sentry.

Nothing starts while the policy asks the visitor to choose, or from prerendered
or cached HTML. Set `scriptLoader: { serverStart: false }` to start every entry
after hydration, as before.

### Rewrite npm descriptions for search

npm search scores a phrase in the description far above the same words in
keywords or the README. Each package description now names the phrases
people search for that package: "cookie banner", "cookie consent manager",
"consent management platform" and "Google Consent Mode v2" on `c15t`,
"React cookie banner" on `@c15t/react`, "Vue cookie consent" on `@c15t/vue`,
and so on. `c15t` keeps "The open standard for cookie banners". Supporting
packages describe their role in c15t instead of repeating the main
package's phrases. Keyword lists are shorter. No code changes.

## @c15t/svelte@3.2.0-canary.0 (canary)

### Allowed scripts start from the server HTML

Next.js, TanStack Start, Nuxt and SvelteKit now start the `scripts` entries a
visitor's consent already allows from the server-rendered HTML, before the page
hydrates. An inline script runs after first paint and inserts their tags; the
script loader adopts them. On a throttled mobile profile, vendors started about
800 ms sooner. This covers React 18 and 19, and every vendor helper in
`@c15t/integrations` except Cloudflare Zaraz and Sentry.

Nothing starts while the policy asks the visitor to choose, or from prerendered
or cached HTML. Set `scriptLoader: { serverStart: false }` to start every entry
after hydration, as before.

### Rename offline mode to `local()` and warn that it keeps no consent records

`offline()` is now `local()` in every framework package, in `c15t` and in
`c15t/modes`. `offline()` still works and is marked deprecated. c15t v4 removes
it.

In development builds, local mode logs one `console.warn` per page: c15t keeps
no server-side record of consent, and with no geolocation every visitor gets
the same policy. Production builds never log it, and it blocks nothing. Pass
`local({ acknowledgeNoRecords: true })` to hide it once you have decided a
browser-only record is enough. c15t v4 will require that option.

The script tag's local-mode file is now `c15t.local.js`. `c15t.offline.js`
still ships until v4, and on development hosts it logs its new name. Script-tag files are production builds, so
they log the warning only on development hosts such as `localhost`. Add
`data-acknowledge-no-records` to the tag to hide it. `c15t.local()` joins the
script-tag global.

`c15t setup` labels local mode "Development and tests only, no consent records"
and generates `local()`.

### The banner keeps its corner for right-to-left text

A floating or widget banner in its default corner used to jump to the other
side of the page when the visitor's language ran right to left, so a
`bottom-left` banner showed at the bottom right in Hebrew. The IAB banner in
`@c15t/browser` did the same. The page layout doesn't change with the
banner's language, so the banner shouldn't move either. It now stays in the
same corner in every language, and only its text runs right to left.

To put the banner on the right for right-to-left pages, set `position`
yourself.

### Rewrite npm descriptions for search

npm search scores a phrase in the description far above the same words in
keywords or the README. Each package description now names the phrases
people search for that package: "cookie banner", "cookie consent manager",
"consent management platform" and "Google Consent Mode v2" on `c15t`,
"React cookie banner" on `@c15t/react`, "Vue cookie consent" on `@c15t/vue`,
and so on. `c15t` keeps "The open standard for cookie banners". Supporting
packages describe their role in c15t instead of repeating the main
package's phrases. Keyword lists are shorter. No code changes.

### Export banner copy and button labels for headless UIs

`resolvePromptCopy(translations, prompt)` returns the banner's title and
description, and reads the notice copy when the prompt is a notice.
`resolveActionLabels(translations)` labels each banner action, and
`resolvePreferenceControlLabels(translations)` labels the opt-out and
preferences buttons. All three use the active language and fall back to
English for a missing key. Import them from `c15t`, `@c15t/svelte`,
`@c15t/svelte/headless`, `c15t/vue/vue-plugin` or `@c15t/browser/headless`.
`@c15t/browser/headless` also exports `resolveConsentPresentation` now.

React adds `useBannerCopy()` and `useConsentLabels()` to
`c15t/react/headless`, `c15t/next/headless` and
`c15t/tanstack-start/headless`. They return the same strings the stock
banner renders and update when the language changes. The same headless
entries now export `useVendorsListedUnder(category)`, which returns the
vendors the stock dialog lists under a category.

When a notice offers only a dismiss button, `primaryActions` from
`resolveConsentPresentation` now contains `dismiss`, so a headless banner can
style it as the primary button. The browser banner now styles that button as
primary too. The React, Vue and Svelte banners already did.

### Install Svelte and SvelteKit through c15t

Use `c15t/svelte` for Svelte components and consent modes, with SvelteKit
helpers at `c15t/svelte/kit`, server resolution at `c15t/svelte/server` and
the Vite plugin at `c15t/svelte/vite`. The package also includes headless
APIs, dev tools, locals types and stylesheets. Svelte and SvelteKit docs now
install `c15t` and use these imports.

The CLI now installs `c15t` and generates `c15t/svelte` imports for Svelte
and SvelteKit. Runtime setup errors recommend the same import paths.

### Set the subject ID cookie on the server

The framework adapters now give a new visitor a subject ID on their first
request. The server sets it in the `c15t-sid` cookie and the server render
uses the same ID, so the browser starts with it instead of creating its own.
The cookie holds only the ID: the banner still shows until the visitor
decides.

- Next.js: `c15tProxy` sets the cookie and forwards it on the request, so
  `resolveConsent` in the same request reads it. `withConsentProps` sets it
  for Pages Router pages. Both accept `storage`, `trustForwardedHeaders`
  and `subjectCookie`. Without the proxy, App Router pages leave it to the
  browser.
- TanStack Start: `consentRequestMiddleware` sets it and accepts the same
  options. Prerendered pages get none.
- Astro: the c15t middleware sets it on server-rendered pages, named from
  `storageConfig`. `middleware.trustForwardedHeaders` and
  `middleware.subjectCookie` are new. With a `consentSource`, pass
  `subjectCookie: false`.
- SvelteKit: `c15tHandle` sets it and exposes the request cookie as
  `locals.c15t.cookie`. `storage`, `trustForwardedHeaders` and
  `subjectCookie` are new options. With `persistence: false` or a
  `consentSource` on `ConsentProvider`, pass `subjectCookie: false`.
- Nuxt: the plugin sets it during server rendering, except for prerendered
  and cached routes.

Prefetch and prerender requests, and responses marked as shared, never get a
cookie, because every visitor who received it would share the ID. Neither does
the consent route, which renders no page and serves its manifest as public
data a shared cache keeps: Next.js skips the `routePrefix` in
`c15t.config.ts`, SvelteKit and Astro skip their `routePrefix`, and each falls
back to `/api/c15t`. The Next.js proxy and the SvelteKit handle run before
the response exists, so pass `subjectCookie: false` for requests to other
routes a shared cache keeps, such as a public API route or feed; the
consent headers are still normalized. TanStack Start sees the response: a
page whose `resolveConsent` read the visitor's cookies holds the visitor's
consent and subject ID, so it is sent `private` with the cookie, keeping
its browser directives, and without the CDN cache fields, such as
`CDN-Cache-Control` and `Surrogate-Control`, that a CDN honouring them reads
in place of `Cache-Control`. A response with no such render that sets
`public`, `s-maxage`, `max-age`, `no-cache` or `Expires`, or a CDN cache field
that lets the CDN store it, gets no cookie, and
TanStack Start sends the consent route's responses unchanged, wherever it is
mounted. Render HTML you cache for every
visitor with `shared: true`. Pass the same `storage` options as the
browser so the cookie has the same name, domain and lifetime. With
`persistence={false}` or a `consentSource` on `ConsentRoot`, pass
`subjectCookie: false` so the server sets no cookie.

On another server, `resolveRequestSubject()` from `c15t/server` returns the
visitor's ID, the `Set-Cookie` value to send and the request `Cookie` header
to render with.

A subject ID with an unpaired UTF-16 surrogate gets no subject cookie, and the
server keeps the ID its records carry. TanStack Start's server-render state
replaces that surrogate with U+FFFD on the way to the browser; see the
TanStack Start docs for when the browser keeps the changed ID.

The server helpers read a Node-style header record under any header-name
casing. `resolveRequestSubject()` and `readRequestConsent()` find a `Cookie` or
`COOKIE` header, and the request origin finds `Host`. Forwarding headers are
still read only with `trustForwardedHeaders: true`.

The server and the adapters never replace a `c15t-sid` cookie the request
already has. While the browser's cookie writes succeed, the server render and
the browser use the same ID. The server reads cookies only, though. If the
browser refuses to rewrite a record cookie after the subject ID changes, a
server render keeps reporting the old ID that cookie holds, and the browser
starts with the new ID from its localStorage. This happens even when the
request's `c15t-sid` cookie already holds the new ID. It lasts until a later
write of that record reaches the cookie, which may never happen while the
browser keeps refusing it.

With `crossSubdomain`, a visitor whose only record is a vendor decision can hold
a local vendor copy and a shared cookie copy with the same decision time but
different subject IDs, because a rekey keeps the original decision time. As
before, a page that hydrates from storage starts with the local copy's ID.
Server-rendered pages now do the same. The runtime does not write that ID over a
shared `c15t-sid` cookie the record cookies agree with, but a later vendor save
from this origin stores it in the shared vendor cookie, and after that a later
page load can store it in the shared `c15t-sid` cookie too. The ID mismatch on
its own grants no optional category and lifts no denial; that vendor save
changes only the vendor decisions it names.

## @c15t/svelte@3.1.0

### Get the provider's event dispatcher in every framework

Each framework now hands you one event dispatcher that sends to the provider's
registered scripts and reads consent when an event goes out:

- `useEventDispatcher()` from `c15t/react`, `c15t/next` and
  `c15t/tanstack-start`
- `useEventDispatcher()` from `c15t/vue/vue-plugin`, auto-imported in Nuxt
- `getEventDispatcher()` from `@c15t/svelte`
- `getEventDispatcher()` from `c15t/astro/client`
- `getEventDispatcher(runtime)` from `@c15t/browser`

All dispatchers for one provider share a pageview history, so a consent change
or a remount no longer drops or resends a pageview, and an event sent right
after a visitor withdraws consent is dropped. Pass `scripts` to add more
destinations and `pageviews` to choose which integrations get single-page-app
pageviews. `createEventDispatcher` from `@c15t/integrations/events` still works
for code without a provider.

### Clearer npm descriptions and keywords

Each package's npm description now says what it does in the words people
search for, such as cookie consent, cookie banner, GDPR, Google Consent Mode v2
and IAB TCF. Keywords add common search terms while preserving existing
framework, brand and integration terms. The schema and UI packages now link
to their directories in the repository. Framework, browser and core READMEs
now explain how consent policies handle GDPR and other privacy laws before
the setup instructions.

### Space legal links after the banner description

Legal links in the banner and dialog now read the same in every framework as
they do in React: a space after the description, then the links separated by
commas, for example "…at any time. Privacy policy, Cookie policy".

- Astro: the links no longer run into the description or into each other, and
  they take the stock legal link style.
- Script tag (`@c15t/browser`): the links no longer run into the description
  or into each other.
- Vue and Nuxt: the links stay inline after the description. Before, they sat
  on a row of their own with a gap on each side of the comma.
- Svelte: the gaps around the links are one space wide.

### The preference dialog scrolls with your CSS

Visitors can scroll to every category and vendor in the preference dialog
again. Before this fix, the category list did not scroll with some app CSS.
The cause was `overflow: hidden` on the category list or on a category row,
for example to clip them to rounded corners. On a phone, a category with
vendors then went past the bottom of the dialog. The visitor could not scroll
to the rest.

### Vendor switches show only when you declare vendors

The preference dialog shows only category switches until you declare a
vendor. Your visitors make one choice for each category. You do not get
vendor switches that you did not ask for.

Since 3.0.0, the dialog showed a switch for the vendor of each
`@c15t/integrations` helper. For example, a site that added only `posthog()`
got a PostHog switch under Analytics. We did not intend this default.

To show vendor switches, declare at least one vendor in the `vendors` option
or on the backend. The dialog then also lists the vendors of your helpers by
name, as before. This change affects only the dialog. It does not change when
a script loads.

### Keep saved helper vendor denials accessible

A helper vendor the visitor previously switched off stays visible in the
preference dialog when the site declares no vendors. The visitor can turn that
vendor on without changing any category choices. Its saved denial continues to
block loading until the visitor changes it and saves. Other helper vendors stay
hidden until the site declares a vendor.

The browser dialog updates helper rows when saved vendor consent changes while
it is open.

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

### State the Svelte 5.20 requirement in the peer range

`@c15t/svelte` now declares `svelte@^5.20.0` as its peer dependency. The
components use `$props.id()`, which Svelte added in 5.20, so earlier Svelte 5
versions already failed to compile them. Package managers now warn at install
time instead. CI builds and smoke-tests a SvelteKit 2.63 app on Svelte 5.20 to
keep this floor accurate.

## @c15t/svelte@3.1.0-canary.0 (canary)

### Space legal links after the banner description

Legal links in the banner and dialog now read the same in every framework as
they do in React: a space after the description, then the links separated by
commas, for example "…at any time. Privacy policy, Cookie policy".

- Astro: the links no longer run into the description or into each other, and
  they take the stock legal link style.
- Script tag (`@c15t/browser`): the links no longer run into the description
  or into each other.
- Vue and Nuxt: the links stay inline after the description. Before, they sat
  on a row of their own with a gap on each side of the comma.
- Svelte: the gaps around the links are one space wide.

### The preference dialog scrolls with your CSS

Visitors can scroll to every category and vendor in the preference dialog
again. Before this fix, the category list did not scroll with some app CSS.
The cause was `overflow: hidden` on the category list or on a category row,
for example to clip them to rounded corners. On a phone, a category with
vendors then went past the bottom of the dialog. The visitor could not scroll
to the rest.

### Vendor switches show only when you declare vendors

The preference dialog shows only category switches until you declare a
vendor. Your visitors make one choice for each category. You do not get
vendor switches that you did not ask for.

Since 3.0.0, the dialog showed a switch for the vendor of each
`@c15t/integrations` helper. For example, a site that added only `posthog()`
got a PostHog switch under Analytics. We did not intend this default.

To show vendor switches, declare at least one vendor in the `vendors` option
or on the backend. The dialog then also lists the vendors of your helpers by
name, as before. This change affects only the dialog. It does not change when
a script loads.

### Keep saved helper vendor denials accessible

A helper vendor the visitor previously switched off stays visible in the
preference dialog when the site declares no vendors. The visitor can turn that
vendor on without changing any category choices. Its saved denial continues to
block loading until the visitor changes it and saves. Other helper vendors stay
hidden until the site declares a vendor.

The browser dialog updates helper rows when saved vendor consent changes while
it is open.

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

### State the Svelte 5.20 requirement in the peer range

`@c15t/svelte` now declares `svelte@^5.20.0` as its peer dependency. The
components use `$props.id()`, which Svelte added in 5.20, so earlier Svelte 5
versions already failed to compile them. Package managers now warn at install
time instead. CI builds and smoke-tests a SvelteKit 2.63 app on Svelte 5.20 to
keep this floor accurate.

## @c15t/svelte@3.0.0

### c15t v3

c15t v3 is stable and published under the `latest` tag. See the
[3.0.0 changelog](https://c15t.com/changelog/3.0.0) for new features, breaking
changes and upgrade guides.

## @c15t/svelte@3.0.0-alpha.10 (alpha)

### Stop c15t's stylesheet holding back the first paint

The stylesheet apps imported for c15t was linked from `<head>`, and the
browser painted nothing until it downloaded. On a throttled phone, a Next.js
page with a banner first painted at about 650 ms instead of 370 ms. Now the
stock surfaces bring their own styles, and no c15t stylesheet request comes
before the first paint.

- **React, Next.js and TanStack Start.** `ConsentBanner`,
  `ConsentDialogTrigger`, `ConsentGate`, `ConsentDialog` and `ConsentWidget`
  render the c15t rules they use as `<style>` elements. A server-rendered
  banner puts them in the HTML. The dialog's rules ship with the dialog's
  code. React 19 moves them into `<head>` and renders each once; with the
  provider's `nonce`, or in React 18, they render next to the surface and
  carry the nonce.
  `IABConsentBanner` and `IABConsentDialog` deliver their IAB rules the same
  way, including the shared styles a standalone dialog needs.
  Streamed React IAB banners wait for their complete markup before becoming
  visible, so the centered card does not shift while its content arrives.
- **Svelte and SvelteKit.** The surfaces add their rules to `<head>` in the
  browser. On a server-rendered SvelteKit page, `c15tHandle` writes the
  banner's rules into the HTML.
  IAB banners and dialogs also deliver their own styles.
- **Astro.** The integration no longer adds `c15t/astro/styles.css` to every
  page. `<ConsentScript />`, or the banner on a layout without it, inlines the
  first-paint rules, including IAB when configured, and Astro's CSP config gets their hash. The dialog's
  rules load when a dialog first opens. A site on Tailwind CSS 3 keeps the
  linked stylesheet, which its PostCSS build has to process.

Remove the `styles.css` import from your app. If you keep it, the page looks
the same, but the stylesheet still holds the first paint and its rules load
twice. To keep importing it, for Tailwind CSS 3 or a named cascade layer, set the new
`styles: false` option on the provider (`ConsentRoot`'s `options` in Next.js
and TanStack Start). A nonce-based `style-src` needs the provider's `nonce`,
or `styles: false`.

`@c15t/ui` adds `@c15t/ui/styles/sheets/first-paint`, `dialog` and
`primitives`, plus `iab-first-paint` and `iab-dialog`, which export those rules
as strings. `dialog.css` and `iab-dialog.css` are available in the same
directory for deferred loading. The aggregate stylesheets remain available.

The setup CLI omits aggregate CSS imports for adapters that deliver their own
styles. Tailwind CSS 3 setups keep manual imports and disable automatic styles.

### Throw when an IAB policy reaches a provider without `iab`

When a visitor's policy used the `iab` model and the backend sent its vendor
list, `ConsentManagerProvider` without `iab` ran the IAB model with no CMP to
answer for it. It now throws an `IABUnavailableError` (code
`C15T_IAB_UNAVAILABLE`) while rendering, on the server and in the browser.
Set `iab` on the provider and render `IABConsentBanner`, or remove the `iab`
model from the policy. A backend that answers `gvl: null` turns IAB off for
the request, and nothing throws.

### Svelte and SvelteKit: `ConsentProvider`, `manifest()` and `ConsentRoot`

The Svelte quickstart is now one Vite plugin and one component:

```svelte
<script lang="ts">
	import { ConsentBanner, ConsentProvider, manifest } from '@c15t/svelte';
</script>

<ConsentProvider mode={manifest()}>
	<ConsentBanner />
</ConsentProvider>
```

`@c15t/svelte` exports `manifest()`, `hosted()` and `offline()` itself, so
Svelte apps import nothing from `@c15t/browser`. `manifest()` with no options
uses the snapshot and backend URL that `consentManifest()` from
`@c15t/svelte/vite` downloaded and serves as `c15t/generated`.
`manifest({ manifestURL })` fetches that URL when the page loads instead of
using the snapshot. `hosted()` with no options uses that backend URL too, as
in Vue and React, so a Svelte app no longer passes `hosted({ backendURL })`. `offline()` is now core's.

SvelteKit config lives in one place, the handle:

```ts
// src/hooks.server.ts
export const handle = c15tHandle(); // or c15tHandle({ mode: hosted() })

// src/routes/+layout.server.ts
export { loadConsent as load } from '@c15t/svelte/kit';
```

```svelte
<ConsentRoot state={data.consent}>
```

- `c15tHandle({ mode, routePrefix, snapshot, backendURL })` stores the
  config on `event.locals.c15t`. `mode` is data from `@c15t/svelte/kit`
  (`manifest()`, the default, `hosted()` or `offline()`).
- `loadConsent` works as `load` directly and returns `{ consent }`. It
  detects a prerender from SvelteKit's `building` flag, so `shared` is gone.
- `<ConsentRoot state>` turns the mode into a transport that loads each
  init path only when it runs. A server-resolved page ships no resolver,
  policy pack, snapshot or other language.
- `createConsentRoute()` serves `src/routes/api/c15t/[...path]/+server.ts`,
  needed only for prerendered pages, with `c15tHandle({ routePrefix:
  '/api/c15t' })`. It reads the handle's `snapshot`, `backendURL` and mode
  from `event.locals.c15t`, so they are set once; route options still win.
  In the proxy setup, `c15tHandle({ backendURL: '/api/c15t', routePrefix:
  '/api/c15t' })`, the route skips the handle's URL, which names the route
  itself, and forwards to the build's backend URL.
- `consentManifest()` now includes the module-preload plugin when the
  `sveltekit()` plugin is present, and keeps the snapshot out of the browser
  bundle there. It reads `PUBLIC_C15T_BACKEND_URL`, then
  `VITE_C15T_BACKEND_URL`, then `PUBLIC_INTH_PROJECT_URL` and
  `VITE_INTH_PROJECT_URL`. A failed download stops `vite build` and warns in
  `vite dev`; `onBuildError` and `C15T_ON_BUILD_ERROR` change that. In a
  Svelte single-page app, it warns when the bundled policy depends on the
  visitor's location and suggests `hosted()`.
- `/// <reference types="@c15t/svelte/kit/locals" />` in `src/app.d.ts`
  types `event.locals.c15t`.

Removed, with no alias, because `@c15t/svelte` was not public in v2:
`ConsentManagerProvider` (use `ConsentProvider`, or `ConsentRoot` in
SvelteKit), `Frame` (use `ConsentGate`), `createSvelteKitConsentRouteHandlers`
(use `createConsentRoute`), `c15tPreload` (part of `consentManifest()`),
`ConsentManifestOptions`, `consentManifest()`'s `outputFile`, `exportName`,
`importSource` and `rootDir` options, `loadConsent`'s `backendURL`,
`manifest`, `initRoute` and `shared` options, and the `prefetch` it returned,
and the `manifest` option of `resolveConsent` from `@c15t/svelte/server` (use
`snapshot`).
`@c15t/svelte` now needs SvelteKit 2.63 or later, for `$app/env`.

### Link v3 package docs to v3.c15t.com

The `AGENTS.md` files and bundled docs in v3 packages linked to `c15t.com`,
which documents v2. Those links now point at `v3.c15t.com`, so an agent that
follows them from `node_modules` reads docs for the installed version.

## @c15t/svelte@3.0.0-alpha.7 (alpha)

### Show the consent banner at once, and fade it in only when it arrives late

The banner and the IAB banner no longer slide or scale in on a spring curve.
A banner that shows with the page is part of the first paint, where the
overshoot read as layout shift, so it now appears on its first frame. The
backdrop of a blocking banner appears with it.

A banner that arrives more than 100ms after the page first painted, such as
after a slow script or a client-side init, fades in instead of popping into a
page someone is already reading. It fades over `--c15t-duration-normal` on
`--c15t-easing-out` and never moves. Its root and backdrop carry
`data-entry="late"`, and `--consent-banner-entry-duration` and
`--consent-banner-entry-timing` (`--iab-consent-banner-entry-*` for the IAB
banner) set the fade. A banner rendered on the server always shows at once.
`@c15t/ui/utils/late-entry` exports the check as `isLateEntry`.

Hiding still fades the banner out where it did before, now without the slide
or scale, and on an ease-in curve so it speeds up as it leaves.
`disableAnimation` turns both fades off.

Add the `--c15t-easing-in` theme token, set with `motion.easingIn`. It defaults
to `cubic-bezier(0.55, 0.055, 0.675, 0.19)` and sets the banner's exit curve.

## @c15t/svelte@3.0.0-alpha.6 (alpha)

### Build Next.js Pages Router apps without `transpilePackages`

A Next.js app with only a `pages/` directory builds with c15t's stock dialog.
Before, webpack builds failed with "Global CSS cannot be imported from within
node_modules" unless the app set `transpilePackages`, and Turbopack failed on
linked installs.

`styles.css` includes the preference dialog and widget rules again, and no
`@c15t/react` or `@c15t/ui` module imports CSS. The render-blocking stylesheet
grows by about 4.5 kB gzip.

`@c15t/ui/styles/dialog.css`, the `@c15t/ui/styles/dialog` module and
`c15t/astro/dialog.css` are now empty. They still resolve, so existing imports
keep building. Remove them.

### Add IAB Global Privacy Platform support

Every framework can install the GPP 1.1 CMP API (`__gpp`) and keep its GPP
string in step with the visitor's choices.

- React, Next.js and TanStack Start: render `ConsentGPP` from `@c15t/react/gpp`
  (`c15t/react/gpp`) inside the consent provider or `ConsentRoot`.
- Vue, Nuxt, Svelte, SvelteKit and Astro: set the `gpp` option. `gpp: true` uses
  the defaults.
- `@c15t/browser`: call `mountGPP(client)` from `@c15t/browser/gpp`, or load
  `c15t.gpp.js` next to the main script tag.
- `createConsentRuntime()` takes `gpp` with
  `loadGPP: () => import('@c15t/iab/gpp')`, and `createGPP()` from
  `@c15t/iab/gpp` mounts the API on any consent kernel.

The GPP code loads only when you use it.

The matched policy rule picks the section. An `iab` rule maps the TC String to
`tcfeuv2`. A rule with the `preferences` or `opt-out` right gives US visitors
their state section, or the US National section when the state is unknown or has
none. `usFallback: 'none'` turns that fallback off and `usApproach: 'national'`
always uses it. Indiana, Kentucky, Maryland and Rhode Island are not encoded yet
and get the fallback.

If another CMP already owns `__gpp`, c15t leaves it in place. The `gpp` option
reports the conflict to `onError`, `ConsentGPP` logs it, and `mountGPP()` and
`createGPP()` throw.

### Link IAB vendors to their privacy policies

The IAB preference dialog showed empty privacy policy links for every vendor
because GVL v3 dropped the `policyUrl` field. The links now come from each
vendor's `urls[]`, in the dialog's language with English as the fallback.

`@c15t/iab/headless` exports `resolveIABVendorUrls(vendor, language)` for
custom preference UIs, and `processGVLForDialog` takes a `language`.

### Generate consent manifests during application builds

Add opt-in build-time manifest snapshots for Next.js, TanStack Start, Astro,
Nuxt and Vite apps. Build plugins take `backendURL` and fetch its `/manifest`.
Server helpers and consent routes resolve from the snapshot without fetching
an upstream manifest. Geography, language, privacy signals and stored consent
still resolve per visitor.

Snapshots stay fixed until the next build. Use runtime fetching for policy
updates that must apply without a rebuild. A manifest fetch failure or
invalid snapshot fails the build. Consent saves, session reports and IAB
vendor lists still call the backend.

Svelte's framework-free `resolveConsent` also accepts a snapshot. Both Svelte
server helpers take a background-work callback to keep session reports alive
on serverless hosts without `waitUntil`.

Next.js runtime manifest requests use the App Router Data Cache with a
300-second revalidation. `manifestRevalidateSeconds: false` skips that cache
instead of caching indefinitely.

### Open DevTools from the Svelte consent trigger

When `ConsentDevTools` is mounted next to a visible `ConsentDialogTrigger`, the
trigger gains a DevTools button and DevTools hides its floating launcher, so
the two no longer overlap. The panel opens beside the trigger and follows it
when dragged. The launcher returns whenever no trigger is visible.

### Export category, cleanup and policy types from the framework entries

You can type `consentCategories`, `clearOnRevocation` and
`offline({ policyRules })` from the same import as the provider.

- `c15t/react`, `c15t/next` and `c15t/tanstack-start` add `AllConsentNames`,
  `ClearOnRevocationConfig`, `PolicyRule` and `policyRulePresets`.
- `@c15t/svelte` adds `ClearOnRevocationConfig`, `PolicyRule` and
  `policyRulePresets`.
- `c15t/astro` adds `ClearOnRevocationConfig`.
- `c15t/vue` adds `AllConsentNames` and `ClearOnRevocationConfig`.

Importing them from `c15t` keeps working.

## @c15t/svelte@3.0.0-alpha.5 (alpha)

### Runtime for framework providers

`@c15t/core/runtime` adds `createConsentProviderRuntime(options, modules)`, the
runtime a framework provider renders when its options follow its props. On top
of everything `createConsentRuntime` does, it has:

- `update(options)`, which compares a provider's new options with the previous
  ones and applies only what changed: a new user is identified, new overrides
  resolve the policy again, scripts, rules and vendors are declared again, and
  the network and iframe blockers are added, updated or removed.
- `setEnabled(enabled)`, `enabled` and `subscribe(listener)`. Turning
  `enabled` off renders a separate permissive kernel and keeps the visitor's
  records for when it is turned back on.
- A `prefetch` that is still a promise, when `streamPrefetch` is in its
  modules. The first `/init` waits for it and applies the result instead of
  sending a request.
- A choice of module loading: pass `defaultRuntimeModules`, or swap a factory
  for `lazyRuntimeModule(() => import(...))`.

Every runtime also gains `setLanguage(code)` and `experiment`, and
`setConsentCategories(undefined)` drops the configured list.

`createConsentRuntime` now loads the network blocker and data clearing as
separate chunks, and only when they are configured. Matching requests stay
held until the blocker has loaded.

`@c15t/svelte`'s `ConsentManagerProvider` uses the provider runtime. `enabled`,
`scripts`, `vendors`, `networkBlocker`, `iframeBlocker` and `callbacks` now
update after mount. The `user` the provider mounts with is no longer
identified again on mount; it is sent with `/init` and every save, and a later
change is identified.

**Breaking.** In `@c15t/svelte`, `enabled: false` grants every category, so
every gated script loads, as in React. It used to only close the UI.
Migration: set `enabled: false` only where every script may load, such as an
internal preview build. To hide the UI and keep consent gating, leave
`enabled` on and don't render the banner or dialog.

`@c15t/browser`'s `setLanguage()` does nothing for the current language and no
longer requests the policy while the client is disabled or uses
`consentSource`. `presentation` and the UI theme follow an experiment the
server resolved into `prefetch`.

### Ship the script loader only to pages with scripts

Svelte, SvelteKit, Astro and the `@c15t/browser` npm entries now load the script loader as a separate chunk, only when `scripts` is not empty. A page without scripts or network blocker rules ships about 4 KB of gzipped JavaScript less.

Pages that do configure them still get the code without an extra request:

The script loader and the network blocker share one chunk, so a page with scripts and blocker rules fetches one file, and a returning visitor's held requests are decided when their scripts start. A page with only one of them downloads both.

- **SvelteKit:** add `c15tPreload()` from the new `@c15t/svelte/vite` entry to `vite.config.ts`. `c15tHandle` then adds one `<link rel="modulepreload" fetchpriority="low">` for that chunk to every page whose provider has scripts or blocker rules, prerendered pages included. Low priority lets the app's own chunks go first; the runtime needs the chunk only after hydration. The link carries the provider's `nonce`, else the nonce SvelteKit put on its own scripts. Without the plugin, scripts load one request after the app's JavaScript.
- **Astro:** a site that configures `scripts` (or a `clientEntrypoint`, which may add some) keeps the script loader in its boot script; `networkBlocker` rules in the integration options do the same for the blocker. A site with neither never downloads them.
- **`@c15t/browser`:** the script-tag builds (`c15t.js` and friends) are unchanged. With the npm package, the chunk loads when c15t starts; your bundler names it (it starts from `@c15t/core/dist/modules/loader-and-blocker.js`), so add your own `modulepreload` with `fetchpriority="low"` for it if returning visitors' scripts must start sooner.

`@c15t/core/runtime/on-demand` exports `createConsentRuntimeWith(options, modules)`, a configure-once runtime that mounts the module factories you choose, and `mountRuntimeIAB`, next to `onDemandRuntimeModules`. It is separate from `@c15t/core/runtime/provider`, so a provider that loads modules through its own `import()` calls gets no unused chunks from it under esbuild, and a page that configures once gets none of the provider runtime's. The new `@c15t/core/runtime/on-demand-factories` entry (`c15t/runtime/on-demand-factories`) exports each on-demand factory on its own (`scriptLoaderOnDemand`, `networkBlockerOnDemand`, `clearOnRevocationOnDemand`, `connectConsentSourceOnDemand`), for a host that imports some modules statically and loads the rest on demand; the first two each load a chunk with only their module. Astro uses them, so a site with `scripts` keeps the script loader in its boot chunk instead of a chunk of its own.

**Breaking.** `boot()` from `@c15t/astro/client`, called without the integration, no longer mounts a script loader, network blocker or `consentSource` connection itself; the integration's page script registers them. Called on its own with `scripts`, `networkBlocker` or `consentSource` in its options, it throws. Add the `c15t()` integration to `astro.config` for those pages, or leave those options out of a standalone `boot()`.

### One preference draft for every framework

React, Vue, Svelte and the `@c15t/browser` preference dialog now share one
draft, `createPreferenceDraft` from `c15t/preference-draft`, so unsaved
choices behave the same everywhere:

- **Stale drafts.** A draft with an unsaved change goes stale when the
  policy, the displayed categories or the vendor list changes. Saving it
  records nothing until the visitor reviews it (`reset()`). A draft with no
  unsaved change follows the policy and is never stale; Vue used to mark it
  stale. The `@c15t/browser` dialog used to drop unsaved changes silently;
  it now shows a review notice.
- **Choices saved elsewhere.** When another surface or tab records a choice,
  switches the visitor left alone take the new value and moved ones keep
  theirs. React used to write the old values back on save.
- **Category order.** Every preference form, and `runtime.consentCategories`,
  lists categories in one fixed order: necessary, functionality,
  measurement, experience, marketing. Vue and `@c15t/browser` used the
  configured `consentCategories` order.
- **Draft values.** `values` lists every category; ones the policy does not
  offer read `false`. Vue and Svelte listed only the displayed ones.
- **Late defaults.** Presentation defaults from an experiment arm assigned
  after the dialog opened apply only while the visitor has changed nothing.
- **IAB dialog in Vue.** Each switch writes the CMP selection at once, as in
  React and Svelte. Closing the dialog keeps those changes, and saving can
  no longer overwrite a newer receipt with an older copy.

React's banner buttons no longer load the draft: it ships with the
preference dialog, which takes about 1.4 KB gzip off the first load of a
page that renders a banner. The `@c15t/browser` ES module build loads its
preference dialog and the draft as a separate chunk, in idle time once the
banner or trigger shows; the script-tag files stay one file each.

In Svelte the draft now ships with `ConsentWidget` and `ConsentDialog`
instead of `ConsentManagerProvider`. The state API keeps its synchronous
shape. `setSelectedConsent()` calls made before the draft loads apply in order
when it lands, and `saveConsents('custom')` waits for it.

**Breaking:** in headless Svelte code that renders neither component,
`selectedConsents` and `draft` read empty on first use, because the draft
loads then, and fill in reactively once it lands. A one-off read outside a
reactive context gets the empty values. Migration: read them in a reactive
context (`$derived`, `$effect` or markup).

**Breaking:** the runtime's `stageVendorConsent()` and `resetVendorDraft()`
are removed. Pass vendors to the save
(`kernel.commands.save({}, { vendors: { 'x-pixel': false } })`) or stage
them on a preference draft. Vue's `useConsentDraft()` returns
`displayedCategories` and `vendors` as computed refs, takes no argument, and
no longer has `reseedOnNextRecord()`; call `reset()` after a bulk save
instead.

### Every adapter closes consent surfaces the same way

Accept, reject and save now decide which surface shows next through one module in `@c15t/core`, so React, Vue, Nuxt, Svelte, Astro and `@c15t/browser` behave alike:

- After a choice, the banner shows only while the policy still owes a choice or a notice. A choice saved while the policy is still loading, or after it failed to resolve, no longer brings the banner back in Vue, Nuxt and `@c15t/browser`.
- A banner reopened for a visitor who already chose now closes once the new choice is recorded in React and Svelte, as it already did in `@c15t/browser`.
- On Astro, `acceptAll()`, `rejectAll()` and the banner's Accept and Reject buttons go through the IAB CMP under an IAB policy, so the TC string records the choice. Before, they saved categories only. `acceptAll()`, `rejectAll()` and `save()` now also close an open banner or dialog once the choice is recorded.

The rules are public at `c15t/surface-actions` (`@c15t/core/surface-actions`) for custom UI: `hasConsentUI()`, `hasConsentPreferences()`, `showConsentSurface()`, `saveConsentSurface()`, `saveIABConsentSurface()` and `saveConsentBlanket()`.

### React provider on the shared runtime

`@c15t/react`'s `ConsentProvider` now renders the runtime from
`createConsentProviderRuntime`, the same one the Svelte provider uses, instead
of its own copy. Its props, hooks and the `runtime` prop are unchanged.
`ConsentRoot` in `@c15t/nextjs` and `@c15t/tanstack-start` picks this up.

**Breaking.** `persistence` and `storageConfig` are read once, when the
provider mounts. A new storage key used to move the stored choice to the new
key; now the choice stays where it was, data clearing keeps protecting that
key, and a warning is logged outside production. The same applies to every
provider runtime, including Svelte's. Migration: remount the provider to move
storage.

Behaviour that changes:

- A `prefetch` that is still marked `initialPolicyPending` is no longer
  adopted as the answer: the provider sends `/init`.
- Adopting a server-resolved `prefetch` raises `init:applied`, as an `/init`
  response does.
- A streamed `prefetch` that carries an experiment but arrives after mount
  keeps `experiment` in the `/init` request the provider falls back to.
- A provider rendered under a `consentSource` raises `init:applied` once the
  source is connected.
- After mount, a new `user`, `vendors`, `scripts` or blocker options apply
  once a small chunk has loaded, the first time options change. `enabled`,
  `overrides` and `consentCategories` still apply at once, and requests that
  new network rules match are held until the blocker has them.

`ConsentProvider` loads the code that applies a `prefetch` promise only when it
gets one, so an app that never streams consent state doesn't download it.
`ConsentRoot` in `@c15t/nextjs` and `@c15t/tanstack-start`, whose `state` is
usually streamed, ships that code in its first-load chunk, so a streamed state
applies as soon as it arrives instead of after one more request.

`@c15t/react`'s index now re-exports its values in groups with `export *`.
The names are the same. Under esbuild's code splitting, an app that imports
only `ConsentProvider` or a hook no longer loads the dialog trigger, branding
and draft modules on first load, because the deferred dialog no longer pulls
every module the index names into the first chunk.

`@c15t/ui`'s `setupColorScheme` moves to its own module,
`@c15t/ui/utils/color-scheme`. A provider that sets the color scheme no longer
shares a chunk with the dialog's focus-trap and scroll-lock helpers.
`@c15t/astro` imports it from the new path.

**Breaking.** `@c15t/ui/utils/dom` no longer exports `setupColorScheme`.
Migration: import it from `@c15t/ui/utils/color-scheme` or `@c15t/ui/utils`.
The old path is not kept as a re-export: Vite 8 (Rolldown) counts unused
imports when it checks a build's chunks for cycles, and in TanStack Start that
re-export closed one, so each module a lazy chunk shared with the route became
its own first-load file.

### Provider runtime

- `c15t/runtime/provider` (`@c15t/core/runtime/provider`) exports what a
  provider that loads modules on demand needs: `createConsentProviderRuntime`,
  `lazyRuntimeModule` and `lazyStreamPrefetch`, which loads the
  streamed-prefetch code only for a runtime whose `prefetch` is a promise.
  Importing `c15t/runtime` instead can keep the statically imported default
  modules in the first chunk under esbuild.
- `update()` returns a promise that settles once every change has applied.
  The comparison behind it loads with the first `update()`.
- A `consentSource` connects through a new `connectConsentSource` module
  (part of `defaultRuntimeModules`). The React provider imports it on demand;
  until it connects, no optional category is granted.
- IAB mounts through a new `mountIAB` module (`mountRuntimeIAB`, part of
  `defaultRuntimeModules`). A provider that passes its own modules without it
  ignores `iab`.
- With a script loader that loads on demand, data clearing now subscribes after
  the loader has loaded, so revocation callbacks run before browser data is
  removed.
- `persistence.now` is passed through to persistence; the runtime used to drop
  it.

### One manifest cache for every server adapter

Next.js, Nuxt, SvelteKit, Astro and TanStack Start now read the backend manifest through one function, `fetchCachedManifest` from `@c15t/core/server`, and share one in-process cache of up to 128 entries. Before, SvelteKit and Astro kept a separate 64-entry cache and Next.js a third one, and each took different options.

The cache key is now the same for every caller. Query parameters are sorted by name and the URL fragment is dropped, so `?b=2&a=1` and `?a=1&b=2` read one entry and reach the backend as one request. That request keeps the first caller's URL and query as written, so a signed `manifestURL` still verifies. Request headers that equal the ones the cache sends anyway (`accept: application/json` and the c15t protocol headers) no longer split the cache. The `init` option passes a framework fetch hint such as Next.js `{ next: { revalidate } }` and is not part of the key.

**Breaking.**

- `@c15t/core/libs/manifest-cache` and `c15t/libs/manifest-cache` are removed. Import `fetchCachedManifest` and `clearManifestCache` from `@c15t/core/server` (`c15t/server`) and pass `sourceURL` instead of `url`. The `CachedManifest` type is now `CachedManifestResponse`.
- `fetchCachedManifest` from `@c15t/core/server` and `@c15t/astro/api` takes `sourceURL` instead of `config` (build it with `resolveManifestSourceURL({ backendURL, manifestURL })` from `@c15t/core/server`), and reads the shared cache. The `ManifestSourceConfig` type is removed; use `ManifestSourceOptions`.
- `@c15t/vue/runtime/server/manifest-mode` and `c15t/vue/runtime/server/manifest-mode` are removed. Import the manifest cache and its helpers from `@c15t/core/server` instead, and `resolveManifestInit` and `getResolverInputsFromHeaders` from `@c15t/core/transports/manifest-cache`; `clearManifestRouteCache()` is `clearManifestCache()`.

### One consent route handler for every server adapter

The `/manifest` and `/init` routes of Next.js, TanStack Start, SvelteKit, Astro and Nuxt now run on one handler, `createConsentRouteHandler` from `@c15t/core/server`. Each adapter keeps its own entry point (route handlers, server routes, `RequestHandler`, `APIRoute`, h3 event handlers) and the same options. The copies had drifted; every adapter now follows these rules:

- The manifest route passes only a `language` query parameter that looks like a language tag to the backend. Other parameters a visitor adds are dropped, so they no longer reach the backend or add manifest cache entries. SvelteKit, Astro and Nuxt used to forward the whole query string.
- The manifest route passes `cache-control`, `etag`, `last-modified` and `content-language` through, sends an adjusted `age`, and answers a matching `If-None-Match` with `304`. It never adds a `cache-control` header the backend did not send.
- The init route negotiates the policy contract in every adapter (before, only Next.js and Nuxt did), always answers with `x-c15t-policy-contract: 1`, and echoes `resolvedOverrides` and `resolvedPrivacySignals` (Next.js did not). A resolution that did not match carries no `policySnapshotToken`, `gvl`, `gvlReference`, `cmpId` or `customVendors`.
- A vendor list that cannot be loaded fails the init request. Astro answered `gvl: null`, which the browser reads as "IAB is off". The default vendor-list fetch now goes through the shared server cache with a five-second deadline. SvelteKit and Astro used an uncached fetch, and SvelteKit's had no deadline.
- When the manifest cannot be read and `backendURL` is set, the init route asks the backend's own `/init` and passes on its `vendors`, `vendorListVersion` and `resolvedPrivacySignals`. This covers backends without `/manifest`. It was Nuxt-only.
- A session report is skipped when the request was aborted before the route answered, in every adapter. The rest of an aborted request goes to the platform's `waitUntil`.
- `x-c15t-timeout-ms` on an init request bounds the manifest read, the vendor list and the `/init` fallback, in every adapter. Nuxt's server render already sent it.
- With `proxy` on, the manifest request carries the cookies `cookieNames` names and the extra `forwardHeaders` in SvelteKit too, not only TanStack Start, and a manifest read with them is answered `private, no-store`.
- On a catch-all route, `init` or the route root answers init, `manifest` answers the manifest, and any other path is proxied with `proxy` on or answers `404`. SvelteKit used to answer other paths with init. TanStack Start now answers the route root with init.

`fetchCachedGvl` from `@c15t/core/server` now reads and fills the same process cache as the one from `@c15t/core`, instead of a separate one.

**Breaking.**

- `@c15t/nextjs/api` no longer exports `fetchCachedManifest`, `getSMaxAge` or `ManifestFetchResult`. Use `fetchCachedManifest` from `@c15t/core/server`. `manifestGET` no longer substitutes `public, s-maxage=300, stale-while-revalidate=86400` when the backend sends no `cache-control`, and no longer sends `x-c15t-next-revalidate`. Its configuration error now reads `@c15t/nextjs: pass backendURL or manifestURL.`
- In `@c15t/astro/api`, `resolveManifestInit` rejects when an IAB policy's vendor list cannot be loaded instead of returning `gvl: null`, and the `FetchGvl` callback receives `fetch` typed as `typeof globalThis.fetch`. The server render then leaves the policy to the browser.
- In `@c15t/svelte/kit`, a catch-all route answers `404` for any path other than `init`, `manifest` or the route root, unless `proxy` is on. It used to answer those paths with init. Migration: send init requests to `<route>/init` or the route root; c15t's own clients already do.

### One server-side consent resolution for every adapter

`resolveConsent` in Next.js, TanStack Start and SvelteKit, `loadConsent` and `c15tHandle` in SvelteKit, the Astro middleware and the Nuxt plugin now resolve a request's consent state through one function, `resolveRequestConsent` from `@c15t/core/server`. Each adapter keeps its own entry point and reads the request with its framework's API. The copies had drifted; every adapter now follows these rules:

- **What the backend receives.** A hosted `/init` request carries the resolved country, region, language and GPC signal, the `user-agent`, and the experiment arm while the visitor has no stored choice. Over `https` or to a loopback host it also carries the consent cookie (`cookieName` or `storageConfig.storageKey`) and any `forwardHeaders`. It never carries the rest of the cookie jar: Next.js and SvelteKit used to send every cookie the site owns. The visitor IP travels as `x-forwarded-for` only with `trustForwardedHeaders`; Next.js and SvelteKit used to copy the client's `x-forwarded-for`. `forwardHeaders` cannot name `cookie` or a `forwarded`/`x-forwarded-*` header. A manifest request carries nothing about the visitor unless you name headers or cookies for it.
- **Own routes.** A server render never fetches the app's own consent routes over the network: the routes an adapter mounts (TanStack Start `routePrefix`, `/api/c15t` by default; Astro's injected endpoints) or declares (Next.js `config.manifestURL` and `config.initURL`). It renders without a server decision and, in Next.js, says why in development. SvelteKit and Nuxt reach their own init route in-process through `event.fetch` and Nitro's local fetch, as before. Next.js mounts nothing under `/api/c15t`, so a `backendURL` of `/api/c15t` (a rewrite or a mounted backend) is still asked for `/init`. A hosted request to the app's own origin is marked; a render whose request carries the mark does not fetch its origin again, so a prefix that answers with a page cannot loop.
- **Next.js manifest source.** With `config` and a same-origin `config.manifestURL`, `resolveConsent` reads `${config.backendURL}/manifest` through the same process cache entry the manifest route uses, instead of fetching that route. When `config.backendURL` is the `/api/c15t` rewrite prefix, pass the handlers' upstream URL as `resolveConsent`'s `backendURL` too.
- **GPC.** Every adapter reads `x-c15t-gpc`, then `sec-gpc`, and leaves an absent signal `undefined`. SvelteKit read only `sec-gpc` and turned a missing header into `false`.
- **Budget.** `timeoutMs` means the same everywhere: `false` or `Infinity` waits for the upstream, and a value that is not a finite, non-negative number uses the 500 ms default. Astro and Nuxt turned `NaN` into no budget. `@c15t/svelte/server`'s `resolveConsent` now has the same 500 ms default; it had none.
- **Shared renders.** A prerendered or cached render reads no visitor facts, carries no stored records, clock, GPC signal or experiment arm, and makes no hosted or manifest request; offline mode still resolves. TanStack Start applies it while it prerenders and accepts `shared`. SvelteKit accepts `shared` on `c15tHandle` and `loadConsent`; pass SvelteKit's `building` flag. Astro (`isPrerendered`) and Nuxt (prerender and cache route rules) keep their rules.
- **Vendor list.** The full Global Vendor List is replaced by a reference whenever the browser can fetch it the same way: no custom `fetch`, and no cookie or private header on the request. The app's own init route reads no cookie, so SvelteKit and Nuxt in-process renders send none and keep the reference.

**Breaking.**

- `@c15t/nextjs/server` no longer exports `DEFAULT_FORWARD_HEADERS` (`x-forwarded-for` and `user-agent`), and there is no default list to extend. `resolveConsent` always sends `user-agent`, sends the visitor IP as `x-forwarded-for` only with `trustForwardedHeaders: true`, and adds the request headers you name in its `forwardHeaders` option. `onError` receives an error that names the URL, with the original failure as `cause`.
- `@c15t/astro/api` no longer exports `loadConsentManifest`, `resolveManifestInit`, `resolveSessionReportURL`, `ResolvedInitOutput` or `SessionReportTarget`; the server render uses `resolveRequestConsent`. The server render no longer sends the consent cookie over plain HTTP to a same-origin host that is not loopback.
- `@c15t/vue/runtime/manifest` no longer exports `C15T_TIMEOUT_HEADER`, `DEFAULT_NUXT_RESOLVE_TIMEOUT_MS` or `resolveNuxtTimeoutMs`. Use `CONSENT_ROUTE_TIMEOUT_HEADER` from `@c15t/core/server`. The Nuxt plugin keeps the resolved state in `useState('c15t:consent')` instead of a `useFetch` result under `c15t:init`. On a route rendered only in the browser (`ssr: false`), the plugin no longer holds the app's mount until `/init` answers: the app paints first and the runtime starts init once it mounts. The Nuxt client bundle drops `useFetch` and the vendor-list deferral code from the plugin (about 4.6 KB gzip of initial JavaScript in the benchmark app).
- In `@c15t/svelte/kit`, `C15tHandleOptions` is an interface with `shared`, and `loadConsent`'s `fetch` is used only for a backend on another origin; same-origin URLs always go through `event.fetch`.

## @c15t/svelte@3.0.0-alpha.4 (alpha)

### Resolve a relative backendURL against the request, not forwarding headers

A relative `backendURL` or `manifestURL` no longer resolves against client-controlled forwarding headers. The server helpers previously built the backend origin from `x-forwarded-host`, `x-forwarded-proto` or `referer` when present, so a request that set them could make the server send its `/init` or manifest request, with the request's cookies and forwarded headers, to another host.

A relative URL now resolves against the URL the framework resolved the request under (`event.url` in SvelteKit, `request.url` in Next.js route handlers, TanStack Start and Astro), or against the `host` header where no request URL exists (Next.js `resolveConsent`, `fetchSSRData`). A bare `host` resolves over `https` for a domain name and over `http` for `localhost`, an IP address, or a single-label host such as `app:3000`. The `referer` header is no longer used.

Apps behind a proxy that sets forwarding headers and drops incoming ones can opt back in with `trustForwardedHeaders: true` on SvelteKit `loadConsent` and `resolveConsent`, Next.js `resolveConsent`, `createNextConsentRouteHandlers` and `createPagesApiHandlers`, and `@c15t/react/server` `fetchSSRData` and `normalizeBackendURL`, matching the existing TanStack Start option. The rule lives in `resolveRequestBackendURL` and `resolveRequestOrigin`, new exports of `@c15t/core/server`, which every server adapter now shares. With the option set, the forwarded host and the forwarded scheme apply independently, so a proxy that keeps `host` and only sets `x-forwarded-proto` or `x-forwarded-ssl` still decides the scheme.

The SvelteKit and `@c15t/react/server` helpers also stop passing the client's `forwarded`, `x-forwarded-host` and `x-forwarded-proto` headers to the backend, including when `forwardHeaders` names them in SvelteKit. `extractRelevantHeaders` in both packages leaves them out unless called with `{ trustForwardedHeaders: true }`. `fetchSSRData` still makes its `/init` request when those headers are the only ones besides `host`; it just does not forward them.

`resolveBackendURL` from `@c15t/schema/types` is deprecated in favor of `resolveRequestBackendURL`. It now follows the same rule by default: it reads only the `host` header, and ignores `x-forwarded-*` and `referer` unless its new third argument is `{ trustForwardedHeaders: true }`, which restores the previous resolution order. The forwarded values are now validated like `host`: the first entry of a comma-separated list is used, a scheme other than `http` or `https` is ignored, and a host that is not a bare authority resolves to `null`.

### Update documentation links

Point documentation links in CLI prompts and errors, runtime warnings, TSDoc, package READMEs and package homepages at the current c15t.com docs pages. The old addresses led to pages that were moved or removed.

### Show only necessary when a site declares no categories

A site that declares no categories, through `consentCategories`, scripts, network rules, vendors or discovered frames, now offers only Strictly necessary under a permissive policy, as in v2. The banner still appears when the policy asks for a choice. Accept all, Reject all and Save each record an acknowledgement that keeps the banner dismissed after reload, and hosted and manifest modes send a consent receipt for necessary alone. The acknowledgement expires with the policy's choice validity or a policy change, and a category declared later asks again. Strict policies and IAB TCF policies still offer their whole scope.

The Astro server now judges a visitor against the categories the page's `consentCategories`, `scripts` and network rules declare, so it renders the same banner decision as the browser. Browser `hasConsented()` and the `after-consent` trigger treat the acknowledgement as a decision.

In React Native, the Swift and Kotlin cores apply the same rule when the app sets no `consentCategories`: a permissive policy offers only Necessary, any save records the acknowledgement and sends the necessary-only receipt, and strict policies still offer their whole scope. A declared list now also narrows what Accept all and Reject all confirm, as on the web.

### Forward consent saves through the SvelteKit consent route

`createSvelteKitConsentRouteHandlers` answered `GET` only, so a provider
using `hosted({ url: '/api/c15t' })` got `405` on every save. Pass
`proxy: true` and the handlers add `POST`, `PATCH`, `PUT`, `DELETE` and
`OPTIONS`, which forward to `backendURL`. `GET` forwards paths other than
`init` and `manifest`, which are still resolved in-process. Only those
exact rest paths stay local, so a `paths` entry such as `reports/manifest`
is forwarded. Export all six from the catch-all route:

```ts
// src/routes/api/c15t/[...path]/+server.ts
export const { GET, POST, PATCH, PUT, DELETE, OPTIONS } =
	createSvelteKitConsentRouteHandlers({ backendURL, proxy: true });
```

The option and its rules match `createConsentServerRoute({ proxy })` in
`@c15t/tanstack-start`: only `subjects`, `subjects/:id`, `init`,
`manifest`, `health`, `status` and any `paths` you add are forwarded, and
anything else gets `404`. Cookies are forwarded only when `cookieNames`
names them. The client address comes from `event.getClientAddress()`, and
`x-forwarded-host` and `x-forwarded-proto` from `event.url`.

A relative `backendURL` or `manifestURL`, such as `/api/self-host`, is now
fetched through `event.fetch`, so SvelteKit answers it in-process. The
route handlers used to resolve it against `event.url`, which on
adapter-node without `ORIGIN` takes its host from the client's `Host`
header, so a forged header could send the manifest, init or proxied
request to a host of the client's choosing and return its response. The
`fetch` option now applies to absolute URLs only.

To a remote backend over plain `http:`, the proxy sends only the public
browser headers: no cookies, no custom headers and no `x-forwarded-for`.
Such a backend no longer sees the visitor's IP address, so it cannot use it
for geolocation or rate limiting; use an `https:` backend URL to keep it.
Loopback `http:` backends still receive all three.

The proxy rules now live in `@c15t/core/server` as `forwardConsentRequest`,
`resolveConsentProxyOptions`, `isConsentProxyPathAllowed` and related
helpers, and both adapters use them. Each adapter supplies only what its
framework can trust for the forwarding headers. Both proxies now answer
`504` with a JSON body when the backend misses the deadline and `502` when
it cannot be reached, instead of a framework error page. They also stop
passing `TE`, `Trailer` and any header the backend's `Connection` value
names on to the browser. TanStack Start's proxy otherwise behaves as
before.

### Start the banner's entry from the stylesheet, and keep the collator off the init path

Canonical sets and fingerprint keys were sorted with
`String.prototype.localeCompare`, whose first call initialises the ICU
collator on the main thread before the banner can show. They now use a
comparator that applies the same root-collation order to printable ASCII
directly and only falls back to the collator for other strings, so every
fingerprint stays byte-identical.

Every framework also started the banner's entry transition its own way: the
script tag and Svelte inserted the hidden state, forced a layout and flipped
the class; React rendered hidden and flipped after a timer; Vue handed the
flip to `Transition`; Astro's prerendered banner did not animate at all.
`@c15t/ui` now carries the entry as `@starting-style` states, the
`bannerEntering`, `overlayEntering`, `dialogEntering` and `contentEntering`
classes, and each framework renders the banner in its visible state with the
entering class. The transition runs from the first frame with no hidden
render or layout read, and it runs the same way whether the banner arrives
from the server or the client. Astro's prerendered banner now fades in at
first paint like the others. Browsers without `@starting-style` show the
banner in place; the script tag keeps its class flip for them.

### Count each experiment arm's visitors through `/init`

The backend now learns which arm a visitor runs before they choose, so a dashboard can compute an opt-in rate per arm without any analytics setup. While a visitor has no stored choice, `/init` carries their arm in an `x-c15t-experiment: <id>=<arm>` header, and the backend adds `experiment: { id, arm }` to that request's session report. Manifest-mode renders and init routes put it on the report they send to `POST /sessions`. A visitor who already chose is not counted, because they are not shown the banner.

On a server-rendered page, pass the experiment with the visitor's arm to `resolveConsent({ experiment: { ...bannerShape, arm } })` in `c15t/next`, `@c15t/tanstack-start` and `@c15t/svelte`. The server sends only `{ id, arm }` to the backend, and the returned state carries the experiment to the client, so the provider needs no `experiment` option of its own. A streamed (unawaited) state arrives after the provider mounts, so pass the experiment to the client too; the provider warns in development when you forget. Astro and Nuxt send the arm they rendered on their own. `@c15t/schema` exports `CONSENT_EXPERIMENT_HEADER`, `formatExperimentHeader` and `parseExperimentHeader`, and the session report schema gains an optional `experiment`.

The `choice:recorded` kernel event and `onChoiceRecorded` payload now include `uiSource` and `consentAction`, and `onSurfaceShown` and `onChoiceRecorded` carry the arm, so forwarding experiment events to GTM, PostHog or any other tool is one callback.

Opt-out experiments are measurable too. The `notice:dismissed` kernel event now carries `surface`, `timeToDecisionMs` and `experiment`. The surface is the snapshot's `activeUI`, so a programmatic `dismissNotice()` with no prompt open reports `surface: 'none'` and no timing, the same as a programmatic `save()`.

Dev-tools show the assigned experiment arm and the first impression time of each surface on the Policy tab.

### A/B test banner presentation with any flag provider

Add an `experiment` option for A/B tests on banner and preferences presentation. Your `presentation` is the `control` arm; `arms` lists what every other arm changes. Pass the `arm` your feature flag resolved (Vercel Flags, PostHog, LaunchDarkly, GrowthBook, Statsig), or a `split` such as `{ control: 60, wall: 40 }` for c15t to pick. `defineExperiment()` infers the arm names, so a misspelled `arm` or `split` key is a type error.

```ts
experiment: {
  id: 'banner-shape',
  arms: { wall: { prompt: { variant: 'wall' } } },
  arm: flagValue, // or split: { control: 60, wall: 40 }
}
```

The arm is merged over `presentation` and exposed as `snapshot.experiment` (React and Vue `useExperiment()`, Svelte `state.experiment`, browser `client.presentation`). It rides on `surface:shown` and `choice:recorded` and is saved with the choice as `metadata.experiment`, but only once the banner has shown it in the current page. A returning visitor who changes their choice from a footer link is not counted toward an arm they never saw.

When c15t picks the arm, it does so when the page starts, before `/init`, and holds the banner until the arm is checked, so the visitor never sees one banner swap for another; on a server-rendered page the banner appears after hydration. The arm is stored as `{ id, arm }` under `c15t-experiment-v1` once the banner has shown it. Nothing is stored for a visitor who is never prompted or for an arm from your flag, and no identifier is stored.

Arm validation loads as its own chunk, only when `experiment` is set, so a site without an experiment ships none of it. It is also exported from `c15t/experiment`, where `validateExperiment()` lets a test fail a build on a rejected arm.

Nothing in the experiment throws into the page. An undeclared `arm` or an unusable `split` logs an error and runs no experiment. An arm that trips a presentation diagnostic under the visitor's policy is not shown to that visitor, who sees `control` and is not counted, unless `acknowledgeDiagnostics: true`, which is recorded with the arm.

`@c15t/astro` resolves the arm on the server: per request through `consentMiddleware({ experimentArm })` from `@c15t/astro/middleware` with `middleware: false`, or one fixed `arm`. Arms vary presentation and theme, not copy.

An arm can also carry `theme` overrides (`arms: { bold: { theme: { colors: { primary: '#0a0a0a' } } } }`), merged one token group deep over the host `theme`. Read the merged theme with React `useResolvedTheme()`, Vue `useResolvedTheme(theme)`, Svelte `getConsentManager().theme` and browser `client.theme`. In React, render its tokens with `<ConsentTheme theme={useResolvedTheme()} />`.

### Support SvelteKit 3

`@c15t/svelte` now accepts `@sveltejs/kit` 2 or 3 as a peer dependency. Before, npm refused to install it next to SvelteKit 3 with an `ERESOLVE` peer conflict.

`c15tHandle()` now returns its own `C15tHandle` type, exported from `@c15t/svelte/kit`, instead of SvelteKit's `Handle`. SvelteKit 3 moved `Handle` from `@sveltejs/kit` to `@sveltejs/kit/hooks`, so with the default `skipLibCheck` the old return type became `any` in SvelteKit 3 apps. `C15tHandle` is assignable to `Handle` in both versions, so `export const handle = c15tHandle()` and `sequence(c15tHandle(), yourHandle)` work unchanged.

SvelteKit 3's Cloudflare adapter no longer exposes `waitUntil` on `event.platform`, and its Vercel adapter has no edge runtime. On those platforms, pass the platform's `waitUntil` as `onBackgroundRevalidate` to `createSvelteKitConsentRouteHandlers`, so background manifest refreshes and visit reports finish after the response:

```ts title="src/routes/api/c15t/[...path]/+server.ts"
import { createSvelteKitConsentRouteHandlers } from '@c15t/svelte/kit';
import { waitUntil } from 'cloudflare:workers'; // Vercel: '@vercel/functions'

export const { GET } = createSvelteKitConsentRouteHandlers({
	backendURL: 'https://your-project.inth.app',
	onBackgroundRevalidate: (promise) => waitUntil(promise),
});
```

If you pass `loadConsent` a relative `backendURL` together with your own `fetch`, the call goes to the origin of `event.url`. SvelteKit 3's `adapter-node` ignores the `ORIGIN` environment variable without a warning and takes the host from the `Host` header instead, so move `ORIGIN` to `paths.origin` in the `sveltekit()` options, or pass an absolute `backendURL`.

If you self-host `@c15t/backend` inside a SvelteKit 3 route, import it dynamically in the route. A static import can fail the build with `Invalid export` for that route. See the [self-hosting quickstart](https://c15t.com/docs/self-host/quickstart#sveltekit).

### Load the Tailwind 3 PostCSS plugin from the package you installed

Every package that publishes a c15t stylesheet now exports the Tailwind 3 PostCSS plugin as `<package>/postcss-tailwind3`, so you no longer install `@c15t/ui` just to list it:

- `c15t/postcss-tailwind3` for apps that install `c15t` (React, Next.js, TanStack Start, Vue, Nuxt and Astro)
- `@c15t/svelte/postcss-tailwind3` for Svelte and SvelteKit
- `@c15t/browser/postcss-tailwind3` for script tag pages that style the light DOM
- `@c15t/react/postcss-tailwind3`, `@c15t/nextjs/postcss-tailwind3`, `@c15t/tanstack-start/postcss-tailwind3`, `@c15t/vue/postcss-tailwind3` and `@c15t/astro/postcss-tailwind3` for apps that install an adapter directly

```js title="postcss.config.mjs"
export default {
	plugins: {
		'c15t/postcss-tailwind3': {},
		tailwindcss: {},
		autoprefixer: {},
	},
};
```

Each one re-exports `@c15t/ui/postcss-tailwind3`, so configs that already list that name keep working. The plugin must still come before `tailwindcss`.

`c15t setup` now adds the plugin from the package it installs, `c15t/postcss-tailwind3`, or `@c15t/react/postcss-tailwind3` and `@c15t/nextjs/postcss-tailwind3` in apps that installed those directly, and no longer installs `@c15t/ui` for Tailwind 3. It leaves a config alone when any c15t `postcss-tailwind3` entry, including `@c15t/ui/postcss-tailwind3`, already runs before `tailwindcss`.

### Rename the remaining `frame` names to `consentGate`

**Breaking.** `ConsentGate` was called `Frame`, and several names still said so. They now say `consentGate`:

- The translations section `frame` is now `consentGate` (`consentGate.title`, `consentGate.actionButton`, `consentGate.policyBlocked`, `consentGate.loading` and `consentGate.error`) in every bundled language, in `CompleteTranslations` and `Translations`, in the `/init` response schema, in `@c15t/backend` responses and in the React Native translation types. `FrameTranslations` is now `ConsentGateTranslations`, and the old name stays as a deprecated alias.
- The stylesheet `@c15t/ui/styles/components/frame` is now `@c15t/ui/styles/components/consent-gate`, and its custom properties are `--consent-gate-*` instead of `--frame-*`.
- The placeholder's test ids are `consent-gate-placeholder` and `consent-gate-button` instead of `frame-placeholder` and `frame-open-dialog`. Its title now has `consent-gate-title`.

Copy under the old key still works. When custom translations, `i18n.messages`, stored copy or an older backend's `/init` response has `frame`, c15t reads it as `consentGate`, with `consentGate` winning key by key when both are set, and logs a warning once outside production. `@c15t/translations` exports the conversion as `migrateLegacyTranslationKeys`. The `frame` stylesheet subpaths stay as deprecated aliases of `consent-gate` for this alpha.

`theme.slots` has a `consentGate` family for the placeholder: `consentGate` for the card, `consentGateTitle` and `consentGateButton`. React, Next.js, TanStack Start, Vue and Svelte apply them. React and Vue also take the same parts as `components['consent-gate'].root`, `.title` and `.button`, and `components` wins where both set an attribute. `consentGateButton` applies on top of `buttonPrimary`.

### Apply every `theme.slots` style in Svelte

Every stock banner, dialog and preference widget part now takes both the classes and the `style` of its slot. Svelte used to drop `style` on most parts, write camelCase keys such as `backgroundColor` as invalid CSS, ignore `consentDialogOverlay`, and give legal links the classes of the description slot around them. `consentWidgetAccordion` and `toggle` now reach the category list and the category switches, and the IAB banner and dialog now apply their root, card, header and footer slots. Legal links now keep only their stock class, as in React and Vue.

Numeric `style` values get `px` where the property takes a unit, as in React: `{ padding: 8 }` renders `padding:8px`, and unitless properties such as `opacity` or `zIndex` keep the bare number.

### Open the preference dialog without animation when `disableAnimation` is set

The Svelte and script-tag preference dialogs no longer fade and scale in when `disableAnimation` is on. Their overlay and panel now carry `data-disable-animation`, as the Vue dialog does.

### Mirror a `.dark` class when `colorScheme` is unset in Svelte

`ConsentManagerProvider` with no `colorScheme` now copies a `dark` class on `<html>` into `c15t-dark` and follows it as it changes, as the React and Vue providers do. Before, an unset `colorScheme` left `c15t-dark` alone, so a site theme switch that toggled `dark` never reached the consent UI. Pass `colorScheme: null` to keep managing `c15t-dark` yourself.

### Accept `disableAnimation` on the Svelte dialogs

`ConsentDialog` and `IABConsentDialog` take a `disableAnimation` prop that overrides the provider's `disableAnimation` for that dialog, as `ConsentBanner` and the React dialogs already do.

The IAB dialog's backdrop now fades in when the dialog opens, like the consent dialog's and the banners'. It used to appear at full opacity at once. `disableAnimation` on the dialog or the provider turns the fade off, and so does a reduced-motion preference.

### Open the preference dialog with focus on its first control

The consent dialog and the IAB dialog used to focus their own container on
open and draw a focus ring around the whole card for keyboard users. They now
focus the first tabbable control inside the panel, the way dialog libraries
such as Base UI do, so the ring lands on a control. Screen readers still
announce the title and description as focus enters, through the panel's
`aria-labelledby` and `aria-describedby`. Blocking banners keep focusing
their container so no action button is favored. `setupFocusTrap` in
`@c15t/ui` takes an `initialFocus` option, and the React hook, Svelte action
and Vue composable pass it through.

### Pass the backend URL to the server helpers

**Breaking.** The server helpers no longer read c15t configuration from environment variables. Pass `backendURL` or `manifestURL` to them. If you keep the URL in an environment variable, read it in your own code and pass the value.

| Helper | No longer read |
| --- | --- |
| `createNextConsentRouteHandlers`, `createPagesApiHandlers` (`c15t/next/api`, `c15t/next/pages`) | `C15T_BACKEND_URL`, `NEXT_PUBLIC_C15T_BACKEND_URL`, `C15T_MANIFEST_URL`, `C15T_MANIFEST_REVALIDATE_SECONDS` |
| `createConsentServerRoute` (`c15t/tanstack-start/api`) | `C15T_BACKEND_URL`, `VITE_C15T_BACKEND_URL`, `C15T_MANIFEST_URL` |
| `createSvelteKitConsentRouteHandlers` (`@c15t/svelte/kit`) | `C15T_BACKEND_URL`, `C15T_MANIFEST_URL` |
| `manifest()` mode and its injected routes (`c15t/astro`) | `C15T_BACKEND_URL`, `PUBLIC_C15T_BACKEND_URL`, `C15T_MANIFEST_URL` |

These helpers now take a required options argument. Without `backendURL` or `manifestURL`, each request throws, for example `@c15t/nextjs/api: pass backendURL or manifestURL.` Astro's `manifest()` without a `backendURL` or an inline `manifest` fails when `astro.config` loads. `manifestRevalidateSeconds` defaults to `300`.

The ready-made handlers built from environment variables are removed: `GET` and `manifestGET` from `c15t/next/api` and `@c15t/nextjs/api`, and `GET`, `manifestGET` and `initGET` from `c15t/tanstack-start/api` and `@c15t/tanstack-start/api`.

Before:

```ts title="app/api/c15t/manifest/route.ts"
export { manifestGET as GET } from 'c15t/next/api';
```

After:

```ts title="app/api/c15t/manifest/route.ts"
import { createNextConsentRouteHandlers } from 'c15t/next/api';

import { consentConfig } from '@/c15t.config';

export const { manifestGET: GET } =
	createNextConsentRouteHandlers(consentConfig);
```

The init route takes `GET` from the same call. You can pass options instead of a config, for example `createNextConsentRouteHandlers({ backendURL: 'https://your-project.inth.app' })`.

`c15t setup` writes the chosen backend URL into the generated components, `c15t.config.ts` and the `next.config` rewrite as a string. Quotes and backslashes in the URL are escaped, so they no longer break the generated `next.config`. It no longer writes `.env.local` or `.env.example`, no longer asks whether to store the URL in a `.env` file, and no longer accepts `--env`.

### Keep app `i18n.messages` overrides when the backend sends translations

In hosted and manifest mode, the translations from `/init`, from a server prefetch or from a manifest replaced the app's `i18n.messages` for the same language, so a key overridden in code showed the backend's copy instead. This affected React, Next.js and TanStack Start through the React provider, Svelte and SvelteKit (including `resolveConsent()` prefetches), Astro and `@c15t/browser`.

The backend copy is now the base for the visitor's language and the app's `i18n.messages` for that language are deep-merged over it. An app key replaces the backend's text when it differs from c15t's built-in copy for that language, or for its primary language. A key that repeats the built-in text does not hide the backend's copy, so an app that passes the stock bundles to enable languages, such as `{ ...baseTranslations.de }`, still shows edits made on the backend, while a customized key still wins. Keys the backend does not supply keep the app's copy, so a language the backend does not send still shows the app's copy in full. Overrides for other languages are not applied. A regional language such as `de-AT` uses the overrides under `de` when there is no `de-AT` entry.

Built-in copy is known for English and, once `@c15t/translations/all` has loaded, for every bundled language. Without it, every app key counts as a customization. `@c15t/translations` adds `getStockTranslations()` for this, and `/all` registers its languages when it loads. The package now lists `dist/all.js` under `sideEffects`, so a bare `import '@c15t/translations/all'` survives tree shaking.

Astro also deep-merges `i18n.messages` now. Before, a partial override such as `{ cookieBanner: { title } }` replaced the whole `cookieBanner` section and left its other keys empty. A regional `i18n.locale` or `Accept-Language` such as `de-AT` now renders over the `de` bundle instead of English.

`@c15t/core` now exports `offline()`, a mode for `createConsentRuntime()` that resolves policy rules locally. A language set through the kernel, with `overrides.language` or `kernel.set.language()`, switches the copy when c15t's built-in copy or `i18n.messages` has that language, falling back to the primary language, so `de-AT` uses German copy. Built-in copy covers English, and every bundled language once `@c15t/translations/all` has loaded. A language with no copy gets the startup copy back, still labelled with the startup language. The language a server prefetch detected from `Accept-Language` does not switch the copy until the app has asked for a different language. `@c15t/browser` uses this transport, so `data-language`, the `overrides.language` option and `setLanguage()` now switch the copy in offline mode. The Svelte `offline()` mode is unchanged. The JavaScript, Vue and Solid boilerplate from `@c15t/cli generate` now uses core's `offline()`, and the generated offline kernel config passes `translationsFor` with `baseTranslations` from `@c15t/translations/all`, so generated projects switch to any bundled language too. The CLI installs `@c15t/translations` for that config.

`createOfflineTransport()` accepts `translationsFor` and `detectedLanguage` options with the same behavior. Without `translationsFor` it still relabels its copy with the requested language, as before.

`@c15t/core` also adds a `translationOverrides` kernel option, the `applyTranslationOverrides()` and `resolveLocalTranslations()` helpers, and an optional `translationsFor` on the transport factory context.

### Support IAB TCF 2.4

c15t now follows TCF 2.4 and TCF Policies v5.0.b. Existing TC strings stay valid.

- The IAB preference centre shows Features in their own section with the IAB standard text and no controls. Special Purposes stay locked.
- `__tcfapi` TC data includes `vendor.disclosedVendors`.
- `isServiceSpecific` is deprecated. TC strings always set IsServiceSpecific=1.
- Vendors that declare only Special Purposes no longer get a legitimate interest bit.
- GVL schemas keep unknown fields, so `standardTexts` survives the backend cache.

### Migration

Headless IAB UIs: `resolveIABDialogDisplayModel` now returns Features in `featureRows` instead of `essentialRows`. Render them without a control, under `featuresStandardText` or your `features.description` translation when it is `null`.

### Remove the unused `policyRules` option from `ConsentManagerProvider`

`ConsentManagerOptions` accepted `policyRules`, but no Svelte transport read
it: `offline()` resolved its own rules or the recommended pack, so rules
passed to the provider were ignored without a warning. The option is gone
from the type, which matches `ConsentProvider` in `@c15t/react`. Pass rules
to the transport instead:

```svelte
<ConsentManagerProvider mode={offline({ policyRules: [rule] })}>
```

Code that passed `policyRules` to the provider now fails type checking.
Its behavior does not change, because the option never had an effect.

### Warn in development when `theme` tokens have nowhere to apply

`ConsentManagerProvider` applies slots and `consentActions` from `theme`,
but it does not turn colors, radii, typography, spacing, shadows or motion
into CSS in the browser. Passing them without a stylesheet did nothing and
said nothing. In development the provider now logs a warning when `theme`
has tokens and the page has no `<style id="c15t-theme">`. The warning
says to put the `--c15t-*` variables, or the CSS from `generateThemeCSS`,
in your stylesheet and drop the tokens from `theme`. An app that already
compiles its theme into a stylesheet silences it the same way. Production
builds skip the check.

### Keep a `ConsentDialog` held open by `open` on screen after Escape

With `open={true}`, pressing Escape closed the dialog, which then mounted
again as a new element and moved focus. The dialog now follows `open`, as
`ConsentDialog` does in `@c15t/react`: Escape sets the active UI to `'none'`,
and the dialog stays until `open` turns `false`. Without `open`, Escape
closes the dialog as before.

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

### An undeclared vendor reads as not allowed

Breaking change: reading vendor consent for an id that no `vendors` entry, script slug or backend vendor list declares now returns `false`. Before, React's `useVendorAllowed`, Astro's `client.isVendorAllowed` and `@c15t/browser`'s `isVendorAllowed` returned `true` for such an id without checking any category, so a typo or a missing declaration read as allowed before the visitor consented. In development, c15t logs one warning per undeclared id that names the missing declaration. Declare every vendor you read, for example `vendors: [{ id: 'youtube', category: 'measurement', ... }]`.

The rule lives in one helper, `isVendorAllowed(snapshot, vendorId, now?)`, exported from `c15t` and `@c15t/core`. A declared vendor keeps its behaviour: it is allowed when its category condition passes and, outside an IAB policy, the visitor has not switched it off.

Vue gains `useVendorAllowed(vendorId)`, which returns a computed boolean and is auto-imported in Nuxt. The Svelte consent manager from `getConsentManager()` gains `isVendorAllowed(vendorId)`.

Scripts, iframes and network rules that carry an undeclared `vendor` slug are gated as before: they follow their category.

### Pass `shadow` from `ConsentDevTools` to the DevTools panel

`ConsentDevTools` in `@c15t/svelte`, `@c15t/react` and `@c15t/vue` accepted
`shadow` in its props type but never passed it to `createDevTools`, so the
panel always mounted inside a shadow root. The Vue component did not
declare the prop at all. `shadow={false}` now mounts the panel in the light
DOM, with its stylesheet in `<head>`, as the `@c15t/dev-tools` option
describes. Leaving `shadow` out keeps the shadow root.

### Add trigger slots and keep slot classes under `noStyle`

`theme.slots` gains `consentDialogTrigger` and `consentDialogTriggerIcon` for the floating button that reopens the preference center and its icon, the parts React and Vue style with `components.trigger.root` and `components.trigger.icon`. The Svelte `ConsentDialogTrigger` applies both, including a slot's `style`.

`resolveStyles` now keeps theme slot classes and styles under `noStyle` and drops only the stock classes. Before, a component that passed its own `noStyle` flag lost the theme slot's classes, and one that passed a `baseClassName` kept the stock class. In `@c15t/svelte`, the banner, dialog and widget parts now keep their `theme.slots` classes when `noStyle` is set, and the widget's footer button group reads `consentWidgetFooterSubGroup` instead of `consentWidgetFooter`.

### Stop the floating trigger's transitions when `disableAnimation` is set

The floating dialog trigger and the trigger toolbar now carry `data-disable-animation` when the provider's `disableAnimation` is on, and the stylesheet then drops their hover and snap-to-corner transitions. They already stop under `prefers-reduced-motion: reduce`.

## @c15t/svelte@3.0.0-alpha.3 (alpha)

### Mount collapsed preference content on first open

**Breaking.** A collapsed row in the preferences dialog or `ConsentWidget` no longer renders its content until it first opens. This applies to category rows, vendor cards and IAB purpose, stack and vendor rows. The content element is still rendered, empty, so the trigger's `aria-controls` target exists. Its children mount the first time the row opens and then stay mounted, so the close transition keeps its content. Collapsed content was already `inert` and `aria-hidden`, so keyboard and screen-reader behavior does not change.

Opening the dialog used to mount every vendor card inside the collapsed categories. With 100 declared vendors that was 1,625 React components and 1,811 DOM nodes. It is now 112 components and 103 nodes, the same as with no vendors, and the React commit at 4× CPU slowdown drops from 36 ms to 13 ms.

### Migration

- Tests that read a category description, vendor card or vendor details before opening its row: open the row first. `consent-widget-accordion-content-*` and `consent-widget-vendor-content-*` still exist while collapsed, but they are empty.
- Custom compositions of the `PreferenceItem` primitive that need collapsed children in the DOM, for example because custom CSS shows them: pass the new `forceMount` prop to the content part (`PreferenceItem.Content` in React and Svelte, `PreferenceItemContent` in Vue).

### Encode and enforce IAB publisher restrictions

Configure TCF publisher restrictions with `publisherRestrictions` on `createIAB`, `IABProvider`, the runtime's `iab` options or the Astro integration's `iab` options. c15t writes them into the TC string's `PubRestrictions` section, decodes them from stored strings, and reports them through `__tcfapi('getTCData')` as `publisher.restrictions`. Previously that map was always empty and configured restrictions were not encoded.

Consent-gated scripts, network rules and iframes with a `vendorId` now apply the confirmed restrictions: type 0 blocks the purpose, type 1 requires consent and type 2 requires legitimate interest for purposes the vendor list marks as flexible. Accept all grants the vendor signal a restriction needs. Legitimate interest a restriction introduces applies until the visitor objects, so Save Settings encodes it as allowed, matching what the preference centres show.

The React, Vue, Svelte and `@c15t/browser/iab` preference centres list each vendor under the legal basis the restrictions leave it, so a vendor moved to legitimate interest gets an objection control instead of a consent toggle. A purpose whose vendors all use legitimate interest shows no consent switch, only the objection, and display-model rows report this as `hasConsentBasis`. Such a purpose no longer decides its c15t category, so a granular save no longer records a denial that blocks its legitimate-interest vendors; legitimate interest never grants a category on its own. Custom UIs can use `applyPublisherRestrictionsToGVL` from `@c15t/iab/headless` or pass `publisherRestrictions` to `processGVLForDialog`.

IAB gates no longer let a refused c15t category block a target that uses only legitimate interest after publisher restrictions. Such a target needs no consent under TCF, so its purpose and vendor legitimate interest signals, and the visitor's objection, decide. Previously every restriction on a referenced category blocked IAB targets; GPC, opt-out directives and strict scope still do, and the refused category still blocks scripts that name only the category or declare a consent purpose.

Unsupported restrictions throw `PublisherRestrictionError` instead of being dropped. This covers reserved type 3, vendors or purposes missing from the vendor list, legitimate interest for purposes 1 and 3 to 6, basis changes on purposes the vendor does not declare as flexible, conflicting types for one vendor, and restrictions in a string that is not service-specific. `whenReady()`, `save()` and `generateTCString()` reject, and no TC string is written. Retrying `whenReady()` does not fetch another vendor list. With an explicit `gvl`, the error lasts for the handle and saving keeps failing even if the kernel later holds a different list; a CMP following the kernel's list checks a replacement list again. When a replacement vendor list makes a restriction unsupported, the TC authority confirmed under the previous list is cleared. Whenever the CMP withdraws its own authority, including on expiry, it also removes the `euconsent-v2` cookie and localStorage entry. A stored TC string whose restrictions differ from the configuration is not restored; the banner opens again for a returning visitor and closes once they save, IAB gates stay denied until then, and the superseded `euconsent-v2` cookie and localStorage entry are removed. Decoding a string written under TCF policy version 2 or 3 accepts legitimate interest required for purposes 3 to 6, which those versions allowed.

### Keep open tabs in step with stored consent

A choice saved in one tab now reaches the other open tabs on the same origin
without a reload. Before, a tab kept a grant after another tab stored a denial,
and neither `kernel.refresh()` nor `runtime.reinit()` read storage again.

Browser persistence reads stored records again when another tab on the same
origin changes a c15t localStorage key, when the page becomes visible and when
the window regains focus. A tab on another subdomain that shares the consent
cookie gets no `storage` event and catches up on its next focus or visibility
change, and so does every tab when localStorage is unavailable and only the
cookie is stored. Category decisions merge per category, keeping the newer decision for
each, and privacy directives merge as a union. A stored notice or vendor record
replaces the one in memory unless it is older. A record removed from storage is
cleared, so the active policy decides again. Blocked storage or bytes that do
not decode change nothing. Reconnecting does not read storage.

Queued writes follow the same rules. A tab lands its own pending write before it
reads, a choice write stores the per-category merge with what storage holds, a
directive write keeps every stored directive, and the rewrite that adds a
server subject id no longer recreates records another tab cleared. When two
tabs act in the same millisecond, the record stored first wins in both. A
tab that opened before another stored a subject joins the stored subject
unless it identified a different user; a subject id the server resolved is
kept unless a strictly newer stored choice carries another one. Only a
record this tab saw in storage is cleared when it disappears, so a choice
seeded while storage was blocked survives storage becoming readable.

Under an IAB policy, `@c15t/iab` loads the TC string another tab stored once
its choice is reconciled, with its purpose, vendor and special-feature
selections, so `__tcfapi` and the preference controls no longer show the
previous choice. Selections changed in this tab without saving are kept. A
TC string that grants any purpose of a category denied after it was saved
is withdrawn and not restored on the next page load; a partial purpose
selection saved through IAB keeps its TC string. A TC string confirmed before
the reconciled choice's newest decision, such as after a save on a sibling
subdomain that shares the consent cookie, is withdrawn as well, since the TC
string and its receipt belong to one origin. A newer receipt replaces the held
one even when the TC string is identical.

Clearing records now stores the clear epoch, the time of the clear, under
`c15t-epoch` in localStorage and a cookie of the same name, and clearing never
removes it. Every consent record written afterwards records its epoch too.
Decisions confirmed before the epoch are void everywhere: a tab that reconciles
after another tab cleared and saved again drops its pre-clear decisions, a tab
that missed the clear cannot write them back, and browser hydration and server
reads (`readStoredRecordsFromCookieHeader`) ignore them. A decision in the
clearing millisecond counts only from a tab that had seen the clear. Each clear
moves the epoch forward even after the clock went back, and an epoch up to an
hour ahead of the clock is kept. Records from before any clear, including v2
and legacy records, read as epoch 0 and are unaffected; a corrupt epoch also
reads as 0, and a record whose epoch field is corrupt is kept.

The consent cookie stays authoritative, but a denial in its localStorage copy
that is newer than the cookie's decision is now applied on top of it, so a
dropped cookie write no longer keeps an older grant in force. Copies written
under different clear epochs are cut to the later epoch first, and the
subject comes from the later copy. Privacy directives from both copies of the
privacy record apply, a newer local vendor list adds denials without lifting
any (a vendor copy from before the last clear is ignored), and the newer notice
dismissal applies. A newer local
grant is still not applied.

This changes the stored format: after a clear, the consent cookie gains
`&e=<time>` (16 bytes) and the localStorage record an `epoch` field (22 bytes).
Visitors who never cleared store what they did before. Older c15t builds reject
both the cookie and the localStorage record once they carry the epoch and treat
the visitor as undecided, so under an opt-out policy they grant optional
categories by default until a new choice is saved. Deploy the new build to every
page of the site before visitors can clear their records.

When two tabs write at the same moment and one write drops the other tab's
category or directive, the tab that lost it writes it back on its next
reconciliation, including directives it kept from storage in its own write.
Under an IAB policy, a TC string that grants a category a
reconciled denial covers is withdrawn before any `__tcfapi` listener is
notified, and one that predates another tab's newer choice is held back until
this tab reads that tab's receipt, so a revoked vendor is never advertised
again. A tab reloads the TC string when another tab stores a new receipt, which
covers a save in the same millisecond or one that changed only vendors, and
stops publishing the held one until the reload decides. Two receipts from the
same millisecond settle on the more restrictive one, so a revoked vendor is
never advertised again; when each grants something the other denies, the
stored receipt is removed and neither is published until the next save. When
another tab removes the receipt or clears localStorage, the held TC string is
withdrawn, and a receipt still being decoded is not installed. localStorage
has no conditional removal, so the removal after a tie can still delete a
receipt another tab stored a moment earlier; every tab then withholds its TC
string until the next save.

A page seeded from a server's cookie read applies newer denials and privacy
directives that reached only localStorage, and a local denial from the same
millisecond as a seeded grant, and a clear after the clock went
back more than an hour writes an epoch other tabs can still read. That capped
epoch cannot void decisions dated after it that a runtime which missed the
clear writes back; times alone cannot order a clear against a clock that went
back more than an hour. When the cookie and its localStorage copy hold
conflicting decisions from the same millisecond, the denial wins. The
subject comes from the cookie, which a server-side restoration or a sibling
subdomain can rewrite on its own, unless this browser's last write reached
only localStorage and the cookie has not changed since; such a write leaves a
`<storageKey>-cookie-miss` marker in localStorage. A localStorage write that
fails while the cookie write lands removes the older local copy.

New API:

- `runtime.reconcileStorage()` and `persistence.reconcile()` read stored
  records on demand and return whether anything changed. React's
  `usePersistence()` handle has `reconcile()` too.
- `persistence: { sync: false }` keeps storage but turns off the automatic
  reads. `dispose()` removes the listeners.

See [keep open tabs in step](https://c15t.com/docs/guides/consent-state#keep-open-tabs-in-step).

### Close consent surfaces without waiting for the backend

Save, Accept all and Reject all now close the preference dialog in the same
task as the click, in React, Next.js, TanStack Start, Vue, Nuxt, Svelte,
Astro's dialog islands and the browser client. The choice, storage, scripts,
iframes and network rules update from the local record first; the backend
request runs afterwards. Before, the dialog stayed open until the request
answered. In a Next.js production build with 170 ms of network latency, a 4x
CPU slowdown and a 200 ms backend, Save now closes the dialog after 18 ms
instead of 486 ms. The browser client's
banner waited the same way and now closes on the click too. IAB banners and
dialogs close on the click and come back only if the choice could not be
recorded locally, for example when the vendor list failed to load.

A failed request no longer keeps the dialog open or reopens it. The choice
stays, the failure reaches `onError` and the kernel's `command:error` event,
and the kernel replays the queued save after the next initialization or when
the browser comes back online.

Callback timing is unchanged: `onChoiceRecorded` and `onPermissionsChanged`
still run in the click task, and the promises returned by `performAction()`,
`saveConsents()` and the browser client's `save()` still settle when the
request does. Svelte's `ConsentButton` no longer leaves an unhandled rejection
when a save fails.

### Share script lifecycle with external consent providers

Add an external consent source to the framework-independent runtime, React, Vue/Nuxt, Svelte/SvelteKit, browser, and Astro entrypoints. Next.js and TanStack Start inherit the controls through React options. Provider decisions update effective gates without creating c15t receipts or mounting a second persistence layer. Route preference controls to the external provider through a shared kernel event, report errors through lifecycle callbacks, and reload the page when the source withdraws a granted category, using the existing `reloadOnConsentRevoked` option and `onBeforeConsentRevocationReload` callback. Keep React script modules lazy through a lightweight controls entrypoint.

Add consent-aware custom event and SPA pageview dispatch to the script SDK, preserve Google tag configuration, support custom GTM data layers and Segment load options, and declare the script SDK's core runtime dependency for isolated package installations.

Keep disabled runtimes permissive when an external source is configured. Complete browser readiness after connecting the source, keep Astro preference triggers available, and reject IAB saves owned by an external CMP. External permissions disable c15t IAB authority. Deliver events for built-in Umami, Rybbit and Matomo integrations, and preserve custom GTM queue names during initialization and dispatch.

Report external CMP subscription failures without aborting provider startup. Keep optional permissions denied and ignore notifications from the failed connection.

### Render theme CSS on the server

**Breaking.** The browser no longer generates theme CSS. `ConsentProvider` (and `ConsentRoot`) used to turn `options.theme` tokens into a `<style id="c15t-theme">` element on every page, so every visitor downloaded the theme generator and the default theme, about 1.7 KB gzip. The package stylesheet already carries the default tokens, so the provider now renders no theme style at all.

Render custom tokens with the new `ConsentTheme` component, exported from `@c15t/react`, `@c15t/nextjs`, `@c15t/tanstack-start` and the `c15t/react`, `c15t/next` and `c15t/tanstack-start` entries. It is not a client component: render it from a Server Component and the generator stays on the server. `ConsentTheme` takes `theme`, `colorScheme` (`'light'`, `'dark'` or `'system'`, applied before hydration) and `nonce`. `generateThemeCSS()` from `@c15t/ui/theme` now escapes `<`, so its output is safe inside a `<style>` element wherever you render it.

`@c15t/svelte`'s provider no longer injects the token CSS after hydration, which also removes the one-frame flash of default colors in SvelteKit. `@c15t/astro` now renders the integration's `theme` tokens on the server, next to the config script, instead of leaving them to the dialog islands.

### Migration

- **Next.js App Router.** Move the theme to a module without `'use client'`. Render `<ConsentTheme theme={theme} />` in the root layout (a Server Component) next to your consent wrapper, and pass `colorScheme` and `nonce` there if you set them on `ConsentRoot`. Keep `options.theme` on `ConsentRoot` only for `consentActions` and slot styles.
- **Next.js Pages Router.** Render `ConsentTheme` in `pages/_document.tsx`.
- **TanStack Start.** Return `generateThemeCSS(theme)` from a `createServerFn` handler in the root loader and render it in a `<style id="c15t-theme">` in the head. Rendering `ConsentTheme` in the root component also works but ships the generator.
- **React without server rendering.** Render `ConsentTheme` next to the provider (this ships the generator), or put the output of `generateThemeCSS(theme)` in your stylesheet.
- **SvelteKit.** Return `generateThemeCSS(theme)` from `+layout.server.ts` and render it inside `<svelte:head>`. Keep slot styles and `consentActions` in `options.theme`.
- **Astro.** Keep tokens in the integration's `theme`. Tokens in the client entrypoint's `theme` are no longer applied.
- **Light and dark at runtime.** Render `ConsentTheme` without `colorScheme` and toggle the `dark` class on `<html>` (for example with next-themes): its output holds both schemes. The provider's `colorScheme` option still keeps the `c15t-dark` class in sync after hydration.
- **Switching token sets at runtime.** Render `ConsentTheme` from a client component and change its props.
- Keep importing the package stylesheet. It holds the default tokens the provider used to inject.

In development, the provider warns when `theme` holds tokens but the page has no `c15t-theme` stylesheet.

### Keep the dialog and IAB styles out of the Svelte banner's first load

The overlay behind `ConsentBanner` imported the class maps of the consent
dialog, the IAB banner and the IAB dialog as well as the banner's own, so
every page with a banner shipped all four. Where a class map imports its
stylesheet, the IAB and dialog CSS came with them. The overlay now takes its
class names from the banner or dialog that renders it.

### Keep dialog CSS out of the render-blocking stylesheet

**Breaking.** `styles.css` now carries only what a first paint can show: the default tokens, every c15t CSS variable, and the rules for the banner, `ConsentDialogTrigger` and the `ConsentGate` placeholder. It shrinks from 125 KB to 66 KB (16.2 KB to 8.8 KB gzipped). The dialog and preference-widget rules moved to `@c15t/ui/styles/dialog.css`, which the dialog's module imports, so your bundler ships them with the dialog's lazy chunk and applies them before the dialog renders. In a Next.js production build the page's stylesheet drops from 18.2 KB to 10.6 KB gzipped.

- `@c15t/ui/styles.css` and `styles.tw3.css` no longer contain the dialog, preference widget, accordion, switch, tabs, collapsible, preference item or vendor list rules. React, Next.js and TanStack Start load them for you. If you render `@c15t/ui` class maps for those parts in your own components, import `@c15t/ui/styles/dialog.css`.
- `@c15t/react/primitives` and every `@c15t/react/primitives/*` entry load the dialog stylesheet, because the accordion, collapsible, preference item, switch and tabs rules moved there.
- JavaScript loads the dialog rules through the new `@c15t/ui/styles/dialog` module. Bundlers follow its import of `styles/dialog.css`; under the `node` export condition it imports nothing, so plain Node (the Pages Router, or SSR that keeps dependencies external) can load every `@c15t/react` entry. Import it instead of the `.css` file from components that can run on the server.
- The rules for the `@c15t/ui/styles/primitives` class maps moved to `@c15t/ui/styles/primitives.css`. The React components never used them. `c15t/svelte/styles.css` imports them; other hosts that render those class maps import the file themselves.
- `iab/styles.css` no longer repeats the default tokens and the shared rules. Import it after `styles.css`, as the IAB guides already say.
- Tailwind 3: the dialog stylesheet goes through your PostCSS pipeline, and Tailwind 3 rejects its `@layer components` block. Add `@c15t/ui/postcss-tailwind3` before `tailwindcss` in your PostCSS plugins. Without it the build fails with "`@layer components` is used but no matching `@tailwind components` directive is present".
- If you import `styles.css` into a named layer (`@import '…/styles.css' layer(c15t)`), the dialog rules still join the top-level `components` layer.

Svelte, Astro, Vue and the script-tag build render the same styles as before. `c15t/svelte/styles.css` still holds every rule, because Svelte loads its dialog with the page. Astro injects the banner rules; the React and Svelte dialog islands import the rest, which Astro links on every page, and with `ui: 'vue'` the integration injects them. If you set `styles: false` with `ui: 'vue'`, also import `@c15t/ui/styles/dialog.css`. `@c15t/browser` inlines the dialog rules as before.

### Stop a slow or unreachable backend from holding SvelteKit pages

`loadConsent` from `@c15t/svelte/kit` now waits at most `timeoutMs` (500 ms by
default) for the init route or the backend `/init`. Before, the documented
awaited `+layout.server.ts` held every page until the backend answered: with
`backendURL`, a backend that accepted the connection and never replied kept
the page from sending a byte until Node's own fetch timeout, and with
`initRoute`, a cold manifest cache held it for the manifest cache's 10 second
timeout.

When the budget runs out, `loadConsent` returns the stored choice and request
context without a policy, as it already did when the call failed. The page
renders without consent UI in the server HTML, optional categories stay
denied, and the browser resolves the policy and shows the banner after
hydration. A hosted `/init` request is aborted. An init route request keeps
running, through the platform's `waitUntil` where the adapter provides one,
and fills the manifest cache for the next render. It sends no session report,
since the browser's own init reports that page view. A `timeoutMs` that is not
a finite, non-negative number uses the 500 ms default.

### Migration

- Pages whose backend takes longer than 500 ms now render the banner after
  hydration on that request instead of in the server HTML. Raise the budget
  with `loadConsent(event, { backendURL, timeoutMs: 1500 })`, or pass
  `timeoutMs: false` to wait as before.

### Load the Svelte consent dialog after the first paint

`ConsentDialog` from `@c15t/svelte` no longer ships in the page's first load.
The dialog, the preference widget inside it and their primitives load in
their own chunk, before the first open:

- in browser idle time after the page's load event, while a button that opens
  the dialog is mounted (the banner's Customize button, `ConsentDialogLink`,
  `ConsentDialogTrigger` or the `ConsentGate` placeholder);
- when one of those buttons is hovered or focused;
- at the latest when the dialog opens.

Idle loading is skipped with Save-Data, on 2G connections and offline. Set
`preloadDialog: 'intent'` in the provider options to load the dialog only on
hover, focus or open. If the load fails as the dialog opens, the banner or
trigger that opened it comes back, and the next hover, focus or open retries
the load.

`ConsentDialog`'s own `showTrigger` trigger now appears once the dialog chunk
has loaded, right after hydration, instead of in the server HTML. Render
`ConsentDialogTrigger` next to the dialog to keep it in the server HTML.

## @c15t/svelte@3.0.0-alpha.2 (alpha)

### Session reports from manifest mode

A host that resolves init from a cached manifest never calls `/init`, so the backend could not count the visitors it served. Every server-side resolution now sends `POST /sessions` to the backend after the fact, server-to-server and detached from the response: the Next.js, TanStack Start, SvelteKit, Nuxt and Astro init routes, and the Next.js, TanStack Start and Astro render-time prefetches. The report carries the manifest revision, the matched policy, the jurisdiction, country, region, language and GPC signal. The visitor's user agent travels as `User-Agent` and the visitor's single client address on a dedicated `X-C15T-Client-IP` header, which the backend masks and records under its `ipAddress` settings; the forwarding chain itself is not sent, and neither are cookies. The browser makes no request.

`@c15t/backend` adds the `POST /sessions` route and a `sessions.onReport` option. Reports are written to the request's wide event and handed to the sink; nothing is stored. The backend's own `/init` emits the same event, so one sink sees hosted and manifest traffic alike.

Reports are handed to the same `onBackgroundRevalidate` hook as a background manifest refresh, so a host that already passes `after` or a platform `waitUntil` needs no change. `resolveConsent` in `@c15t/nextjs/server` gains `waitUntil` for the App Router. Set `reportSessions: false` on any adapter to send none. `createManifestTransport` in `@c15t/core` gains a `report` option; `@c15t/schema` adds `consentSessionReportSchema` and `buildConsentSessionReport`.

### Rename `Frame` to `ConsentGate`

`Frame` is now `ConsentGate` in React, Next.js, TanStack Start and Svelte, and Vue's `ConsentFrame` is now `ConsentGate`. The compound parts follow: `ConsentGate.Root`, `ConsentGate.Title` and `ConsentGate.Button`, with `ConsentGateProps` and `ConsentGateCompoundComponent` types. New subpaths are `c15t/react/consent-gate`, `c15t/react/components/consent-gate` and `@c15t/vue/runtime/components/consent-gate.vue`, and Nuxt auto-registers `<ConsentGate>`.

The old names, subpaths and Nuxt component remain as deprecated aliases for the same component. Props, behavior, `frame.*` translation keys, `--frame-*` CSS custom properties and `data-testid="frame-placeholder"` are unchanged.

### Granular consent

Grant a category and still turn one vendor off, outside IAB TCF. Declare vendors with the `vendors` option or the backend manifest, then name them with `vendor` on scripts and network rules and `data-vendor` on iframes. A target loads when its category passes and its vendor is not off; `alwaysLoad` scripts see the result in their callbacks.

The preference centers in React, Next.js, TanStack Start, Vue, Nuxt and Svelte list each category's vendors with a switch per vendor. Switches edit the draft and record on Save, disable while the category is off, and clear on Accept all and Reject all. React adds `useVendorDraft`, `useVendorAllowed`, `useDeclaredVendors` and `useVendorChoice`; `useConsentDraft` gains `vendors` and `setVendor`; the Svelte manager state gains `selectedVendors` and `setSelectedVendor`.

Denials persist in a `<storageKey>-vendors` cookie and localStorage entry and reach the backend as `vendorChoice`. Migration `4-vendor-choice` adds the column, so run the migrator before deploying. A denial has no expiry and does not delete cookies the vendor already set.

Also fixed: the Vue preference center rendered its switches and category rows unstyled in Nuxt, and the Vue and Svelte category description colour differed from React's.

### Restore category discovery and consent completion

Restore category discovery from scripts, frames, and network rules. Merge discovered categories with `consentCategories` within the policy scope, and use the same set for the dialog and consent completion. Keep the banner dismissed after accepting the displayed categories and reloading. Enable tagged iframe discovery and blocking by default in React, matching the shared runtime.

# @c15t/svelte

## 3.0.0-alpha.1

### Minor Changes

- dd44a61: Add opt-in `clearOnRevocation` configuration to remove declared cookies, localStorage keys, and sessionStorage keys when their consent category is denied or revoked. Support exact names, prefix patterns, and cookie scopes while protecting c15t consent records.

### Patch Changes

- Updated dependencies [dd44a61]
- Updated dependencies [46f45c4]
  - @c15t/core@3.0.0-alpha.1
  - @c15t/ui@3.0.0-alpha.1
  - @c15t/dev-tools@3.0.0-alpha.1
  - @c15t/iab@3.0.0-alpha.1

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
  - @c15t/core@3.0.0-alpha.0
  - @c15t/dev-tools@3.0.0-alpha.0
  - @c15t/iab@3.0.0-alpha.0
  - @c15t/schema@3.0.0-alpha.0
  - @c15t/translations@3.0.0-alpha.0
  - @c15t/ui@3.0.0-alpha.0
