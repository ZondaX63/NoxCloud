ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS employees_company_user_uidx ON public.employees(company_id,user_id) WHERE user_id IS NOT NULL;
