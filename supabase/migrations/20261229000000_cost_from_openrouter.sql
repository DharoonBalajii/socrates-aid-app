-- The tutor now goes through OpenRouter, which says what each reply really cost.
-- So the price list and the sums made from it are no longer needed.
DROP VIEW public.tutor_cost_by_day, public.tutor_cost_by_student, public.tutor_usage_cost;
DROP TABLE public.model_prices;
ALTER TABLE public.tutor_usage ADD COLUMN cost_usd numeric;

-- Days are Indian days.
CREATE VIEW public.tutor_cost_by_day WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
  model,
  count(*) AS replies,
  sum(input_tokens) AS input_tokens,
  sum(output_tokens + thinking_tokens) AS output_tokens,
  round(sum(cost_usd), 6) AS cost_usd,
  count(*) FILTER (WHERE cost_usd IS NULL) AS replies_without_a_cost
FROM public.tutor_usage
GROUP BY 1, 2
ORDER BY 1 DESC, 2;

CREATE VIEW public.tutor_cost_by_student WITH (security_invoker = true) AS
SELECT
  u.user_id,
  p.full_name,
  count(*) AS replies,
  sum(u.input_tokens) AS input_tokens,
  sum(u.output_tokens + u.thinking_tokens) AS output_tokens,
  round(sum(u.cost_usd), 6) AS cost_usd,
  count(*) FILTER (WHERE u.cost_usd IS NULL) AS replies_without_a_cost
FROM public.tutor_usage u
LEFT JOIN public.profiles p ON p.id = u.user_id
GROUP BY 1, 2
ORDER BY cost_usd DESC NULLS LAST;

REVOKE ALL ON public.tutor_cost_by_day, public.tutor_cost_by_student FROM anon, authenticated;
