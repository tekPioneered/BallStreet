CREATE TABLE public.draws (
  id BIGSERIAL PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL UNIQUE,
  window_end TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  seed TEXT NOT NULL,
  seed_hash TEXT NOT NULL,
  winner_address TEXT,
  entry_count INTEGER NOT NULL DEFAULT 0,
  prize_value_usd NUMERIC(18,2) NOT NULL DEFAULT 0,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.draw_entries (
  id BIGSERIAL PRIMARY KEY,
  draw_id BIGINT NOT NULL REFERENCES public.draws(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  weight NUMERIC(24,6) NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (draw_id, address)
);

CREATE TABLE public.draw_prize_items (
  id BIGSERIAL PRIMARY KEY,
  draw_id BIGINT NOT NULL REFERENCES public.draws(id) ON DELETE CASCADE,
  ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  units NUMERIC(24,6) NOT NULL,
  value_usd NUMERIC(18,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_draw_entries_draw ON public.draw_entries(draw_id);
CREATE INDEX idx_draw_prize_items_draw ON public.draw_prize_items(draw_id);
CREATE INDEX idx_draws_status ON public.draws(status, window_start DESC);

GRANT SELECT ON public.draws TO anon, authenticated;
GRANT SELECT ON public.draw_entries TO anon, authenticated;
GRANT SELECT ON public.draw_prize_items TO anon, authenticated;
GRANT ALL ON public.draws TO service_role;
GRANT ALL ON public.draw_entries TO service_role;
GRANT ALL ON public.draw_prize_items TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.draws_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.draw_entries_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.draw_prize_items_id_seq TO service_role;

ALTER TABLE public.draws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_prize_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Draws are publicly readable" ON public.draws FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Entries are publicly readable" ON public.draw_entries FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Prize items are publicly readable" ON public.draw_prize_items FOR SELECT TO anon, authenticated USING (true);