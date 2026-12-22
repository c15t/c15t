---
packages:
  c15t:
    replay:
      - exit-prerelease(npm:c15t)
  "@c15t/nextjs":
    replay:
      - exit-prerelease(npm:@c15t/nextjs)
  "@c15t/tanstack-start":
    replay:
      - exit-prerelease(npm:@c15t/tanstack-start)
---

### Fix the React script warning on client-rendered pages

`ConsentRoot` no longer triggers React's script warning when a page renders
entirely in the browser, including Next.js `notFound()` pages. On server-rendered
pages, eligible scripts still start before hydration.
