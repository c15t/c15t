---
packages:
  '@c15t/backend': minor
  '@c15t/cli': minor
---

### Add Cloudflare D1 support

`@c15t/backend` accepts `database: { dialect: 'd1', db }`, where `db` is a
Worker's D1 binding, and runs on Cloudflare Workers with the optional
`@effect/sql-d1` driver. D1 has no interactive transactions, so writes that
other databases commit together, such as an identity link and its audit row,
run as one D1 batch. Migrations recognize D1 when you pass a client layer
created with `toLayer`. If migration 7 needs to rebuild the decision table,
it stops when `consent` has triggers to protect existing links.
Schema adoption skips D1's reserved `_cf_*` tables.

`c15t self-host migrate` migrates a D1 database described by
`{ dialect: 'd1', binding, wranglerConfigPath }`. It opens the binding through
Wrangler, an optional peer dependency, and follows the binding's `remote` flag
to choose the local or the Cloudflare database.

Schema adoption on SQLite now excludes internal tables by exact name prefix, so
it no longer skips application tables whose names match `_cf_` as a `like`
pattern.
