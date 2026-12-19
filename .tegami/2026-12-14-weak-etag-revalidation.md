---
packages:
  "@c15t/backend":
    replay:
      - exit-prerelease(npm:@c15t/backend)
  "@c15t/core":
    replay:
      - exit-prerelease(npm:@c15t/core)
  "@c15t/schema":
    replay:
      - exit-prerelease(npm:@c15t/schema)
---

### Revalidate scripts and manifests behind a CDN

The backend script routes and public manifest routes now return `304` when a CDN
adds `W/` to a matching `ETag`. They also accept a matching tag in an
`If-None-Match` list or the wildcard `*`.
