ALTER TABLE public.draws
  ADD COLUMN IF NOT EXISTS is_golden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS outcome text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS outcome_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS outcome_chosen_at timestamptz,
  ADD COLUMN IF NOT EXISTS flip_value_usd numeric;

CREATE TABLE IF NOT EXISTS public.golden_days (
  day date PRIMARY KEY,
  seed_hash text NOT NULL,
  seed text,
  golden_hour integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.golden_days TO anon;
GRANT SELECT ON public.golden_days TO authenticated;
GRANT ALL ON public.golden_days TO service_role;

ALTER TABLE public.golden_days ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Golden days are publicly readable"
  ON public.golden_days FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS public.golden_day_seeds (
  day date PRIMARY KEY,
  seed text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.golden_day_seeds TO service_role;

ALTER TABLE public.golden_day_seeds ENABLE ROW LEVEL SECURITY;