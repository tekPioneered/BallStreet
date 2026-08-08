CREATE TABLE IF NOT EXISTS public.job_locks (
  key text PRIMARY KEY,
  locked_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.job_locks TO service_role;
ALTER TABLE public.job_locks ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.acquire_job_lock(_key text, _seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ok boolean;
BEGIN
  INSERT INTO public.job_locks (key, locked_until)
  VALUES (_key, now() + make_interval(secs => _seconds))
  ON CONFLICT (key) DO UPDATE
    SET locked_until = EXCLUDED.locked_until
    WHERE public.job_locks.locked_until < now()
  RETURNING true INTO ok;
  RETURN COALESCE(ok, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_job_lock(_key text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.job_locks SET locked_until = now() - interval '1 second' WHERE key = _key;
$$;

CREATE OR REPLACE FUNCTION public.protocol_stats()
RETURNS TABLE (draws bigint, paid_usd numeric, biggest_usd numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::bigint,
         COALESCE(sum(prize_value_usd), 0)::numeric,
         COALESCE(max(prize_value_usd), 0)::numeric
  FROM public.draws
  WHERE status = 'settled';
$$;

REVOKE ALL ON FUNCTION public.acquire_job_lock(text, integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_job_lock(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_job_lock(text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_job_lock(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.protocol_stats() TO anon, authenticated, service_role;

CREATE INDEX IF NOT EXISTS draws_status_window_end_idx ON public.draws (status, window_end DESC);
CREATE INDEX IF NOT EXISTS draw_entries_draw_weight_idx ON public.draw_entries (draw_id, weight DESC);
CREATE INDEX IF NOT EXISTS prize_payouts_draw_idx ON public.prize_payouts (draw_id, id DESC);