-- Runs inside a rolled-back transaction: verifies tenant isolation, overdraft guard,
-- duplicate-submit protection and transfer/cancel balance math.
BEGIN;
SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
SELECT public.create_company('A Firma') AS ca \gset
INSERT INTO public.accounts(company_id,name,type) VALUES (:'ca','Kasa','cash') RETURNING id AS kasa \gset
INSERT INTO public.accounts(company_id,name,type) VALUES (:'ca','Banka','bank') RETURNING id AS banka \gset
SELECT public.account_post(:'kasa','opening',1000,'acilis','key-open-0001');
-- duplicate submit returns same row, no double balance
SELECT public.account_post(:'kasa','income',200,'x','key-dup-00001');
SELECT public.account_post(:'kasa','income',200,'x','key-dup-00001');
SELECT 'kasa after dup (expect 1200)' AS t, balance FROM public.accounts WHERE id=:'kasa';
SELECT public.account_transfer(:'kasa',:'banka',500,'v','key-trf-00001') AS trf \gset
SELECT 'kasa/banka after transfer (expect 700/500)' AS t, (SELECT balance FROM public.accounts WHERE id=:'kasa'), (SELECT balance FROM public.accounts WHERE id=:'banka');
DO $$ BEGIN PERFORM public.account_post((SELECT id FROM public.accounts WHERE name='Kasa' LIMIT 1),'expense',99999,'x','key-over-0001'); RAISE NOTICE 'FAIL: overdraft allowed'; EXCEPTION WHEN others THEN RAISE NOTICE 'OK overdraft blocked: %', SQLERRM; END $$;
SELECT public.account_cancel_transaction(:'trf','test');
SELECT 'after cancel (expect 1200/0)' AS t, (SELECT balance FROM public.accounts WHERE id=:'kasa'), (SELECT balance FROM public.accounts WHERE id=:'banka');
DO $$ BEGIN UPDATE public.accounts SET balance = 1; RAISE NOTICE 'FAIL: direct balance edit allowed'; EXCEPTION WHEN others THEN RAISE NOTICE 'OK direct balance edit blocked'; END $$;
-- other tenant sees nothing
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
SELECT 'user B visible accounts (expect 0)' AS t, count(*) FROM public.accounts;
DO $$ BEGIN PERFORM public.account_post((SELECT id FROM public.accounts LIMIT 1),'income',1,'x','key-b-000001'); RAISE NOTICE 'checked'; EXCEPTION WHEN others THEN RAISE NOTICE 'OK: %', SQLERRM; END $$;
ROLLBACK;
