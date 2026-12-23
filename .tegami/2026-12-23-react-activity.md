---
packages:
  'c15t': patch
  '@c15t/react': patch
  '@c15t/nextjs': patch
---

### Restore consent after React shows a hidden layout

`ConsentProvider` and Next.js `ConsentRoot` save choices again after React
`<Activity>` hides and shows them. Returning to a cached layout picks up
choices saved on another route. If Next.js replaces a pending consent
promise, the banner and privacy settings use the new one.
