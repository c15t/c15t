---
packages:
  '@c15t/cli': patch
---

### Report incompatible database drivers before migration

`c15t self-host migrate` now shows the installed driver version and the version
`@c15t/backend` requires. When creating a backend config, the CLI requests that
version of the selected driver.
