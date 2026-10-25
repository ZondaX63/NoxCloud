DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT stmt FROM public.dev_import_statements WHERE seq >= 1000 ORDER BY seq LOOP
    EXECUTE r.stmt;
  END LOOP;
  EXECUTE 'DELETE FROM public.dev_import_statements WHERE seq >= 0';
END $$;