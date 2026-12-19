---
packages:
  "@c15t/cli":
    replay:
      - exit-prerelease(npm:@c15t/cli)
---

### Report incompatible database drivers before migration

`c15t self-host migrate` now shows the installed driver version and the version
`@c15t/backend` requires. It also detects when PostgreSQL or MySQL drivers
load a separate copy of `effect`. New backend setups save the exact driver
version in `package.json`.
