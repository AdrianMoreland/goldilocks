# Changelog

Notable changes to Goldilocks. Newest first. Pull request numbers refer to this repository.

## 2026-12-18 - Cost, speed and security

Visual summary with diagrams: [docs/reports/2026-12-18-cost-and-security.pdf](docs/reports/2026-12-18-cost-and-security.pdf).

### Security
- Row-level security is enabled on every public table (43 of 68 had none) and the Supabase `anon` / `authenticated` roles are revoked from them; a spec fails the build if a new table ships without it (#273).

### Cost and speed
- Historic spot prices are cached (Redis 6 h plus a 10-minute in-process copy) instead of re-reading five years from Postgres on every market-data load, refresh and public quote (#266).
- Orders list reads only the columns it shows and refreshes every 3 minutes instead of every minute; the admin overview caches its answer for 60 s, counts tables with one query (estimates for tables over 10,000 rows) and refreshes every 3 minutes (#266).
- API responses over 1 KB are gzip-compressed (the AI answer stream is excluded); `GET /public/catalog` sends `s-maxage=45, stale-while-revalidate=60` (#267).
- The 5-minute price fetch skips Friday 22:00 to Sunday 23:00 London time, when the market is closed; Refresh still works (#268).
- Web queries stay fresh for 30 s by default, so mounting or refocusing a screen no longer always refetches (#271).

### Housekeeping
- A daily retention job deletes `fetch_attempts` older than 60 days and read notifications 90 days after reading; the audit log is kept unless `RETENTION_AUDIT_LOG_DAYS` is set (#268).
- Roadmap updated for the above (#272).

### Known follow-ups
- The API is not behind Cloudflare, so the catalogue's edge cache directive has no effect until it is.
- Measure Supabase egress before and after this deploy.
- Turn on leaked-password protection in the Supabase dashboard.
