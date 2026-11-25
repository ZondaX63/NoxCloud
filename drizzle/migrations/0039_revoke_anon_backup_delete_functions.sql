REVOKE EXECUTE ON FUNCTION public.company_backup_create(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.company_backup_restore(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.platform_company_delete(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_backup_create(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.company_backup_restore(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.platform_company_delete(uuid) TO authenticated;