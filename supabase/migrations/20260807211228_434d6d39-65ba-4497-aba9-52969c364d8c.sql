ALTER TABLE public.draws ALTER COLUMN seed DROP NOT NULL;
ALTER TABLE public.draws ALTER COLUMN seed SET DEFAULT NULL;

CREATE TABLE public.draw_seeds (
  draw_id BIGINT PRIMARY KEY REFERENCES public.draws(id) ON DELETE CASCADE,
  seed TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.draw_seeds TO service_role;
ALTER TABLE public.draw_seeds ENABLE ROW LEVEL SECURITY;