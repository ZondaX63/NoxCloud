CREATE OR REPLACE VIEW public.account_running_balances WITH (security_invoker = true) AS
SELECT t.id, t.company_id, t.account_id,
  sum(CASE WHEN t.type IN ('opening','income','transfer_in','collection') THEN t.amount ELSE -t.amount END)
    OVER (PARTITION BY t.account_id ORDER BY t.transaction_date, t.created_at, t.id) AS running_balance
FROM public.account_transactions t
WHERE t.status = 'active' AND t.type <> 'reversal';
GRANT SELECT ON public.account_running_balances TO authenticated;
GRANT SELECT ON public.account_running_balances TO service_role;