CREATE OR REPLACE FUNCTION public.permission_catalog() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['pos.sell','documents.view','documents.create','documents.cancel','payments.view','payments.manage','cash.view','cash.manage','cash.cancel','instruments.view','instruments.manage','reports.view','staff.view','staff.manage','counts.view','counts.post','products.view','products.edit','partners.view','partners.edit','partners.opening','partners.transfer','members.view','settings.manage']
$$;
CREATE OR REPLACE FUNCTION public.default_role_permissions(_role public.company_role) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _role = 'member' THEN ARRAY['pos.sell','documents.view','documents.create','payments.view','payments.manage','counts.view','counts.post','products.view','products.edit','partners.view','partners.edit']
  ELSE public.permission_catalog() END
$$;
-- Backfill: anyone who could manage a page keeps seeing it; everyone keeps product/partner lists.
UPDATE public.company_member_permissions p SET permissions = (
  SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(p.permissions || ARRAY['products.view','partners.view']
    || CASE WHEN 'payments.manage' = ANY(p.permissions) THEN ARRAY['payments.view'] ELSE '{}' END
    || CASE WHEN 'cash.manage' = ANY(p.permissions) OR 'cash.cancel' = ANY(p.permissions) THEN ARRAY['cash.view'] ELSE '{}' END
    || CASE WHEN 'instruments.manage' = ANY(p.permissions) THEN ARRAY['instruments.view'] ELSE '{}' END
    || CASE WHEN 'staff.manage' = ANY(p.permissions) THEN ARRAY['staff.view'] ELSE '{}' END
    || CASE WHEN 'counts.post' = ANY(p.permissions) THEN ARRAY['counts.view'] ELSE '{}' END) x);