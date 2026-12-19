---
packages:
  "@c15t/vue":
    replay:
      - exit-prerelease(npm:@c15t/vue)
---

### Type the `c15t` route rule on Nuxt 5

On the Nuxt 5 alpha, `nuxt typecheck` rejected the route rule
`c15t: { initPrefetch: false }` with `'c15t' does not exist in type`. The Nuxt
module declared the rule on a Nitro v2 type that Nuxt 5 does not install. It
now also declares it on the route rule type that Nuxt 4.6 and Nuxt 5 read, so
the rule type-checks on both.
