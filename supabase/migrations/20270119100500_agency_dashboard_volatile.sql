-- Dashboard/reporting RPCs materialise agency wallets before reading them via
-- public.agency_wallet_refresh_all(). PostgreSQL therefore has to run them in a
-- read-write transaction; declaring them STABLE made PostgREST execute them in a
-- read-only transaction and fail with SQLSTATE 25006 ("cannot execute INSERT in a
-- read-only transaction"), surfaced to the app as HTTP 405.
--
-- ALTER FUNCTION keeps the bodies untouched and is safe to apply on top of
-- 20270119100200/20270119100300.

alter function public.agency_dashboard(uuid) volatile;
alter function public.admin_agency_detail(uuid) volatile;
