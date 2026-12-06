ALTER TABLE public.pre_registrations DROP CONSTRAINT pre_registrations_company_id_fkey;
ALTER TABLE public.pre_registrations ADD CONSTRAINT pre_registrations_company_id_fkey FOREIGN KEY(company_id) REFERENCES public.companies(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION public.company_feature_enabled(_company_id uuid,_feature text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.tenant_licenses l WHERE l.company_id=_company_id AND (l.expires_at IS NULL OR l.expires_at>now()) AND _feature=ANY(l.modules) AND (CASE WHEN _feature IN ('counts','multi_warehouse','labels','purchase_suggestions') THEN 'stock' WHEN _feature IN ('pos','documents','returns') THEN 'sales' WHEN _feature IN ('partners','cash_bank','payments','instruments','vade_tracking','reports') THEN 'finance' WHEN _feature IN ('staff','salaries','self_service') THEN 'people' ELSE NULL END)=ANY(l.apps))
$$;
REVOKE ALL ON FUNCTION public.company_feature_enabled(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_feature_enabled(uuid,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.has_company_permission(_company_id uuid,_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(_permission=ANY(public.member_permissions(_company_id,auth.uid())),false) AND
 CASE
 WHEN _permission='pos.sell' THEN public.company_feature_enabled(_company_id,'pos')
 WHEN _permission IN ('documents.create','documents.cancel') THEN public.company_feature_enabled(_company_id,'documents') OR public.company_feature_enabled(_company_id,'pos')
 WHEN _permission IN ('payments.manage') THEN public.company_feature_enabled(_company_id,'payments')
 WHEN _permission IN ('cash.manage','cash.cancel') THEN public.company_feature_enabled(_company_id,'cash_bank')
 WHEN _permission IN ('instruments.view','instruments.manage') THEN public.company_feature_enabled(_company_id,'instruments')
 WHEN _permission IN ('staff.view','staff.manage') THEN public.company_feature_enabled(_company_id,'staff')
 WHEN _permission IN ('staff.salary.view','staff.salary.pay') THEN public.company_feature_enabled(_company_id,'salaries')
 WHEN _permission='reports.view' THEN public.company_feature_enabled(_company_id,'reports')
 WHEN _permission IN ('counts.view','counts.post') THEN public.company_feature_enabled(_company_id,'counts') OR public.company_feature_enabled(_company_id,'multi_warehouse')
 WHEN _permission IN ('partners.edit','partners.opening','partners.transfer') THEN public.company_feature_enabled(_company_id,'partners') OR public.company_feature_enabled(_company_id,'pos')
 WHEN _permission='products.edit' THEN EXISTS(SELECT 1 FROM public.tenant_licenses l WHERE l.company_id=_company_id AND 'stock'=ANY(l.apps) AND (l.expires_at IS NULL OR l.expires_at>now()))
 ELSE true END
$$;
CREATE OR REPLACE FUNCTION public.enforce_feature_posting()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE feature text; cid uuid;
BEGIN
 cid := NEW.company_id;
 IF current_setting('noxstock.trusted_restore',true)=cid::text OR auth.uid() IS NULL THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='documents' THEN
  feature := CASE WHEN NEW.type::text IN ('sales_return','purchase_return') THEN 'returns' WHEN NEW.type::text='pos_sale' THEN 'pos' ELSE 'documents' END;
 ELSIF TG_TABLE_NAME='inventory_counts' THEN feature:='counts';
 ELSIF TG_TABLE_NAME IN ('warehouse_transfers','warehouses') THEN feature:='multi_warehouse';
 END IF;
 IF feature IS NOT NULL AND NOT public.company_feature_enabled(cid,feature) THEN RAISE EXCEPTION 'Bu işlem için % modülü lisansınızda bulunmuyor',feature; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_feature_posting() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER documents_feature_license BEFORE INSERT ON public.documents FOR EACH ROW EXECUTE FUNCTION public.enforce_feature_posting();
CREATE TRIGGER counts_feature_license BEFORE INSERT ON public.inventory_counts FOR EACH ROW EXECUTE FUNCTION public.enforce_feature_posting();
CREATE TRIGGER warehouse_transfer_feature_license BEFORE INSERT ON public.warehouse_transfers FOR EACH ROW EXECUTE FUNCTION public.enforce_feature_posting();
CREATE TRIGGER warehouses_feature_license BEFORE INSERT ON public.warehouses FOR EACH ROW EXECUTE FUNCTION public.enforce_feature_posting();