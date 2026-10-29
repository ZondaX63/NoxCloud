CREATE OR REPLACE FUNCTION public.document_pay(_document_id uuid, _account_id uuid, _amount numeric, _operation_key text, _description text DEFAULT ''::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d public.documents; a public.accounts; t uuid; inflow boolean;
BEGIN
 SELECT company_id INTO d.company_id FROM public.documents WHERE id=_document_id;
 IF d.company_id IS NULL OR NOT public.is_company_member(d.company_id) THEN RAISE EXCEPTION 'Belge bulunamadı'; END IF;
 PERFORM 1 FROM public.companies WHERE id=d.company_id FOR UPDATE;
 SELECT * INTO d FROM public.documents WHERE id=_document_id FOR UPDATE;
 IF NOT (public.has_company_permission(d.company_id,'payments.manage')
   OR (d.type='pos_sale' AND public.has_company_permission(d.company_id,'pos.sell'))
   OR (coalesce(_description,'') LIKE 'Çek/senet:%' AND public.has_company_permission(d.company_id,'instruments.manage'))) THEN
   RAISE EXCEPTION 'Yetkiniz yok'; END IF;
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
END $function$;