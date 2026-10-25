CREATE TABLE IF NOT EXISTS public.dev_import_statements (seq int PRIMARY KEY, stmt text NOT NULL);
REVOKE ALL ON public.dev_import_statements FROM anon, authenticated;
GRANT INSERT, SELECT ON public.dev_import_statements TO sandbox_exec;
ALTER TABLE public.dev_import_statements ENABLE ROW LEVEL SECURITY;
CREATE POLICY dev_import_sandbox ON public.dev_import_statements FOR ALL TO sandbox_exec USING (true) WITH CHECK (true);
COMMENT ON TABLE public.dev_import_statements IS 'Dev-only staging for one-off legacy data import; not part of production schema.';