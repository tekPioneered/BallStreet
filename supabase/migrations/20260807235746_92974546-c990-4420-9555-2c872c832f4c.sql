CREATE TABLE public.vault_holdings (
  id bigserial PRIMARY KEY,
  ticker text NOT NULL UNIQUE,
  name text NOT NULL,
  units numeric NOT NULL DEFAULT 0,
  cost_basis_usd numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.vault_holdings TO anon, authenticated;
GRANT ALL ON public.vault_holdings TO service_role;

ALTER TABLE public.vault_holdings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Vault holdings are publicly readable"
  ON public.vault_holdings FOR SELECT
  TO anon, authenticated
  USING (true);