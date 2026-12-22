---
packages:
  c15t: patch
  '@c15t/astro': patch
  '@c15t/backend': patch
  '@c15t/browser': patch
  '@c15t/cli': patch
  '@c15t/core': patch
  '@c15t/integrations': patch
  '@c15t/nextjs': patch
  '@c15t/react': patch
  '@c15t/scripts': patch
  '@c15t/svelte': patch
  '@c15t/tanstack-start': patch
  '@c15t/vue': patch
---

### Choose a consent SDK by who runs the backend

The setup guides now point new managed apps to the Inth SDK and show how to
self-host the c15t community edition. Existing c15t apps can keep their SDK
and backend URL, including Inth hosting. The c15t CLI setup prompt now
leaves v2 installs in place unless you ask for an upgrade.
