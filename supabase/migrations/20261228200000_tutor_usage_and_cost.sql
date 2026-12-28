-- How many tokens the tutor uses, and what that costs.
-- For the app's owner only: read it in the Supabase SQL editor, for example
--   select * from tutor_cost_by_day;
--   select * from tutor_cost_by_student;

-- One row for each reply from the model, written by the socrates-chat function.
CREATE TABLE public.tutor_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  chat_id uuid,
  model text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,     -- everything sent, cached tokens included
  cached_tokens integer NOT NULL DEFAULT 0,    -- the part of input_tokens billed at the cached price
  output_tokens integer NOT NULL DEFAULT 0,    -- the reply
  thinking_tokens integer NOT NULL DEFAULT 0,  -- billed as output
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tutor_usage_created_at ON public.tutor_usage (created_at DESC);

-- US dollars for a million tokens, paid tier, standard speed.
-- When a price changes, add a row with the date it starts. Do not edit the old one.
CREATE TABLE public.model_prices (
  model text NOT NULL,
  valid_from timestamptz NOT NULL,
  input_usd numeric NOT NULL,
  cached_usd numeric NOT NULL,
  output_usd numeric NOT NULL,
  PRIMARY KEY (model, valid_from)
);
-- From https://ai.google.dev/gemini-api/docs/pricing, read on 28 December 2026.
INSERT INTO public.model_prices (model, valid_from, input_usd, cached_usd, output_usd) VALUES
  ('gemini-3.1-flash-lite', '2026-01-01', 0.25, 0.025, 1.50),
  ('gemini-3.5-flash-lite', '2026-01-01', 0.30, 0.03,  2.50),
  ('gemini-3.6-flash',      '2026-01-01', 0.75, 0.075, 3.75),
  ('gemini-3.6-flash',      '2027-01-01', 1.50, 0.15,  7.50),
  ('gemini-3.8-flash',      '2026-01-01', 0.75, 0.075, 3.75),
  ('gemini-3.8-flash',      '2027-01-01', 1.50, 0.15,  7.50);

-- cost_usd is empty when the model has no price above. Add the price and it fills in.
CREATE VIEW public.tutor_usage_cost WITH (security_invoker = true) AS
SELECT
  u.*,
  round((
    (u.input_tokens - u.cached_tokens) * p.input_usd
    + u.cached_tokens * p.cached_usd
    + (u.output_tokens + u.thinking_tokens) * p.output_usd
  ) / 1000000, 8) AS cost_usd
FROM public.tutor_usage u
LEFT JOIN LATERAL (
  SELECT * FROM public.model_prices mp
  WHERE mp.model = u.model AND mp.valid_from <= u.created_at
  ORDER BY mp.valid_from DESC
  LIMIT 1
) p ON true;

-- Days are Indian days.
CREATE VIEW public.tutor_cost_by_day WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
  model,
  count(*) AS replies,
  sum(input_tokens) AS input_tokens,
  sum(output_tokens + thinking_tokens) AS output_tokens,
  round(sum(cost_usd), 4) AS cost_usd,
  count(*) FILTER (WHERE cost_usd IS NULL) AS replies_without_a_price
FROM public.tutor_usage_cost
GROUP BY 1, 2
ORDER BY 1 DESC, 2;

CREATE VIEW public.tutor_cost_by_student WITH (security_invoker = true) AS
SELECT
  c.user_id,
  p.full_name,
  count(*) AS replies,
  sum(c.input_tokens) AS input_tokens,
  sum(c.output_tokens + c.thinking_tokens) AS output_tokens,
  round(sum(c.cost_usd), 4) AS cost_usd,
  count(*) FILTER (WHERE c.cost_usd IS NULL) AS replies_without_a_price
FROM public.tutor_usage_cost c
LEFT JOIN public.profiles p ON p.id = c.user_id
GROUP BY 1, 2
ORDER BY cost_usd DESC NULLS LAST;

-- Nobody signed in to the app, teachers included, can read or change any of this.
ALTER TABLE public.tutor_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tutor_usage, public.model_prices, public.tutor_usage_cost,
  public.tutor_cost_by_day, public.tutor_cost_by_student FROM anon, authenticated;
