---
packages:
  "@c15t/backend":
    replay:
      - exit-prerelease(npm:@c15t/backend)
---

### Build self-hosted Next.js routes with one database driver

Turbopack can now bundle `@c15t/backend` when you install only the driver
for your database. You can remove `@c15t/backend` from `serverExternalPackages`
if you added it to work around missing driver errors.
