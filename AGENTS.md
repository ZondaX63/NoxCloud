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
- `supabase/tests/money_rules_check.py` exercises the money/stock/tenant rules against the live backend with a minted session.
