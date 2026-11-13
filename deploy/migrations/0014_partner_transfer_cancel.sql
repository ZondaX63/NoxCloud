ALTER TABLE public.partner_transfers ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active', ADD COLUMN IF NOT EXISTS cancelled_at timestamptz, ADD COLUMN IF NOT EXISTS cancelled_by uuid, ADD COLUMN IF NOT EXISTS cancellation_reason text;
CREATE OR REPLACE FUNCTION public.partner_transfer_cancel(_transfer_id uuid, _reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.partner_transfers;
BEGIN
 SELECT * INTO t FROM public.partner_transfers WHERE id=_transfer_id;
 IF t.id IS NULL OR NOT public.has_company_permission(t.company_id,'partners.transfer') THEN RAISE EXCEPTION 'Virman bulunamadı veya yetkiniz yok'; END IF;
 PERFORM 1 FROM public.business_partners WHERE id IN (t.from_partner_id,t.to_partner_id) ORDER BY id FOR UPDATE;
 SELECT * INTO t FROM public.partner_transfers WHERE id=_transfer_id FOR UPDATE;
 IF t.status='cancelled' THEN RETURN; END IF;
 UPDATE public.business_partners SET balance=balance+t.amount WHERE id=t.from_partner_id;
 UPDATE public.business_partners SET balance=balance-t.amount WHERE id=t.to_partner_id;
 UPDATE public.partner_transfers SET status='cancelled',cancelled_at=now(),cancelled_by=auth.uid(),cancellation_reason=_reason WHERE id=t.id;
 INSERT INTO public.audit_events(company_id,actor_id,entity,entity_id,action,details) VALUES (t.company_id,auth.uid(),'partner_transfers',t.id,'virman_iptal',jsonb_build_object('amount',t.amount,'reason',_reason));
END $$;
REVOKE EXECUTE ON FUNCTION public.partner_transfer_cancel(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_transfer_cancel(uuid,text) TO authenticated;