
-- Aggregates for one draw's entry set. Computed in the database so the number
-- of holders never runs into a row-fetch limit.
CREATE OR REPLACE FUNCTION public.draw_entry_stats(_draw_id bigint)
RETURNS TABLE(entry_count bigint, total_weight numeric)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT count(*)::bigint, COALESCE(sum(weight), 0)::numeric
  FROM public.draw_entries
  WHERE draw_id = _draw_id;
$$;

-- Biggest holders in one draw, already ordered and capped.
CREATE OR REPLACE FUNCTION public.draw_top_holders(_draw_id bigint, _limit integer DEFAULT 20)
RETURNS TABLE(address text, weight numeric)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT address, weight
  FROM public.draw_entries
  WHERE draw_id = _draw_id
  ORDER BY weight DESC, id ASC
  LIMIT LEAST(GREATEST(_limit, 1), 200);
$$;

-- The weighted walk: lay every entry end to end in insertion order and return
-- the address holding the point at _fraction of the total weight.
CREATE OR REPLACE FUNCTION public.pick_entry_at(_draw_id bigint, _fraction double precision)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH total AS (
    SELECT COALESCE(sum(weight), 0)::numeric AS tw
    FROM public.draw_entries WHERE draw_id = _draw_id
  ),
  walk AS (
    SELECT address, sum(weight) OVER (ORDER BY id ASC) AS cum
    FROM public.draw_entries WHERE draw_id = _draw_id
  )
  SELECT walk.address
  FROM walk, total
  WHERE total.tw > 0 AND walk.cum >= (_fraction * total.tw)::numeric
  ORDER BY walk.cum ASC
  LIMIT 1;
$$;

-- Weight share of one address in one draw, so a winner outside the top list
-- can still be shown with its real odds.
CREATE OR REPLACE FUNCTION public.draw_entry_share(_draw_id bigint, _address text)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE WHEN COALESCE(sum(weight), 0) > 0
    THEN (COALESCE(sum(weight) FILTER (WHERE address = _address), 0) / sum(weight)) * 100
    ELSE 0 END
  FROM public.draw_entries
  WHERE draw_id = _draw_id;
$$;

CREATE INDEX IF NOT EXISTS draw_entries_draw_weight_idx
  ON public.draw_entries (draw_id, weight DESC, id ASC);

GRANT EXECUTE ON FUNCTION public.draw_entry_stats(bigint) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.draw_top_holders(bigint, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pick_entry_at(bigint, double precision) TO service_role;
GRANT EXECUTE ON FUNCTION public.draw_entry_share(bigint, text) TO anon, authenticated, service_role;
