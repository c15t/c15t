---
packages:
  '@c15t/backend': patch
  '@c15t/core': patch
  '@c15t/schema': patch
---

### Revalidate scripts and manifests behind a CDN

The backend script routes and public manifest routes now return `304` when a CDN
adds `W/` to a matching `ETag`. They also accept a matching tag in an
`If-None-Match` list or the wildcard `*`.
