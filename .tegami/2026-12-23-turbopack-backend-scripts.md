---
packages:
  '@c15t/backend': patch
---

### Serve self-hosted scripts with Turbopack

Next.js Server Components can now import `@c15t/backend` without a CSS
build error. The script routes read the installed `@c15t/browser` files
without requiring `serverExternalPackages` or embedding them in server
JavaScript. Standalone deployments must include those files.
