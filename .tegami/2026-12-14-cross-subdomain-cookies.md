---
packages:
  "@c15t/core":
    replay:
      - exit-prerelease(npm:@c15t/core)
  "@c15t/browser":
    replay:
      - exit-prerelease(npm:@c15t/browser)
---

### Fix consent cookies on sites under public suffixes

With `crossSubdomain: true`, c15t now saves and clears consent on the broadest
domain the browser accepts. For example, `app.example.co.uk` shares consent
with `shop.example.co.uk`, and `my-app.vercel.app` keeps consent within that
project.
