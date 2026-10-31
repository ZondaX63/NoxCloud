ALTER TABLE public.document_items
  ADD COLUMN IF NOT EXISTS discount_rate2 numeric NOT NULL DEFAULT 0 CHECK (discount_rate2 BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS discount_rate3 numeric NOT NULL DEFAULT 0 CHECK (discount_rate3 BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS discount_rate4 numeric NOT NULL DEFAULT 0 CHECK (discount_rate4 BETWEEN 0 AND 100);

-- Keep each deployment's existing auth, numbering and posting logic intact.
DO $migration$
DECLARE def text; original text;
BEGIN
  original := pg_get_functiondef('public.document_create(uuid,public.document_type,uuid,timestamptz,timestamptz,text,jsonb,text,boolean)'::regprocedure);
  def := replace(original, '_disc numeric; _vat numeric;', '_disc numeric; _disc2 numeric; _disc3 numeric; _disc4 numeric; _vat numeric;');
  def := replace(def, '_disc := coalesce((_it->>''discount_rate'')::numeric, 0);', '_disc := coalesce((_it->>''discount_rate'')::numeric, 0); _disc2 := coalesce((_it->>''discount_rate2'')::numeric, 0); _disc3 := coalesce((_it->>''discount_rate3'')::numeric, 0); _disc4 := coalesce((_it->>''discount_rate4'')::numeric, 0);');
  def := replace(def, '_disc > 100 OR _vat < 0', '_disc > 100 OR _disc2 < 0 OR _disc2 > 100 OR _disc3 < 0 OR _disc3 > 100 OR _disc4 < 0 OR _disc4 > 100 OR _vat < 0');
  def := replace(def, 'round(_gross * (1 - _disc / 100), 2)', 'round(_gross * (1 - _disc / 100) * (1 - _disc2 / 100) * (1 - _disc3 / 100) * (1 - _disc4 / 100), 2)');
  def := replace(def, 'vat_rate, discount_rate, total, product_name_snapshot', 'vat_rate, discount_rate, discount_rate2, discount_rate3, discount_rate4, total, product_name_snapshot');
  def := replace(def, '_price, _vat, _disc, _net + _linevat', '_price, _vat, _disc, _disc2, _disc3, _disc4, _net + _linevat');
  IF def = original OR position('_disc4 numeric' in def)=0 OR position('_disc4 / 100' in def)=0 OR position('_disc4 > 100' in def)=0 OR position('_disc3, _disc4, _net' in def)=0 THEN RAISE EXCEPTION 'document_create discount patch mismatch'; END IF;
  EXECUTE def;

  original := pg_get_functiondef('public.document_convert(uuid,public.document_type,text)'::regprocedure);
  def := replace(original, '''discount_rate'',discount_rate,''vat_rate''', '''discount_rate'',discount_rate,''discount_rate2'',discount_rate2,''discount_rate3'',discount_rate3,''discount_rate4'',discount_rate4,''vat_rate''');
  IF def = original THEN RAISE EXCEPTION 'document_convert discount patch mismatch'; END IF;
  EXECUTE def;

  original := pg_get_functiondef('public.document_return_create(uuid,jsonb,text,text)'::regprocedure);
  def := replace(original, '''discount_rate'', _it.discount_rate, ''vat_rate''', '''discount_rate'', _it.discount_rate, ''discount_rate2'', _it.discount_rate2, ''discount_rate3'', _it.discount_rate3, ''discount_rate4'', _it.discount_rate4, ''vat_rate''');
  IF def = original THEN RAISE EXCEPTION 'document_return_create discount patch mismatch'; END IF;
  EXECUTE def;

  original := pg_get_functiondef('public.freeze_line_cost()'::regprocedure);
  def := replace(original, 'i.unit_price*(1-i.discount_rate/100)', 'i.unit_price*(1-i.discount_rate/100)*(1-i.discount_rate2/100)*(1-i.discount_rate3/100)*(1-i.discount_rate4/100)');
  IF def = original THEN RAISE EXCEPTION 'freeze_line_cost discount patch mismatch'; END IF;
  EXECUTE def;

  original := pg_get_functiondef('public.profit_report(uuid,date,date)'::regprocedure);
  def := replace(original, '(round(i.quantity*i.unit_price,2)*(1-i.discount_rate/100))', '(round(round(i.quantity*i.unit_price,2)*(1-i.discount_rate/100)*(1-i.discount_rate2/100)*(1-i.discount_rate3/100)*(1-i.discount_rate4/100),2))');
  IF def = original THEN RAISE EXCEPTION 'profit_report discount patch mismatch'; END IF;
  EXECUTE def;
END $migration$;
NOTIFY pgrst, 'reload schema';