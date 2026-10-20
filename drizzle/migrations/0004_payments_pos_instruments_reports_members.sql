ALTER TABLE public.document_items ADD COLUMN cost_unit_try numeric;
CREATE OR REPLACE FUNCTION public.freeze_line_cost() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.products; d public.documents; r numeric; c numeric;
BEGIN
 SELECT * INTO p FROM public.products WHERE id=NEW.product_id AND company_id=NEW.company_id;
 SELECT * INTO d FROM public.documents WHERE id=NEW.document_id AND company_id=NEW.company_id;
 IF p.id IS NULL OR d.id IS NULL THEN RAISE EXCEPTION 'Şirket/kalem uyumsuz'; END IF;
 SELECT round(i.unit_price*(1-i.discount_rate/100),4) INTO c FROM public.document_items i JOIN public.documents x ON x.id=i.document_id WHERE i.product_id=p.id AND x.company_id=d.company_id AND x.type='purchase_invoice' AND x.status IN ('approved','paid','partially_paid') AND x.doc_date<=d.doc_date ORDER BY x.doc_date DESC,i.created_at DESC LIMIT 1;
 IF c IS NULL THEN r:=public.fx_rate_on(p.currency,d.doc_date); IF r IS NULL THEN RAISE EXCEPTION 'Maliyet için döviz kuru bulunamadı'; END IF; c:=round(p.purchase_price*r,4); END IF;
 NEW.cost_unit_try:=c; RETURN NEW;
END $$;
CREATE TRIGGER freeze_line_cost BEFORE INSERT ON public.document_items FOR EACH ROW EXECUTE FUNCTION public.freeze_line_cost();
CREATE TABLE public.payment_instruments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id), document_id uuid NOT NULL REFERENCES public.documents(id), kind text NOT NULL CHECK(kind IN ('cheque','note')), direction text NOT NULL CHECK(direction IN ('receivable','payable')), reference text NOT NULL CHECK(length(trim(reference))>0), bank text, amount numeric(18,2) NOT NULL CHECK(amount>0), due_date date NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','settled','cancelled','bounced')), operation_key text NOT NULL, transaction_id uuid REFERENCES public.account_transactions(id), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,operation_key));
GRANT SELECT ON public.payment_instruments TO authenticated;
GRANT ALL ON public.payment_instruments TO service_role;
ALTER TABLE public.payment_instruments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read" ON public.payment_instruments FOR SELECT TO authenticated USING(public.is_company_member(company_id));
CREATE OR REPLACE FUNCTION public.document_pay(_document_id uuid,_account_id uuid,_amount numeric,_operation_key text,_description text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.documents; a public.accounts; t uuid; inflow boolean;
BEGIN
 SELECT company_id INTO d.company_id FROM public.documents WHERE id=_document_id;
 IF d.company_id IS NULL OR NOT public.is_company_member(d.company_id) THEN RAISE EXCEPTION 'Belge bulunamadı'; END IF;
 PERFORM 1 FROM public.companies WHERE id=d.company_id FOR UPDATE;
 SELECT * INTO d FROM public.documents WHERE id=_document_id FOR UPDATE;
 SELECT id INTO t FROM public.account_transactions WHERE company_id=d.company_id AND operation_key=_operation_key;
 IF t IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.account_transactions WHERE id=t AND document_id=d.id AND account_id=_account_id) THEN RETURN t; ELSE RAISE EXCEPTION 'İşlem anahtarı başka işleme ait'; END IF; END IF;
 IF d.status NOT IN ('approved','partially_paid') OR d.type NOT IN ('sale_invoice','purchase_invoice','sales_return','purchase_return','pos_sale') THEN RAISE EXCEPTION 'Belge ödemeye uygun değil'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR round(_amount,2)<>_amount OR _amount>d.grand_total-d.paid_amount THEN RAISE EXCEPTION 'Tutar kalan borcu aşamaz ve kuruş hassasiyetinde olmalı'; END IF;
 SELECT * INTO a FROM public.accounts WHERE id=_account_id AND company_id=d.company_id;
 IF a.id IS NULL OR a.currency<>'TRY' OR NOT a.is_active THEN RAISE EXCEPTION 'Aktif TL hesabı seçin'; END IF;
 inflow:=d.type IN ('sale_invoice','purchase_return','pos_sale');
 t:=public.account_post(a.id,CASE WHEN inflow THEN 'collection'::public.account_tx_type ELSE 'payment'::public.account_tx_type END,_amount,_description,_operation_key,now(),d.business_partner_id);
 UPDATE public.account_transactions SET document_id=d.id WHERE id=t;
 UPDATE public.documents SET paid_amount=paid_amount+_amount,status=CASE WHEN paid_amount+_amount=grand_total THEN 'paid'::public.document_status ELSE 'partially_paid'::public.document_status END WHERE id=d.id;
 UPDATE public.business_partners SET balance=balance+CASE WHEN inflow THEN -_amount ELSE _amount END WHERE id=d.business_partner_id;
 RETURN t;
END $$;
CREATE OR REPLACE FUNCTION public.payment_cancel_effect() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.documents;
BEGIN
 IF OLD.status='active' AND NEW.status='cancelled' AND OLD.document_id IS NOT NULL THEN
 SELECT * INTO d FROM public.documents WHERE id=OLD.document_id FOR UPDATE;
 UPDATE public.documents SET paid_amount=paid_amount-OLD.amount,status=CASE WHEN paid_amount-OLD.amount=0 THEN 'approved'::public.document_status ELSE 'partially_paid'::public.document_status END WHERE id=d.id;
 UPDATE public.business_partners SET balance=balance+CASE WHEN d.type IN ('sale_invoice','purchase_return','pos_sale') THEN OLD.amount ELSE -OLD.amount END WHERE id=d.business_partner_id;
 UPDATE public.payment_instruments SET status='pending',transaction_id=NULL WHERE transaction_id=OLD.id;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER payment_cancel_effect AFTER UPDATE OF status ON public.account_transactions FOR EACH ROW EXECUTE FUNCTION public.payment_cancel_effect();
CREATE OR REPLACE FUNCTION public.guard_document_cancellation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.status='cancelled' AND OLD.status<>'cancelled' AND (OLD.paid_amount<>0 OR EXISTS(SELECT 1 FROM public.payment_instruments WHERE document_id=OLD.id AND status IN ('pending','settled'))) THEN RAISE EXCEPTION 'Önce tahsilat/ödemeleri ve bekleyen çek-senetleri iptal edin'; END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_document_cancellation BEFORE UPDATE OF status ON public.documents FOR EACH ROW EXECUTE FUNCTION public.guard_document_cancellation();
CREATE OR REPLACE FUNCTION public.instrument_create(_document_id uuid,_kind text,_reference text,_bank text,_amount numeric,_due_date date,_operation_key text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.documents; i uuid;
BEGIN
 SELECT * INTO d FROM public.documents WHERE id=_document_id FOR UPDATE;
 IF d.id IS NULL OR NOT public.is_company_member(d.company_id) THEN RAISE EXCEPTION 'Belge bulunamadı'; END IF;
 SELECT id INTO i FROM public.payment_instruments WHERE company_id=d.company_id AND operation_key=_operation_key;
 IF i IS NOT NULL THEN RETURN i; END IF;
 IF _operation_key IS NULL OR length(_operation_key)<8 THEN RAISE EXCEPTION 'İşlem anahtarı gerekli'; END IF;
 IF d.status NOT IN ('approved','partially_paid') OR d.type NOT IN ('sale_invoice','purchase_invoice','sales_return','purchase_return','pos_sale') THEN RAISE EXCEPTION 'Belge uygun değil'; END IF;
 IF _amount IS NULL OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount<=0 OR round(_amount,2)<>_amount OR _amount+coalesce((SELECT sum(amount) FROM public.payment_instruments WHERE document_id=d.id AND status='pending'),0)>d.grand_total-d.paid_amount THEN RAISE EXCEPTION 'Çek/senet tutarı kalan borcu aşamaz'; END IF;
 INSERT INTO public.payment_instruments(company_id,document_id,kind,direction,reference,bank,amount,due_date,operation_key) VALUES(d.company_id,d.id,_kind,CASE WHEN d.type IN ('sale_invoice','purchase_return','pos_sale') THEN 'receivable' ELSE 'payable' END,_reference,_bank,_amount,_due_date,_operation_key) RETURNING id INTO i; RETURN i;
END $$;
CREATE OR REPLACE FUNCTION public.instrument_action(_id uuid,_action text,_account_id uuid DEFAULT NULL,_operation_key text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i public.payment_instruments; cid uuid; tx uuid;
BEGIN
 SELECT company_id INTO cid FROM public.payment_instruments WHERE id=_id;
 IF cid IS NULL OR NOT public.has_company_role(cid,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 PERFORM 1 FROM public.companies WHERE id=cid FOR UPDATE;
 SELECT * INTO i FROM public.payment_instruments WHERE id=_id FOR UPDATE;
 IF i.status='settled' AND _action='settle' THEN RETURN; END IF;
 IF i.status<>'pending' THEN RAISE EXCEPTION 'İşlem beklemede değil'; END IF;
 IF _action='settle' THEN tx:=public.document_pay(i.document_id,_account_id,i.amount,_operation_key,'Çek/senet: '||i.reference); UPDATE public.payment_instruments SET status='settled',transaction_id=tx WHERE id=i.id;
 ELSIF _action IN ('cancelled','bounced') THEN UPDATE public.payment_instruments SET status=_action WHERE id=i.id;
 ELSE RAISE EXCEPTION 'Geçersiz işlem'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.pos_checkout(_company_id uuid,_partner_id uuid,_account_id uuid,_items jsonb,_operation_key text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d uuid; total numeric;
BEGIN
 IF NOT public.is_company_member(_company_id) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 PERFORM 1 FROM public.companies WHERE id=_company_id FOR UPDATE;
 SELECT id INTO d FROM public.documents WHERE company_id=_company_id AND operation_key=_operation_key;
 IF d IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.documents WHERE id=d AND type='pos_sale') THEN RETURN d; ELSE RAISE EXCEPTION 'İşlem anahtarı kullanılmış'; END IF; END IF;
 d:=public.document_create(_company_id,'sale_invoice',_partner_id,now(),NULL,'POS satışı',_items,_operation_key,true);
 UPDATE public.documents SET type='pos_sale' WHERE id=d;
 SELECT grand_total INTO total FROM public.documents WHERE id=d;
 PERFORM public.document_pay(d,_account_id,total,_operation_key||':pay','POS tahsilatı'); RETURN d;
END $$;
-- POS reversals need the same cari sign as sale invoices.
CREATE OR REPLACE FUNCTION public.pos_cancel_partner_effect() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF OLD.type='pos_sale' AND OLD.status<>'draft' AND OLD.status<>'cancelled' AND NEW.status='cancelled' THEN UPDATE public.business_partners SET balance=balance-OLD.grand_total WHERE id=OLD.business_partner_id; END IF; RETURN NEW; END $$;
CREATE TRIGGER pos_cancel_partner_effect AFTER UPDATE OF status ON public.documents FOR EACH ROW EXECUTE FUNCTION public.pos_cancel_partner_effect();
CREATE OR REPLACE FUNCTION public.company_member_list(_company_id uuid) RETURNS TABLE(id uuid,user_id uuid,email text,role public.company_role) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.has_company_role(_company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 RETURN QUERY SELECT m.id,m.user_id,u.email::text,m.role FROM public.company_members m JOIN auth.users u ON u.id=m.user_id WHERE m.company_id=_company_id ORDER BY m.created_at;
END $$;
CREATE OR REPLACE FUNCTION public.company_member_save(_company_id uuid,_email text,_role public.company_role) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid;
BEGIN
 PERFORM 1 FROM public.companies WHERE id=_company_id FOR UPDATE;
 IF NOT public.has_company_role(_company_id,ARRAY['owner']::public.company_role[]) OR _role NOT IN ('admin','member') THEN RAISE EXCEPTION 'Yalnızca şirket sahibi yönetici/üye atayabilir'; END IF;
 SELECT id INTO uid FROM auth.users WHERE lower(email)=lower(trim(_email));
 IF uid IS NULL THEN RAISE EXCEPTION 'Bu e-posta ile kayıtlı hesap bulunamadı'; END IF;
 IF EXISTS(SELECT 1 FROM public.company_members WHERE company_id=_company_id AND user_id=uid AND role='owner') THEN RAISE EXCEPTION 'Şirket sahibinin rolü değiştirilemez'; END IF;
 INSERT INTO public.company_members(company_id,user_id,role) VALUES(_company_id,uid,_role) ON CONFLICT(company_id,user_id) DO UPDATE SET role=EXCLUDED.role;
END $$;
CREATE OR REPLACE FUNCTION public.company_member_remove(_company_id uuid,_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 PERFORM 1 FROM public.companies WHERE id=_company_id FOR UPDATE;
 IF NOT public.has_company_role(_company_id,ARRAY['owner']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 IF EXISTS(SELECT 1 FROM public.company_members WHERE company_id=_company_id AND user_id=_user_id AND role='owner') THEN RAISE EXCEPTION 'Şirket sahibi çıkarılamaz'; END IF;
 DELETE FROM public.company_members WHERE company_id=_company_id AND user_id=_user_id;
END $$;
CREATE OR REPLACE FUNCTION public.profit_report(_company_id uuid,_from date,_to date) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE sales numeric; costs numeric; missing bigint; expenses numeric;
BEGIN
 IF NOT public.has_company_role(_company_id,ARRAY['owner','admin']::public.company_role[]) THEN RAISE EXCEPTION 'Yetkiniz yok'; END IF;
 IF _from IS NULL OR _to IS NULL OR _from>_to THEN RAISE EXCEPTION 'Geçersiz tarih aralığı'; END IF;
 SELECT coalesce(sum((CASE WHEN d.type='sales_return' THEN -1 ELSE 1 END)*(i.total-round((round(i.quantity*i.unit_price,2)*(1-i.discount_rate/100))*i.vat_rate/100,2))),0),coalesce(sum((CASE WHEN d.type='sales_return' THEN -1 ELSE 1 END)*i.quantity*i.cost_unit_try),0),count(*) FILTER(WHERE i.cost_unit_try IS NULL) INTO sales,costs,missing FROM public.document_items i JOIN public.documents d ON d.id=i.document_id WHERE d.company_id=_company_id AND d.status IN ('approved','paid','partially_paid') AND d.type IN ('sale_invoice','pos_sale','sales_return') AND (d.doc_date AT TIME ZONE 'Europe/Istanbul')::date BETWEEN _from AND _to;
 SELECT coalesce(sum(amount),0) INTO expenses FROM public.account_transactions WHERE company_id=_company_id AND status='active' AND type='expense' AND currency='TRY' AND (transaction_date AT TIME ZONE 'Europe/Istanbul')::date BETWEEN _from AND _to;
 RETURN jsonb_build_object('sales',round(sales,2),'costs',round(costs,2),'expenses',expenses,'profit',round(sales-costs-expenses,2),'missing_cost_lines',missing);
END $$;
DO $$ DECLARE f record; BEGIN FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('document_pay','instrument_create','instrument_action','pos_checkout','company_member_list','company_member_save','company_member_remove','profit_report') LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon',f.sig); EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.sig); END LOOP; END $$;