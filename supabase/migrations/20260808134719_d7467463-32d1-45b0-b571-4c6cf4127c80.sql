CREATE OR REPLACE FUNCTION public.protocol_stats()
RETURNS TABLE (draws bigint, paid_usd numeric, biggest_usd numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT count(*)::bigint,
         COALESCE(sum(prize_value_usd), 0)::numeric,
         COALESCE(max(prize_value_usd), 0)::numeric
  FROM public.draws
  WHERE status = 'settled';
$$;