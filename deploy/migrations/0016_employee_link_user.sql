CREATE OR REPLACE FUNCTION public.employee_link_user(_employee_id uuid, _user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE _e public.employees;
BEGIN
  SELECT * INTO _e FROM public.employees WHERE id = _employee_id;
  IF NOT FOUND OR NOT public.has_company_permission(_e.company_id,'staff.manage') THEN RAISE EXCEPTION 'Bu işlem için yetkiniz yok'; END IF;
  IF _user_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.company_members WHERE company_id = _e.company_id AND user_id = _user_id AND NOT is_platform_guest) THEN RAISE EXCEPTION 'Kullanıcı bu şirkette değil'; END IF;
    IF EXISTS (SELECT 1 FROM public.employees WHERE company_id = _e.company_id AND user_id = _user_id AND id <> _employee_id) THEN RAISE EXCEPTION 'Bu kullanıcı başka bir personel kartına bağlı'; END IF;
  END IF;
  UPDATE public.employees SET user_id = _user_id WHERE id = _employee_id;
END $f$;
REVOKE ALL ON FUNCTION public.employee_link_user(uuid,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.employee_link_user(uuid,uuid) TO authenticated;