---
packages:
  "@c15t/cli":
    replay:
      - exit-prerelease(npm:@c15t/cli)
---

### Share Effect with PostgreSQL and MySQL drivers

When `c15t self-host migrate` creates a PostgreSQL or MySQL config, it pins
`effect` to the backend's version alongside the driver. This prevents npm
from installing separate copies that stop migrations from reading the database
URL. The CLI leaves existing Effect dependencies and configs unchanged.
