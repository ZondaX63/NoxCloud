CREATE OR REPLACE FUNCTION public.search_products(_company_id uuid,_q text) RETURNS SETOF public.products LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
SELECT p.* FROM public.products p
WHERE p.company_id=_company_id AND (
  coalesce(trim(_q),'')='' OR p.barcode=trim(_q) OR NOT EXISTS (
    SELECT 1 FROM unnest(regexp_split_to_array(lower(trim(_q)),'\s+')) t(tok)
    WHERE tok<>'' AND NOT (
      lower(p.name) LIKE '%'||tok||'%' OR lower(p.sku) LIKE '%'||tok||'%'
      OR (length(regexp_replace(tok,'[^A-Za-z0-9]','','g'))>0 AND (
        EXISTS(SELECT 1 FROM public.product_oem_codes o WHERE o.product_id=p.id AND o.normalized_code LIKE '%'||upper(regexp_replace(tok,'[^A-Za-z0-9]','','g'))||'%')
        OR EXISTS(SELECT 1 FROM public.product_cross_codes c WHERE c.product_id=p.id AND upper(regexp_replace(c.code,'[^A-Za-z0-9]','','g')) LIKE '%'||upper(regexp_replace(tok,'[^A-Za-z0-9]','','g'))||'%')))
    )
  )
) ORDER BY p.name LIMIT 200 $$;