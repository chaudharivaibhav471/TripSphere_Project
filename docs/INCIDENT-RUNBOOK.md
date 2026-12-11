# Incident simulation runbook

## Double booking / inventory conflict
1. Reproduce two overlapping hold attempts for the same room type and dates.
2. Inspect API response and `inventory_holds`.
3. Confirm PostgreSQL exclusion constraint rejects conflicting active/confirmed ranges.
4. Preserve request IDs and database error context without logging credentials.
5. Add/retain a regression test and document the root cause.

## Stale inventory
1. Inspect active holds and `expires_at`.
2. Run `POST /api/v1/admin/holds/expire` as admin.
3. Verify expired holds no longer block the date range.
4. Production: run a retry-safe scheduled worker and alert on oldest active expired hold.

## Payment mismatch / provider outage
- Keep reservation unconfirmed until provider success is verified.
- Use provider event IDs as idempotency keys in a real integration.
- Reconcile provider status before refund/retry.
- This starter's payment adapter is simulated and does not call a provider.

## Cancellation failure
- Check reservation state, hold state and payment state in one transaction.
- Re-run only idempotent reconciliation; do not blindly issue another refund.
- Record RCA and add a regression test before release.
