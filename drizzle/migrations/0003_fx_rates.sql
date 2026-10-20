CREATE TABLE public.exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_date date NOT NULL,
  currency text NOT NULL,
  forex_buying numeric,
  forex_selling numeric NOT NULL,
  source text NOT NULL DEFAULT 'TCMB',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rate_date, currency)
);
GRANT SELECT ON public.exchange_rates TO authenticated;
GRANT ALL ON public.exchange_rates TO service_role;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in read rates" ON public.exchange_rates FOR SELECT TO authenticated USING (true);

ALTER TABLE public.document_items ADD COLUMN fx_currency text, ADD COLUMN fx_rate numeric, ADD COLUMN fx_unit_price numeric;

CREATE OR REPLACE FUNCTION public.fx_rate_on(_currency text, _at timestamptz)
RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN upper(_currency) = 'TRY' THEN 1 ELSE
    (SELECT forex_selling FROM public.exchange_rates WHERE currency = upper(_currency) AND rate_date <= (coalesce(_at, now()) AT TIME ZONE 'Europe/Istanbul')::date ORDER BY rate_date DESC LIMIT 1) END
$$;
GRANT EXECUTE ON FUNCTION public.fx_rate_on(text, timestamptz) TO authenticated;

-- Kalemlere işlem anındaki kuru dondur (fatura sonradan kur değişse de değişmez).
CREATE OR REPLACE FUNCTION public.document_items_freeze_fx()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _cur text; _at timestamptz; _r numeric;
BEGIN
  SELECT currency INTO _cur FROM public.products WHERE id = NEW.product_id;
  IF _cur IS NULL OR upper(_cur) = 'TRY' THEN RETURN NEW; END IF;
  SELECT doc_date INTO _at FROM public.documents WHERE id = NEW.document_id;
  _r := public.fx_rate_on(_cur, _at);
  NEW.fx_currency := upper(_cur);
  NEW.fx_rate := _r;
  NEW.fx_unit_price := CASE WHEN _r IS NULL OR _r = 0 THEN NULL ELSE round(NEW.unit_price / _r, 4) END;
  RETURN NEW;
END $$;
CREATE TRIGGER document_items_freeze_fx BEFORE INSERT ON public.document_items FOR EACH ROW EXECUTE FUNCTION public.document_items_freeze_fx();