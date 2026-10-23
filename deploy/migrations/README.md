# Incremental production migrations

Files here (`NNNN_name.sql`) are applied once each, in name order, by `deploy/db/migrate.sh` after the initial schema.

Rules:
- Additive and backward compatible only (new tables/columns with defaults, `CREATE OR REPLACE FUNCTION`, new policies).
- No `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or unconditional `DELETE`.
- When a new Lovable migration lands in `drizzle/migrations`, copy its SQL here as the next numbered file and run `deploy/build-schema.sh` so fresh installs include it. A fresh install marks every file here as already applied; an existing database applies only the new file.
