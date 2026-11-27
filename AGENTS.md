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
- `document_create` atomically posts totals/stock/cari; `document_cancel` reverses them; posted documents are immutable. Four sequential line discounts persist through creation/conversion/returns/printing; round net once before VAT. Why: history and client/server math agree.
- FX rates live in a global `exchange_rates` table written only by the server (`src/lib/fx.server.ts`, via the cron route `/api/public/jobs/fx-rates` or the authenticated `refreshRatesNow` server fn); a BEFORE INSERT trigger on `document_items` freezes the product's FX rate onto each line. Why: invoices must not change when rates move.
- Invoice settlement and POS use database RPCs; payment cancellation restores invoice and partner balances through a trigger. Why: cash, stock and receivables must stay atomic and retry-safe.
- Instruments affect cash and invoice balances only on settlement, through document_pay. Why: receiving a cheque is not receiving cash.
- Profit uses frozen line cost (latest prior purchase, else card cost at document date); missing costs stay flagged. Why: price edits must not rewrite profit history.
- Operations use tenant-scoped request records bound to exact payloads; counts reject stale stock; conversions are full-quantity, single-use. Why: retries must not post different or duplicate effects.
- Delivery notes reference posted invoices and never move stock. Why: no double deduction.
- Company backups are owner-only DB snapshots restored atomically into a new company (remapped ids, no images/memberships); uploaded JSON is never executed. Why: ledgers and balances cannot be forged.
- Document numbers are assigned by a BEFORE INSERT trigger from per-tenant prefixes in company_settings and a yearly counter table, skipped during trusted restore. Why: every creation path (invoice, POS, conversion, delivery note) gets gap-safe numbering in one place.
- Partner-to-partner offsets (cari virman) go through the partner_transfer RPC only, never through cash accounts. Why: balance moves must be atomic, idempotent and audited.
- Tenant licenses (plan, product/user quotas, licensed apps, modules, expiry, payments; app/module/template catalog in src/lib/apps.ts, new companies default to all apps) are enforced by insert triggers and edited only by platform_admin via RPCs from the separate /admin console; app and module flags hide menus and block unlicensed app pages in AppShell. Platform admin guest access is a flagged owner membership (is_platform_guest) and audit rows record by_platform_admin. Why: quotas must not be bypassable from the browser and admin actions inside tenants must stay attributable.
- Memberships change only via owner-protected RPCs; page/action permissions are per-member arrays (role defaults, owner/guest full) checked by has_company_permission in RPCs, RLS and triggers, mirrored in src/lib/permissions.ts. Why: access is dynamic but never browser-granted.
- Subdirectories have their own AGENTS.md; read it before changing files there.
- Nox Cloud is the brand (titles "| Nox Cloud"); NoxStock/NoxSales/NoxFinance are apps; storage keys stay `noxstock.*`, backup format unchanged. Why: rebrand must not reset saved state or break backups.
- UI: each page belongs to one Nox Cloud app (src/lib/apps.ts) inside AppShell, which renders the app switcher, menu and PageHeader/EmptyState; tenant reads are paginated via operations.ts and reused reads are queryOptions in src/lib/queries.ts (migrate pages incrementally); theme is token-based. Why: explicit module ownership, consistent screens, no Data API truncation.
- Customer 360 is one shared side panel (Partner360Provider in AppShell, reads in src/lib/customer360.ts) over business_partners; balances are shown from ledger columns, never recomputed, and history loads in pages with batched document-id lookups. Why: every app shows the same partner consistently without heavy or N+1 reads.

- Multi-warehouse keeps products.quantity as the total; non-main warehouses hold allocations in warehouse_stock moved only via warehouse_transfer, and main = total − allocations. Why: existing sales/purchase/count posting stays unchanged and atomic.
- Returns are created only through document_return_create, linked by source_document_id, copying original price/discount/VAT and capped at sold minus non-cancelled returns. Why: partial returns must not exceed the invoice or reprice it.
- Query cache keeps staleTime 0 (instant cached render + background refetch) with intent preloading; long lists paginate client-side via ListPagination/usePagination (10/25/50/100). Why: fast navigation without ever hiding fresh balances or stock.
- Growing tenant lists (partners, documents, stock movements) page and sort on the server via range()+count and useServerPage/SortHead, backed by (company_id, sort column) indexes; small or FX-priced lists (products catalog) sort client-side with sortRows. New list screens must not drain whole tables or use fixed limits. Why: hundreds of tenants with thousands of rows each.
- Self-hosting (Dockerfile, docker-compose.prod.yml, deploy/) builds with NITRO_PRESET=node-server; see deploy/AGENTS.md. Why: plain Node server without changing Lovable publishing.
- NoxPeople pay data lives in employee_private; payments only via employee_pay. Why: staff never touch ledgers.
- Cards delete only via partner_delete/product_delete RPCs (used → archive); ledger "edit" = audited cancel + re-entry. Why: audit trail and balances.
- Printable outputs use src/components/print/PrintParts (usePrintCompany letterhead with VKN/VD/address, PrintModal for modal receipts/reports, ReceiptBody) and src/lib/print.ts (per-rate VAT breakdown, non-zero discounts, per-type signatures, afterprint-safe thermal print). Why: every A4 output follows Turkish commercial document conventions consistently.
