---
packages:
  'c15t': patch
  '@c15t/nextjs': patch
  '@c15t/tanstack-start': patch
---

### Fix the React script warning on client-rendered pages

`ConsentRoot` no longer triggers React's script warning when a page renders
entirely in the browser, including Next.js `notFound()` pages. On server-rendered
pages, eligible scripts still start before hydration.
