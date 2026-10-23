<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Every business table carries `company_id`; RLS uses `is_company_member` / `has_company_role` security-definer helpers. Why: tenant isolation is enforced in the database, not the UI.
- Balances (`accounts.balance`, `business_partners.balance`, `products.quantity`) and ledger rows (`account_transactions`, `stock_movements`) are written only by security-definer RPCs (`account_post`, `account_transfer`, `account_cancel_transaction`, `stock_adjust`); clients have column-level grants that exclude them. Why: prevents tampering and keeps balance math atomic with row locks.
- Every money/stock RPC takes a client-generated `operation_key` (one per form open); repeats return the existing row. Why: prevents duplicate postings on double submit.
- Pages are client-auth guarded via `AppShell` (auth + company onboarding); data loads with React Query against the browser client. Why: all data is per-user under RLS, nothing is public.
- Documents are created and approved in one call via `document_create` (server recomputes totals, moves stock, updates partner balance) and reversed via `document_cancel`; approved documents are immutable to clients. Why: invoice, stock and cari effects must commit atomically.
- FX rates live in a global `exchange_rates` table written only by the server (`src/lib/fx.server.ts`, via the cron route `/api/public/jobs/fx-rates` or the authenticated `refreshRatesNow` server fn); a BEFORE INSERT trigger on `document_items` freezes the product's FX rate onto each line. Why: invoices must not change when rates move.
- Invoice settlement and POS use database RPCs; payment cancellation restores invoice and partner balances through a trigger. Why: cash, stock and receivables must stay atomic and retry-safe.
- Instruments affect cash and invoice balances only on settlement, through document_pay. Why: receiving a cheque is not receiving cash.
- Profit uses frozen line cost based on the latest prior purchase or the product-card cost converted on document date; historical missing costs remain flagged. Why: later price edits must not rewrite profit history; this is an estimated management report, not statutory accounting.
- Expanded operations use tenant-scoped request records with exact payload binding; counts reject stale expected stock and document conversion is full-quantity, single-use. Why: retries and concurrent work must not silently post different or duplicate effects.
- Delivery notes reference already-posted invoices and never post additional stock. Why: shipping an invoiced sale must not deduct inventory twice.
- Company backups are owner-only trusted database snapshots restored atomically into a new company with remapped identifiers; uploaded JSON is never executed or restored. Why: existing ledgers cannot be overwritten or caller-supplied balances trusted. Product image bytes and memberships are intentionally excluded.
- Document numbers are assigned by a BEFORE INSERT trigger from per-tenant prefixes in company_settings and a yearly counter table, skipped during trusted restore. Why: every creation path (invoice, POS, conversion, delivery note) gets gap-safe numbering in one place.
- Partner-to-partner offsets (cari virman) go through the partner_transfer RPC only, never through cash accounts. Why: balance moves must be atomic, idempotent and audited.
- Tenant licenses (plan, product/user quotas, modules, expiry, payments) are enforced by insert triggers and edited only by platform_admin via RPCs from the separate /admin console; module flags only hide menu items. Platform admin guest access is a flagged owner membership (is_platform_guest) and audit rows record by_platform_admin. Why: quotas must not be bypassable from the browser and admin actions inside tenants must stay attributable.
- Memberships change only via owner-protected RPCs; page/action permissions are per-member arrays (role defaults, owner/guest full) checked by has_company_permission in RPCs, RLS and triggers, mirrored in src/lib/permissions.ts. Why: access is dynamic but never browser-granted.
- Subdirectories have their own AGENTS.md; read it before changing files there.
- Nox Cloud is the platform brand (BrandLogo, titles "| Nox Cloud"); NoxStock/NoxSales/NoxFinance are apps. Browser storage keys stay `noxstock.*` and the backup format is unchanged. Why: rebranding must not reset saved company/theme or break existing backups.
- UI: each page belongs to one Nox Cloud app (src/lib/apps.ts) inside AppShell, which renders the app switcher, menu and PageHeader/EmptyState; tenant reads are paginated via operations.ts and reused reads are queryOptions in src/lib/queries.ts (migrate pages incrementally); theme is token-based. Why: explicit module ownership, consistent screens, no Data API truncation.
- Customer 360 is one shared side panel (Partner360Provider in AppShell, reads in src/lib/customer360.ts) over business_partners; balances are shown from ledger columns, never recomputed, and history loads in pages with batched document-id lookups. Why: every app shows the same partner consistently without heavy or N+1 reads.

- Multi-warehouse keeps products.quantity as the total; non-main warehouses hold allocations in warehouse_stock moved only via warehouse_transfer, and main = total − allocations. Why: existing sales/purchase/count posting stays unchanged and atomic.
- Returns are created only through document_return_create, linked by source_document_id, copying original price/discount/VAT and capped at sold minus non-cancelled returns. Why: partial returns must not exceed the invoice or reprice it.
- Query cache keeps staleTime 0 (instant cached render + background refetch) with intent preloading; long lists paginate client-side via ListPagination/usePagination (10/25/50/100). Why: fast navigation without ever hiding fresh balances or stock.
- Docker image builds TanStack Start with NITRO_PRESET=node-server (Lovable sandbox ignores this and keeps cloudflare). Why: self-hosting runs a plain Node server without changing Lovable publishing.
- Self-hosted production (docker-compose.prod.yml, deploy/) runs its own Postgres/GoTrue/PostgREST/Storage with named volumes; schema is init_schema.sql generated from drizzle/migrations (dev-only data migrations excluded) applied once by a marker-guarded runner, then additive deploy/migrations files. The Lovable auth broker stays the default; only VITE_AUTH_PROVIDER=supabase builds use standard Supabase OAuth. Why: dev environment untouched, production data never reset by deploys.
