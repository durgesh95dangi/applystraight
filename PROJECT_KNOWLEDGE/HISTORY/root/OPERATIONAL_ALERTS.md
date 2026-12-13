# Historical document: OPERATIONAL_ALERTS.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](OPERATIONAL_ALERTS.md.original.txt).

---

# Operational alerts

The required delivery mechanism is persistent in-app alerts in **Monitoring → Alerts**. Email delivery is optional and has not been implemented. Severity is information, warning or critical; status is open, acknowledged or resolved.

| Condition | Default | Severity |
| --- | --- | --- |
| No current worker | No heartbeat within 300 s | Critical |
| Delayed worker | Heartbeat older than 120 s | Warning |
| Scheduler inactive | No execution within 180 s when automatic scheduling is not globally paused | Critical |
| Eligible queue backlog | Oldest due work over 1,800 s; future retries excluded | Warning |
| Abandoned task | Running application lease expired | Critical |
| Repeated board failures | 3 consecutive failures | Warning |
| Overdue board | 2 × its effective interval | Warning |
| Provider degradation | At least 2 failing boards and 50% of observed cohort | Warning |
| Provider rate limiting | Unrecovered recent rate-limit response | Warning |
| Unexpected empty/mass closure | Unapproved complete-snapshot anomaly | Warning |
| Import failure | Failed batch or unresolved failed rows | Warning |
| Data-quality deterioration | At least 10 jobs and 20% active blocking jobs | Warning |

Settings controls bounded values, worker warning/unavailable ordering, polling and a default 900-second notification cooldown. The same condition updates one alert; it does not insert one alert every poll. Recurrence after resolution reopens that key. Reliable recovery automatically resolves alerts. A newer successful complete snapshot can clear an older anomaly observation; an approval also clears it. Historical failure counters remain visible independently.

Review an alert, inspect its entity/task context and enter a reason to acknowledge or resolve it. Optimistic versions reject stale edits. Acknowledgement records the operator and time while the underlying health remains degraded/unavailable. Manually resolving an unresolved condition does not heal it: the next sample can reopen the alert. These actions are audited. Resolved alerts default to 90 days retention; required security audit events remain append-only.

Database outages require the independent health command and an external process supervisor in deployment because PostgreSQL cannot store its own outage alert while down. See [monitoring architecture](MONITORING_ARCHITECTURE.md).
