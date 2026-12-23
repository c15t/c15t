---
packages:
  'c15t': patch
  '@c15t/core': patch
  '@c15t/react': patch
  '@c15t/nextjs': patch
---

### Restore consent after React shows a hidden layout

`ConsentProvider` and Next.js `ConsentRoot` save choices again after React
`<Activity>` hides and shows them. With browser-only state, a cached layout
picks up choices saved on another route. If Next.js replaces a pending
consent promise with a resolved state or another promise, the banner and
privacy settings use the replacement. A cached consent stream no longer
restarts scripts after the visitor clears consent or rejects a category in
another layout. A late response from a disposed provider leaves the current
tab journey intact.
