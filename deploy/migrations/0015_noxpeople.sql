CREATE OR REPLACE FUNCTION public.permission_catalog() RETURNS text[] LANGUAGE sql IMMUTABLE AS $f$
  SELECT ARRAY['pos.sell','documents.view','documents.create','documents.cancel','payments.view','payments.manage','cash.view','cash.manage','cash.cancel','instruments.view','instruments.manage','reports.view','staff.view','staff.manage','staff.salary.view','staff.salary.pay','counts.view','counts.post','products.view','products.edit','partners.view','partners.edit','partners.opening','partners.transfer','members.view','settings.manage']
$f$;

ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS hire_date date;
DROP POLICY IF EXISTS staff_read ON public.employees;
CREATE POLICY staff_read ON public.employees FOR SELECT TO authenticated USING (
  public.has_company_permission(company_id,'staff.view') OR public.has_company_permission(company_id,'staff.manage') OR user_id = auth.uid());

-- Maaş/IBAN/TC gizli: ayrı tablo, maaş yetkisi veya kendi kaydı.
CREATE TABLE public.employee_private (
  employee_id uuid PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES public.companies(id),
  salary numeric NOT NULL DEFAULT 0 CHECK (salary >= 0),
  iban text, national_id text,
  updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.employee_private TO authenticated;
GRANT ALL ON public.employee_private TO service_role;
ALTER TABLE public.employee_private ENABLE ROW LEVEL SECURITY;
CREATE POLICY ep_read ON public.employee_private FOR SELECT TO authenticated USING (
  public.has_company_permission(company_id,'staff.salary.view')
  OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.user_id = auth.uid()));
CREATE POLICY ep_insert ON public.employee_private FOR INSERT TO authenticated WITH CHECK (
  public.has_company_permission(company_id,'staff.manage') AND public.has_company_permission(company_id,'staff.salary.view')
  AND EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.company_id = employee_private.company_id));
CREATE POLICY ep_update ON public.employee_private FOR UPDATE TO authenticated
  USING (public.has_company_permission(company_id,'staff.manage') AND public.has_company_permission(company_id,'staff.salary.view'))
  WITH CHECK (public.has_company_permission(company_id,'staff.manage') AND public.has_company_permission(company_id,'staff.salary.view')
  AND EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.company_id = employee_private.company_id));

-- Personel ödemeleri: yalnızca employee_pay RPC yazar.
CREATE TABLE public.employee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id),
  employee_id uuid NOT NULL REFERENCES public.employees(id),
  transaction_id uuid NOT NULL REFERENCES public.account_transactions(id),
  kind text NOT NULL CHECK (kind IN ('salary','advance','bonus')),
  amount numeric NOT NULL CHECK (amount > 0),
  payment_date timestamptz NOT NULL DEFAULT now(),
  description text,
  status text NOT NULL DEFAULT 'active',
  operation_key text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, operation_key));
CREATE INDEX employee_payments_emp_idx ON public.employee_payments(company_id, employee_id, payment_date DESC);
GRANT SELECT ON public.employee_payments TO authenticated;
GRANT ALL ON public.employee_payments TO service_role;
ALTER TABLE public.employee_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY epay_read ON public.employee_payments FOR SELECT TO authenticated USING (
  public.has_company_permission(company_id,'staff.salary.view')
  OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id = employee_id AND e.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.employee_pay(_employee_id uuid, _account_id uuid, _kind text, _amount numeric, _date timestamptz, _description text, _operation_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE _e public.employees; _existing uuid; _tx uuid; _id uuid; _label text;
BEGIN
  SELECT * INTO _e FROM public.employees WHERE id = _employee_id;
  IF NOT FOUND OR NOT public.is_company_member(_e.company_id) THEN RAISE EXCEPTION 'Personel bulunamadı'; END IF;
  IF NOT public.has_company_permission(_e.company_id,'staff.salary.pay') THEN RAISE EXCEPTION 'Bu işlem için yetkiniz yok'; END IF;
  IF _e.user_id = auth.uid() THEN RAISE EXCEPTION 'Kendinize ödeme kaydı giremezsiniz'; END IF;
  IF _kind NOT IN ('salary','advance','bonus') THEN RAISE EXCEPTION 'Geçersiz ödeme türü'; END IF;
  SELECT id INTO _existing FROM public.employee_payments WHERE company_id = _e.company_id AND operation_key = _operation_key;
  IF _existing IS NOT NULL THEN RETURN _existing; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = _account_id AND company_id = _e.company_id) THEN RAISE EXCEPTION 'Hesap bulunamadı'; END IF;
  _label := CASE _kind WHEN 'salary' THEN 'Maaş' WHEN 'advance' THEN 'Avans' ELSE 'Prim' END;
  _tx := public.account_post(_account_id, 'expense', _amount, _e.name || ' - ' || _label || coalesce(' · ' || nullif(_description,''), ''), _operation_key, coalesce(_date, now()), NULL);
  INSERT INTO public.employee_payments(company_id, employee_id, transaction_id, kind, amount, payment_date, description, operation_key, created_by)
  VALUES (_e.company_id, _employee_id, _tx, _kind, _amount, coalesce(_date, now()), _description, _operation_key, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $f$;
REVOKE ALL ON FUNCTION public.employee_pay(uuid,uuid,text,numeric,timestamptz,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.employee_pay(uuid,uuid,text,numeric,timestamptz,text,text) TO authenticated;

-- Kasa hareketi iptal edilince personel ödemesi de iptal görünür.
CREATE OR REPLACE FUNCTION public.employee_payment_sync() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    UPDATE public.employee_payments SET status = 'cancelled' WHERE transaction_id = NEW.id;
  END IF;
  RETURN NEW;
END $f$;
CREATE TRIGGER employee_payment_sync AFTER UPDATE OF status ON public.account_transactions FOR EACH ROW EXECUTE FUNCTION public.employee_payment_sync();
