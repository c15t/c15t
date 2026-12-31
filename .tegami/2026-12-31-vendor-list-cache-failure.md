---
packages:
  '@c15t/backend': patch
---

### Answer `/init` when the vendor list cache is down

A `gvl.cache` adapter that throws, such as Redis or Cloudflare KV during an
outage, no longer fails `/init` for IAB visitors. The backend fetches the vendor
list instead, and still serves it when the cache cannot store it.
