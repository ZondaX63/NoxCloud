# Incremental production migrations

Files here (`NNNN_name.sql`) are applied once each, in name order, by `deploy/db/migrate.sh` after the initial schema.

Rules:
- Additive and backward compatible only (new tables/columns with defaults, `CREATE OR REPLACE FUNCTION`, new policies).
- No `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or unconditional `DELETE`.
- When a new Lovable migration lands in `drizzle/migrations`, copy its SQL here as the next numbered file (do NOT regenerate `init_schema.sql` for an existing database; regenerate it only so fresh installs include the change, and record the same file name as applied).
