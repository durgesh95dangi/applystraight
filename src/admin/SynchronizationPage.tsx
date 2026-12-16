import { RecordDetails } from "@/admin/components/RecordDetails";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ActiveFilters, FilterDrawer } from "./components/FilterDrawer";
import {
  AdminPageHeader,
  SectionCard,
  ErrorState,
  EmptyState,
} from "./components/Page";
import { atsProviderIds } from "../shared/ats";
import { companyRequest, useCompanyResource } from "./companies/api";
import { AutoPublishSettings } from "./AutoPublishSettings";
import { ScanScheduleSettings } from "./ScanScheduleSettings";
import "./synchronization.css";
type Row = Record<string, any>;
const stamp = (v: unknown) => (v ? new Date(String(v)).toLocaleString() : "—");
export function BoardSyncSettings({ id }: { id: string }) {
  const resource = useCompanyResource<Row>("/api/admin/boards/" + id + "/sync");
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!resource.data) return <p>Loading company schedule…</p>;
  return (
    <>
      <Button asChild variant="outline">
        <Link to={"/admin/companies/" + resource.data.company_id + "?tab=sync"}>
          Open {resource.data.company_name} synchronization
        </Link>
      </Button>
    </>
  );
}
export default function SynchronizationPage() {
  const [params, setParams] = useSearchParams(),
    tab = [
      "Overview",
      "Queue",
      "Running",
      "History",
      "Failed",
      "Workers",
    ].includes(params.get("tab") || "")
      ? params.get("tab")!
      : "Overview",
    resource = useCompanyResource<Row>("/api/admin/sync?" + params),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [detail, setDetail] = useState<Row | null>(null);
  useEffect(() => {
    const timer = setInterval(() => resource.reload(), 15000);
    return () => clearInterval(timer);
  }, [resource.reload]);
  const data = resource.data;
  async function action(id: string, action: string, reason?: string | number) {
    setBusy(true);
    setError("");
    try {
      await companyRequest("/api/admin/sync/" + id + "/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "priority"
            ? { priority: reason }
            : reason
              ? { reason }
              : {},
        ),
      });
      resource.reload();
      setDetail(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function choose(next: string) {
    const p = new URLSearchParams();
    p.set("tab", next);
    if (next === "Running") p.set("status", "running");
    if (next === "Failed") p.set("status", "failed");
    setParams(p);
  }
  return (
    <>
      <AdminPageHeader
        title="Synchronization"
        description="Monitor company synchronization, source lifecycle and background workers. Configure scraping times within each company."
      />
      <nav className="adm-view-tabs" aria-label="Synchronization views">
        {["Overview", "Queue", "Running", "History", "Failed", "Workers"].map(
          (t) => (
            <Button
              key={t}
              type="button"
              variant="ghost"
              data-active={tab === t || undefined}
              aria-current={tab === t ? "page" : undefined}
              onClick={() => choose(t)}
            >
              {t}
            </Button>
          ),
        )}
      </nav>
      {error && <p role="alert">{error}</p>}
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      {!data ? (
        <p>Loading synchronization…</p>
      ) : (
        <>
          {tab === "Overview" && !detail && (
            <SectionCard title="Company synchronization monitoring">
              <dl className="adm-summary-facts">
                {(
                  [
                    ["Automatic boards", "automatic_boards"],
                    ["Active workers", "active_workers"],
                    ["Pending tasks", "pending"],
                    ["Failed today", "failed_today"],
                  ] as const
                ).map(([title, key]) => (
                  <div key={key}>
                    <dt>{title}</dt>
                    <dd>
                      {data.stats[key] == null
                        ? "—"
                        : Number(data.stats[key]).toLocaleString()}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="adm-detail-disclosure">
                <RecordDetails
                  title="Synchronization statistics"
                  data={data.stats}
                />
              </div>
              <p>
                Open a company’s Synchronization tab to configure daily times or
                request Sync Now.
              </p>
              <Link to="/admin/companies">Manage company schedules</Link>
            </SectionCard>
          )}
          {tab === "Overview" && !detail && <ScanScheduleSettings />}
          {tab === "Overview" && !detail && <AutoPublishSettings />}
          {params.get("board") && (
            <BoardSyncSettings id={params.get("board")!} />
          )}
          {tab === "Workers" && (
            <SectionCard title="Worker health">
              {data.workers.length === 0 ? (
                <EmptyState
                  title="No workers registered"
                  description="Start the independent synchronization worker using the documented worker command."
                />
              ) : (
                <div className="cmp-table-wrap">
                  <Table containerClassName="contents" className="cmp-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Worker</TableHead>
                        <TableHead>Kind</TableHead>
                        <TableHead>Health</TableHead>
                        <TableHead>Heartbeat</TableHead>
                        <TableHead>Active</TableHead>

                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.workers.map((w: Row) => (
                        <TableRow key={w.id}>
                          <TableCell>{w.id}</TableCell>
                          <TableCell>{w.kind}</TableCell>
                          <TableCell>
                            {w.healthy
                              ? "Healthy"
                              : w.stopped_at
                                ? "Stopped"
                                : "Stale"}
                          </TableCell>
                          <TableCell>{stamp(w.heartbeat_at)}</TableCell>
                          <TableCell>{w.active_tasks}</TableCell>

                          <TableCell>
                            <RecordDetails
                              title={String(w.name ?? w.id ?? "Record")}
                              data={w}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </SectionCard>
          )}
          {tab !== "Workers" && !detail && (
            <SectionCard
              className="adm-desktop-list"
              title="Synchronization tasks"
              action={
                <span className="adm-list-result">
                  {data.total.toLocaleString()} matching tasks
                </span>
              }
            >
              <div className="adm-list-toolbar">
                <form
                  className="adm-list-search"
                  role="search"
                  key={params.get("company") ?? ""}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = new URLSearchParams(params);
                    p.set("tab", tab);
                    const company = String(
                      new FormData(e.currentTarget).get("company") ?? "",
                    ).trim();
                    if (company) p.set("company", company);
                    else p.delete("company");
                    p.delete("page");
                    setParams(p);
                  }}
                >
                  <div>
                    <Label
                      className="adm-sr-only"
                      htmlFor="sync-company-search"
                    >
                      Company name
                    </Label>
                    <Search size={17} aria-hidden="true" />
                    <Input
                      id="sync-company-search"
                      name="company"
                      type="search"
                      maxLength={200}
                      defaultValue={params.get("company") ?? ""}
                      placeholder="Search by company name…"
                    />
                  </div>
                  <Button type="submit" variant="outline">
                    Apply filters
                  </Button>
                </form>
                <div className="adm-table-actions flex flex-wrap items-center gap-3">
                  <FilterDrawer
                    title="Filter synchronization tasks"
                    params={params}
                    count={
                      [
                        "provider",
                        "status",
                        "trigger_type",
                        "from",
                        "to",
                        "priority",
                        "snapshot_complete",
                      ].filter((key) => params.has(key)).length
                    }
                    onApply={(form) => {
                      const p = new URLSearchParams(params);
                      p.set("tab", tab);
                      for (const key of [
                        "provider",
                        "status",
                        "trigger_type",
                        "from",
                        "to",
                        "priority",
                        "snapshot_complete",
                      ]) {
                        const value = String(form.get(key) ?? "").trim();
                        if (value) p.set(key, value);
                        else p.delete(key);
                      }
                      p.delete("page");
                      setParams(p);
                    }}
                  >
                    {(values) => (
                      <fieldset className="adm-filter-section">
                        <legend>Task filters</legend>
                        <Label>
                          Provider
                          <SelectField
                            aria-label="Provider"
                            name="provider"
                            defaultValue={values.get("provider") || ""}
                          >
                            <SelectOption value="">All providers</SelectOption>
                            {atsProviderIds.map((p) => (
                              <SelectOption key={p}>{p}</SelectOption>
                            ))}
                          </SelectField>
                        </Label>
                        <Label>
                          Status
                          <SelectField
                            aria-label="Status"
                            name="status"
                            defaultValue={values.get("status") || ""}
                          >
                            <SelectOption value="">All statuses</SelectOption>
                            {[
                              "pending",
                              "running",
                              "retry",
                              "completed",
                              "partial",
                              "failed",
                              "cancelled",
                              "skipped",
                            ].map((p) => (
                              <SelectOption key={p}>{p}</SelectOption>
                            ))}
                          </SelectField>
                        </Label>
                        <Label>
                          Trigger
                          <SelectField
                            aria-label="Trigger"
                            name="trigger_type"
                            defaultValue={values.get("trigger_type") || ""}
                          >
                            <SelectOption value="">All triggers</SelectOption>
                            <SelectOption>scheduled</SelectOption>
                            <SelectOption>manual_sync</SelectOption>
                          </SelectField>
                        </Label>
                        <div className="adm-date-pair">
                          <Label>
                            Scheduled from (UTC)
                            <Input
                              type="date"
                              name="from"
                              defaultValue={values.get("from") ?? ""}
                            />
                          </Label>
                          <Label>
                            Scheduled through (UTC)
                            <Input
                              type="date"
                              name="to"
                              defaultValue={values.get("to") ?? ""}
                            />
                          </Label>
                        </div>
                        <Label>
                          Priority
                          <Input
                            type="number"
                            name="priority"
                            min={0}
                            max={100}
                            defaultValue={values.get("priority") ?? ""}
                          />
                        </Label>
                        <Label>
                          Snapshot
                          <SelectField
                            aria-label="Snapshot"
                            name="snapshot_complete"
                            defaultValue={values.get("snapshot_complete") ?? ""}
                          >
                            <SelectOption value="">All snapshots</SelectOption>
                            <SelectOption value="true">Complete</SelectOption>
                            <SelectOption value="false">
                              Incomplete
                            </SelectOption>
                          </SelectField>
                        </Label>
                      </fieldset>
                    )}
                  </FilterDrawer>
                </div>
              </div>
              <ActiveFilters
                items={[
                  ...(params.get("company")
                    ? [
                        {
                          key: "company",
                          label: "Company",
                          value: params.get("company")!,
                        },
                      ]
                    : []),
                  ...(params.get("provider")
                    ? [
                        {
                          key: "provider",
                          label: "Provider",
                          value: params.get("provider")!,
                        },
                      ]
                    : []),
                  ...(params.get("status")
                    ? [
                        {
                          key: "status",
                          label: "Status",
                          value: params.get("status")!,
                        },
                      ]
                    : []),
                  ...(params.get("trigger_type")
                    ? [
                        {
                          key: "trigger_type",
                          label: "Trigger",
                          value: params.get("trigger_type")!,
                        },
                      ]
                    : []),
                  ...(params.get("from")
                    ? [
                        {
                          key: "from",
                          label: "Scheduled from",
                          value: params.get("from")!,
                        },
                      ]
                    : []),
                  ...(params.get("to")
                    ? [
                        {
                          key: "to",
                          label: "Scheduled through",
                          value: params.get("to")!,
                        },
                      ]
                    : []),
                  ...(params.get("priority")
                    ? [
                        {
                          key: "priority",
                          label: "Priority",
                          value: params.get("priority")!,
                        },
                      ]
                    : []),
                  ...(params.get("snapshot_complete")
                    ? [
                        {
                          key: "snapshot_complete",
                          label: "Snapshot",
                          value:
                            params.get("snapshot_complete") === "true"
                              ? "Complete"
                              : "Incomplete",
                        },
                      ]
                    : []),
                ]}
                onRemove={(key) => {
                  const p = new URLSearchParams(params);
                  p.set("tab", tab);
                  p.delete(key);
                  p.delete("page");
                  setParams(p);
                }}
                onClear={() => setParams(new URLSearchParams({ tab }))}
              />
              <div className="cmp-table-wrap">
                <Table containerClassName="contents" className="cmp-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Board / Company</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Scheduled</TableHead>

                      <TableHead>New / Updated / Unchanged</TableHead>

                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.runs.map((r: Row) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <Link to={"/admin/companies/" + r.company_id}>
                            {r.company_name}
                          </Link>
                          <br />
                          {r.board_name} · {r.provider}
                        </TableCell>
                        <TableCell>
                          {r.status}
                          {r.status === "completed" && (
                            <small>
                              {r.snapshot_complete && r.identity_complete
                                ? "Complete snapshot"
                                : "Incomplete snapshot"}
                            </small>
                          )}
                          {r.anomaly && !r.anomaly_approved_at && (
                            <p>Closure review required</p>
                          )}
                        </TableCell>
                        <TableCell>{stamp(r.scheduled_at)}</TableCell>

                        <TableCell>
                          {r.new_jobs} / {r.updated_jobs} / {r.unchanged_jobs}
                          <br />
                        </TableCell>

                        <TableCell>
                          <Button
                            variant="outline"
                            onClick={async () => {
                              try {
                                setDetail(
                                  await companyRequest(
                                    "/api/admin/sync/" + r.id,
                                  ),
                                );
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >
                            Details
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {!data.total && <p>No synchronization tasks yet.</p>}
              <nav
                className="cmp-pagination"
                aria-label="Synchronization pages"
              >
                <p>
                  {data.total
                    ? `${((data.page - 1) * 25 + 1).toLocaleString()}–${Math.min(data.page * 25, data.total).toLocaleString()} of ${data.total.toLocaleString()} matching tasks`
                    : "0 matching tasks"}
                </p>
                <div>
                  <Button
                    variant="outline"
                    disabled={data.page <= 1}
                    onClick={() => {
                      const p = new URLSearchParams(params);
                      p.set("page", String(data.page - 1));
                      setParams(p);
                    }}
                  >
                    Previous
                  </Button>
                  <span>
                    Page {data.page} of{" "}
                    {Math.max(1, Math.ceil(data.total / 25))}
                  </span>
                  <Button
                    variant="outline"
                    disabled={data.page * 25 >= data.total}
                    onClick={() => {
                      const p = new URLSearchParams(params);
                      p.set("page", String(data.page + 1));
                      setParams(p);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </nav>
            </SectionCard>
          )}
          {detail && (
            <SectionCard title="Task details">
              <div className="cmp-actions sync-detail-controls">
                {["pending", "running", "retry"].includes(detail.run.status) ? (
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() => action(detail.run.id, "cancel")}
                  >
                    Cancel task
                  </Button>
                ) : (
                  ["failed", "partial", "cancelled", "skipped"].includes(
                    detail.run.status,
                  ) && (
                    <Button
                      disabled={busy}
                      onClick={() => action(detail.run.id, "retry")}
                    >
                      Retry
                    </Button>
                  )
                )}
                <Link to={"/admin/sync?board=" + detail.run.board_id}>
                  Board settings
                </Link>
                {["pending", "retry"].includes(detail.run.status) && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void action(
                        detail.run.id,
                        "priority",
                        Number(
                          new FormData(event.currentTarget).get("priority"),
                        ),
                      );
                    }}
                  >
                    <Label>
                      Task priority
                      <Input
                        aria-label={"Priority for " + detail.run.board_name}
                        type="number"
                        name="priority"
                        min={0}
                        max={100}
                        defaultValue={detail.run.priority}
                      />
                    </Label>
                    <Button disabled={busy} variant="outline">
                      Update priority
                    </Button>
                  </form>
                )}
              </div>
              <Button variant="outline" onClick={() => setDetail(null)}>
                Close details
              </Button>
              <dl className="cmp-facts">
                {Object.entries(detail.run)
                  .filter(([key]) => !["warnings"].includes(key))
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k.replaceAll("_", " ")}</dt>
                      <dd className="wrap-anywhere">
                        {v == null ? "—" : String(v)}
                      </dd>
                    </div>
                  ))}
              </dl>
              <h3>Warnings</h3>
              {detail.run.warnings.length ? (
                detail.run.warnings.map((warning: string, index: number) => (
                  <p key={index}>{warning}</p>
                ))
              ) : (
                <p>No warnings.</p>
              )}
              <Link
                to={"/admin/companies/" + detail.run.company_id + "?tab=ats"}
              >
                Company ATS configuration
              </Link>
              {detail.run.ingestion_run_id && (
                <Link to="/admin/jobs?tab=ingestions">
                  View ingestion history
                </Link>
              )}
              {detail.run.anomaly && !detail.run.anomaly_approved_at && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action(
                      detail.run.id,
                      "approve",
                      String(new FormData(e.currentTarget).get("reason")),
                    );
                  }}
                >
                  <p>
                    Approve only the missing cohort from this complete snapshot.
                    A subsequent complete snapshot must still meet the
                    missing-count and elapsed-time thresholds. Approval expires
                    in 24 hours.
                  </p>
                  <Label>
                    Review reason
                    <Input
                      name="reason"
                      required
                      minLength={10}
                      maxLength={1000}
                    />
                  </Label>
                  <Button disabled={busy}>Approve closure cohort</Button>
                </form>
              )}
              <h3>Operational events</h3>
              {detail.events.map((event: Row, i: number) => (
                <p key={i}>
                  {stamp(event.created_at)} · {event.event} {event.code}
                </p>
              ))}
            </SectionCard>
          )}
        </>
      )}
    </>
  );
}
