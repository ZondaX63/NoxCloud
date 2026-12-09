-- Record automated server backups and disable client-side company backup export/restore.
CREATE TABLE IF NOT EXISTS public.system_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type text NOT NULL CHECK (backup_type IN ('daily', 'weekly', 'monthly', 'yearly', 'manual')),
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
  size_bytes bigint,
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS system_backups_completed_at_idx ON public.system_backups (completed_at DESC);

GRANT SELECT ON public.system_backups TO authenticated;
GRANT ALL ON public.system_backups TO service_role;

ALTER TABLE public.system_backups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS authenticated_read_system_backups ON public.system_backups;
CREATE POLICY authenticated_read_system_backups
  ON public.system_backups
  FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

REVOKE EXECUTE ON FUNCTION public.company_backup_create(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.company_backup_export(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.company_backup_import(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.company_backup_restore(uuid, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.company_backup_create(uuid, text),
  public.company_backup_export(uuid),
  public.company_backup_import(uuid, text, jsonb),
  public.company_backup_restore(uuid, text, text)
  TO service_role;