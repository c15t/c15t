---
packages:
  '@c15t/astro': patch
---

### Respect Astro's base path on consent routes

In `manifest()` mode, the browser and middleware now use the site's `base`
for the injected consent API. For example, a site under `/shop` requests
`/shop/api/c15t/init` and `/shop/api/c15t/manifest` by default.
