---
packages:
  '@c15t/astro': patch
---

### Respect Astro's base path on consent routes

In `manifest()` mode, the browser and middleware now use the site's `base`
for the injected consent API. Astro resolves consent on the server by default.
On a site under `/shop`, the browser uses `/shop/api/c15t/init` to reinitialize
consent and `/shop/api/c15t/manifest` when you opt into browser resolution.
