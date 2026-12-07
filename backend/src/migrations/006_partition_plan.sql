-- Day 11: Monthly partitioning plan for events & heatmap_points.
-- SCRIPT ONLY — NOT RUN. Requires maintenance window + backfill plan.

-- 1) Rename existing tables, recreate as partitioned parents, backfill, swap.

ALTER TABLE public.events RENAME TO events_old;

CREATE TABLE public.events (
  id integer NOT NULL,
  site_id uuid NOT NULL,
  session_id text,
  user_hash text,
  type text NOT NULL,
  url text,
  payload jsonb,
  ts bigint NOT NULL,
  client_id text,
  source text,
  medium text,
  campaign text,
  is_conversion boolean DEFAULT false
) PARTITION BY RANGE (ts);

-- Helper: generate monthly partitions (run per month, e.g. via cron/migration job)
-- CREATE TABLE events_y2026m06 PARTITION OF events
--   FOR VALUES FROM (extract(epoch from '2026-06-01'::date)::bigint)
--              TO   (extract(epoch from '2026-07-01'::date)::bigint);

CREATE INDEX ON public.events (site_id, type, ts);
CREATE UNIQUE INDEX ON public.events (site_id, client_id, ts);

ALTER TABLE public.heatmap_points RENAME TO heatmap_points_old;

CREATE TABLE public.heatmap_points (
  id integer NOT NULL,
  site_id uuid NOT NULL,
  url text NOT NULL,
  x real NOT NULL,
  y real NOT NULL,
  type text DEFAULT 'click',
  ts bigint NOT NULL
) PARTITION BY RANGE (ts);

CREATE INDEX ON public.heatmap_points (site_id, url, ts);

-- 2) Backfill: INSERT INTO events SELECT * FROM events_old; (batched by ts range)
-- 3) Verify row counts match, swap FKs, drop *_old after grace period.
-- 4) Automate future partition creation via pg_cron or app-level monthly job.
