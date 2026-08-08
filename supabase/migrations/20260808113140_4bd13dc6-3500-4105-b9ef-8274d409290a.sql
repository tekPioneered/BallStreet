CREATE TABLE public.treasury_ops (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('claim','allocate','buy','payout')),
  draw_id bigint REFERENCES public.draws(id) ON DELETE SET NULL,
  ticker text,
  mint text,
  units numeric,
  sol_amount numeric,
  usd_amount numeric,
  tx_signature text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.treasury_ops TO anon, authenticated;
GRANT ALL ON public.treasury_ops TO service_role;
ALTER TABLE public.treasury_ops ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Treasury operations are publicly readable"
  ON public.treasury_ops FOR SELECT USING (true);

CREATE INDEX treasury_ops_kind_created_idx ON public.treasury_ops (kind, created_at DESC);

CREATE TABLE public.prize_payouts (
  id bigserial PRIMARY KEY,
  draw_id bigint NOT NULL REFERENCES public.draws(id) ON DELETE CASCADE,
  winner_address text NOT NULL,
  ticker text NOT NULL,
  mint text NOT NULL,
  units numeric NOT NULL,
  value_usd numeric NOT NULL DEFAULT 0,
  tx_signature text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','confirmed','failed')),
  error text,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draw_id, ticker)
);

GRANT SELECT ON public.prize_payouts TO anon, authenticated;
GRANT ALL ON public.prize_payouts TO service_role;
ALTER TABLE public.prize_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Prize payouts are publicly readable"
  ON public.prize_payouts FOR SELECT USING (true);

CREATE INDEX prize_payouts_draw_idx ON public.prize_payouts (draw_id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_treasury_ops_updated_at
  BEFORE UPDATE ON public.treasury_ops
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_prize_payouts_updated_at
  BEFORE UPDATE ON public.prize_payouts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();