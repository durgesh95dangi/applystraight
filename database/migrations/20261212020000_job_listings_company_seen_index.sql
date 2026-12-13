-- refresh_company_tiers() computes min(first_seen_at) per company over all
-- listings (baseline included). job_listings_company_new is partial
-- (not is_baseline), so that subquery fell back to a full scan per company
-- (~16k companies x ~370k listings) and stalled the worker loop for minutes.
create index if not exists job_listings_company_seen
  on public.job_listings (company_id, first_seen_at);
