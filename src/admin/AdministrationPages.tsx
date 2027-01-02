import { LiveSearchForm } from "@/admin/components/LiveSearchForm";
import {
  DataTable,
  type ColumnKind,
  type DataColumn,
} from "./components/DataTable";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ActiveFilters, FilterDrawer } from "./components/FilterDrawer";
import {
  AdminPageHeader,
  SectionCard,
  ErrorState,
  StatusBadge,
} from "./components/Page";
import { companyRequest, useCompanyResource } from "./companies/api";
import { useAdminUser } from "./session";
import { adminDefaults } from "../shared/admin";
import {
  customerWorkplaceDetails,
  type CustomerExperienceLevel,
  type CustomerWorkplaceType,
} from "../shared/customer";
import {
  EXPERIENCE_OPTIONS,
  experienceBandFromLevel,
} from "../lib/customer/experience";
import { atsProviderIds } from "../shared/ats";
import "./synchronization.css";
import { RecordDetails } from "./components/RecordDetails";
import { FreeTrialSettings } from "./FreeTrialSettings";
type Row = Record<string, any>;
const label = (key: string) => key.replaceAll("_", " "),
  time = (value: unknown) =>
    value ? new Date(String(value)).toLocaleString() : "Unknown";
/** Sign-up answers in the words the customer saw on the questions. */
function withSignUpAnswers(row: Row): Row {
  if (row.role === "admin") return row;
  const { id, name, email, answers, ...account } = row;
  const workplaces: CustomerWorkplaceType[] = answers?.workplace_types ?? [],
    level: CustomerExperienceLevel | undefined = answers?.experience_level,
    band = experienceBandFromLevel(level);
  return {
    id,
    name,
    email,
    work_type:
      workplaces
        .map((value) =>
          value === "onsite" ? "Office" : customerWorkplaceDetails[value].label,
        )
        .join(", ") || "Not answered",
    job_role: answers?.open_to_any_role
      ? "Any role"
      : answers?.roles?.join(", ") || "Not answered",
    // "open" is also what an account has before the question is answered.
    experience:
      EXPERIENCE_OPTIONS.find((option) => option.value === band)?.label ??
      (workplaces.length ? "Any level" : "Not answered"),
    ...account,
  };
}
function RecordsTable({
  rows,
  columns,
  show,
  action,
}: {
  rows: Row[];
  columns: string[];
  /** The exact columns to show, when the usual five are not enough. */
  show?: string[];
  action?: (row: Row) => ReactNode;
}) {
  const preferred = columns.includes("email")
    ? ["name", "email", "role", "banned", "active_sessions"]
    : columns.includes("actor_name")
      ? ["created_at", "actor_name", "action", "entity_type", "outcome"]
      : columns.includes("success_rate")
        ? ["provider", "region", "configured", "success_rate", "failures"]
        : columns.includes("oldest_pending_seconds")
          ? ["kind", "pending", "running", "retrying", "failed"]
          : columns.includes("heartbeat_at")
            ? ["id", "kind", "status", "heartbeat_at", "active_tasks"]
            : columns.includes("stale")
              ? [
                  "company_name",
                  "board_name",
                  "provider",
                  "last_success_at",
                  "stale",
                ]
              : columns.includes("severity")
                ? ["severity", "status", "type", "message", "last_detected_at"]
                : columns;
  const visibleColumns =
    show ?? preferred.filter((key) => columns.includes(key)).slice(0, 5);
  const kindOf = (column: string): ColumnKind => {
    const sample = rows.find((row) => row[column] != null)?.[column];
    if (column.endsWith("_at")) return "date";
    if (column === "message") return "longText";
    if (column === "email" || column === "id" || column.endsWith("_name"))
      return "identifier";
    if (typeof sample === "number") return "number";
    if (
      typeof sample === "boolean" ||
      [
        "status",
        "role",
        "severity",
        "outcome",
        "kind",
        "provider",
        "work_type",
        "experience",
      ].includes(column)
    )
      return "status";
    return "text";
  };
  const tableColumns: DataColumn<Row>[] = [
    ...visibleColumns.map((column): DataColumn<Row> => ({
      id: column,
      header:
        column === "action"
          ? "Event"
          : column === "banned"
            ? "Suspended"
            : label(column),
      kind: kindOf(column),
      cell: (row) =>
        row[column] == null
          ? "—"
          : typeof row[column] === "boolean"
            ? row[column]
              ? "Yes"
              : "No"
            : column.endsWith("_at")
              ? time(row[column])
              : typeof row[column] === "object"
                ? "See details"
                : String(row[column]),
    })),
    {
      id: "__action",
      header: "Action",
      kind: "actions",
      actions: show ? 3 : 2,
      cell: (row) =>
        action ? (
          action(row)
        ) : (
          <RecordDetails
            title={String(
              row.name ??
                row.company_name ??
                row.provider ??
                row.kind ??
                row.id ??
                "Record",
            )}
            data={row}
          />
        ),
    },
  ];
  return (
    <DataTable
      label={"Records: " + visibleColumns.join(", ")}
      columns={tableColumns}
      rows={rows}
      rowKey={(row, index) => String(row.id ?? index)}
      empty={<p>No records match.</p>}
    />
  );
}
function Facts({ data }: { data: Row }) {
  return (
    <dl className="cmp-facts">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{label(key)}</dt>
          <dd>
            {value == null
              ? "Unknown"
              : typeof value === "boolean"
                ? value
                  ? "Yes"
                  : "No"
                : typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Paginator({
  page,
  total,
  size,
  change,
}: {
  page: number;
  total: number;
  size: number;
  change: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <nav className="cmp-pagination" aria-label="Administrative pages">
      <p>
        {total
          ? `${((page - 1) * size + 1).toLocaleString()}–${Math.min(page * size, total).toLocaleString()} of ${total.toLocaleString()} records`
          : "0 records"}
      </p>
      <div>
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          Previous
        </Button>
        <span>
          Page {page} of {pages}
        </span>
        <Button
          variant="outline"
          disabled={page * size >= total}
          onClick={() => change(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
export function UsersPage() {
  const [params, setParams] = useSearchParams(),
    // Customers and administrators are separate views; default is customers.
    roleView = params.get("role") === "admin" ? "admin" : "user",
    query = new URLSearchParams(params),
    resource = useCompanyResource<Row>(
      "/api/admin/users?" + (query.set("role", roleView), query),
      { keepPreviousData: true },
    ),
    [detail, setDetail] = useState<Row | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function act(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await companyRequest("/api/admin/users/" + detail!.id + "/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: form.get("action"),
          reason: form.get("reason"),
        }),
      });
      setDetail(await companyRequest("/api/admin/users/" + detail!.id));
      setMessage("Account action saved.");
      resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AdminPageHeader
        title="Users"
        description="Customer accounts and the administrators who can sign in to this panel."
      />
      {!detail && (
        <nav className="job-views" aria-label="Account type">
          {(
            [
              ["user", "Customers"],
              ["admin", "Administrators"],
            ] as const
          ).map(([role, text]) => (
            <Link
              key={role}
              to={role === "user" ? "/admin/users" : "/admin/users?role=admin"}
              aria-current={roleView === role ? "page" : undefined}
            >
              {text}
            </Link>
          ))}
        </nav>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      {!detail && (
        <SectionCard
          className="adm-desktop-list"
          title={roleView === "admin" ? "Administrators" : "Customers"}
          action={
            <span className="adm-list-result">
              {resource.loading
                ? "Loading accounts…"
                : resource.data
                  ? resource.data.total.toLocaleString() + " matching accounts"
                  : "Accounts unavailable"}
            </span>
          }
        >
          <div className="adm-list-toolbar">
            <LiveSearchForm
              inputId="user-search"
              label="Search name or email"
              placeholder="Search name or email…"
              value={params.get("q") ?? ""}
              onSearch={(q) => {
                const next = new URLSearchParams(params);
                if (q) next.set("q", q);
                else next.delete("q");
                next.delete("page");
                setParams(next, { replace: true });
              }}
            />
            <div className="adm-table-actions flex flex-wrap items-center gap-3">
              <FilterDrawer
                title="Filter accounts"
                params={params}
                count={
                  ["status", "verified"].filter((key) => params.has(key)).length
                }
                onApply={(form) => {
                  const next = new URLSearchParams(params);
                  for (const key of ["status", "verified"]) {
                    const value = String(form.get(key) ?? "").trim();
                    if (value) next.set(key, value);
                    else next.delete(key);
                  }
                  next.delete("page");
                  setParams(next);
                }}
              >
                {(values) => (
                  <fieldset className="adm-filter-section">
                    <legend>Account details</legend>
                    <Label>
                      Account status
                      <SelectField
                        aria-label="Account status"
                        name="status"
                        defaultValue={values.get("status") ?? ""}
                      >
                        <SelectOption value="">All accounts</SelectOption>
                        <SelectOption>active</SelectOption>
                        <SelectOption>suspended</SelectOption>
                      </SelectField>
                    </Label>
                    <Label>
                      Verification
                      <SelectField
                        aria-label="Verification"
                        name="verified"
                        defaultValue={values.get("verified") ?? ""}
                      >
                        <SelectOption value="">
                          All verification states
                        </SelectOption>
                        <SelectOption value="true">Verified</SelectOption>
                        <SelectOption value="false">Unverified</SelectOption>
                      </SelectField>
                    </Label>
                  </fieldset>
                )}
              </FilterDrawer>
            </div>
          </div>
          <ActiveFilters
            items={[
              ...(params.get("q")
                ? [{ key: "q", label: "Search", value: params.get("q")! }]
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
              ...(params.get("verified")
                ? [
                    {
                      key: "verified",
                      label: "Verification",
                      value:
                        params.get("verified") === "true"
                          ? "Verified"
                          : "Unverified",
                    },
                  ]
                : []),
            ]}
            onRemove={(key) => {
              const next = new URLSearchParams(params);
              next.delete(key);
              next.delete("page");
              setParams(next);
            }}
            onClear={() =>
              setParams(
                new URLSearchParams(
                  roleView === "admin" ? { role: "admin" } : {},
                ),
              )
            }
          />
          {resource.data ? (
            <>
              <RecordsTable
                action={(row: Row) => (
                  <Button
                    aria-label={
                      (row.role === "admin" ? "View " : "Manage ") + row.email
                    }
                    key={row.id}
                    variant="outline"
                    onClick={async () => {
                      setError("");
                      try {
                        setDetail(
                          await companyRequest("/api/admin/users/" + row.id),
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    {row.role === "admin" ? "View" : "Manage"}
                  </Button>
                )}
                rows={resource.data.items.map(withSignUpAnswers)}
                show={
                  roleView === "admin"
                    ? undefined
                    : ["name", "email", "work_type", "job_role", "experience"]
                }
                columns={[
                  "name",
                  "email",
                  "role",
                  "created_at",
                  "verified",
                  "banned",
                  "active_sessions",
                ]}
              />

              <Paginator
                page={resource.data.page}
                size={25}
                total={resource.data.total}
                change={(page) => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(page));
                  setParams(next);
                }}
              />
            </>
          ) : (
            <p>Loading accounts…</p>
          )}
        </SectionCard>
      )}
      {detail && (
        <SectionCard title="Account details">
          <Button variant="outline" onClick={() => setDetail(null)}>
            Close account details
          </Button>
          <Facts data={withSignUpAnswers(detail)} />
          {detail.role === "admin" ? (
            <p>
              This is an administrator account. It can’t be suspended or signed
              out from this page. Administrator access is changed with the
              trusted operator procedure.
            </p>
          ) : (
            <form className="cmp-filters" onSubmit={act}>
              <Label>
                Account action
                <SelectField name="action">
                  <SelectOption value="revoke_sessions">
                    Revoke active sessions
                  </SelectOption>
                  <SelectOption value="suspend">Suspend account</SelectOption>
                  <SelectOption value="restore">Restore account</SelectOption>
                </SelectField>
              </Label>
              <Label>
                Reason
                <Input name="reason" required minLength={3} maxLength={1000} />
              </Label>
              <Button disabled={busy}>Apply account action</Button>
            </form>
          )}
        </SectionCard>
      )}
    </>
  );
}
export function AuditLogsPage() {
  const [params, setParams] = useSearchParams(),
    resource = useCompanyResource<Row>("/api/admin/audit-logs?" + params, {
      keepPreviousData: true,
    }),
    [selected, setSelected] = useState<Row | null>(null);
  return (
    <>
      <AdminPageHeader
        title="Audit Logs"
        description="Protected append-only administrator and system activity."
      />
      {!selected && (
        <SectionCard
          className="adm-desktop-list"
          title="Audit history"
          action={
            <span className="adm-list-result">
              {resource.loading
                ? "Loading audit logs…"
                : resource.data
                  ? resource.data.total.toLocaleString() + " matching events"
                  : "Audit logs unavailable"}
            </span>
          }
        >
          <div className="adm-list-toolbar">
            <LiveSearchForm
              inputId="audit-search"
              label="Search action, actor or reason"
              placeholder="Search action, actor or reason…"
              value={params.get("q") ?? ""}
              onSearch={(q) => {
                const next = new URLSearchParams(params);
                if (q) next.set("q", q);
                else next.delete("q");
                next.delete("page");
                setParams(next, { replace: true });
              }}
            />
            <div className="adm-table-actions flex flex-wrap items-center gap-3">
              <FilterDrawer
                title="Filter audit logs"
                params={params}
                count={
                  ["actor_type", "entity_type", "outcome", "from", "to"].filter(
                    (key) => params.has(key),
                  ).length
                }
                onApply={(form) => {
                  const next = new URLSearchParams(params);
                  for (const key of [
                    "actor_type",
                    "entity_type",
                    "outcome",
                    "from",
                    "to",
                  ]) {
                    const value = String(form.get(key) ?? "").trim();
                    if (value) next.set(key, value);
                    else next.delete(key);
                  }
                  next.delete("page");
                  setParams(next);
                }}
              >
                {(values) => (
                  <fieldset className="adm-filter-section">
                    <legend>Event details</legend>
                    <Label>
                      Actor type
                      <SelectField
                        aria-label="Actor type"
                        name="actor_type"
                        defaultValue={values.get("actor_type") ?? ""}
                      >
                        <SelectOption value="">All actors</SelectOption>
                        <SelectOption value="administrator">
                          Administrator
                        </SelectOption>
                        <SelectOption value="system">
                          System worker
                        </SelectOption>
                        <SelectOption value="ingestion">Ingestion</SelectOption>
                      </SelectField>
                    </Label>
                    <Label>
                      Entity type
                      <Input
                        name="entity_type"
                        maxLength={100}
                        defaultValue={values.get("entity_type") ?? ""}
                      />
                    </Label>
                    <Label>
                      Outcome
                      <SelectField
                        aria-label="Outcome"
                        name="outcome"
                        defaultValue={values.get("outcome") ?? ""}
                      >
                        <SelectOption value="">All outcomes</SelectOption>
                        <SelectOption>success</SelectOption>
                        <SelectOption>denied</SelectOption>
                        <SelectOption>failure</SelectOption>
                      </SelectField>
                    </Label>
                    <div className="adm-date-pair">
                      <Label>
                        From (UTC)
                        <Input
                          type="date"
                          name="from"
                          defaultValue={values.get("from") ?? ""}
                        />
                      </Label>
                      <Label>
                        Through (UTC)
                        <Input
                          type="date"
                          name="to"
                          defaultValue={values.get("to") ?? ""}
                        />
                      </Label>
                    </div>
                  </fieldset>
                )}
              </FilterDrawer>
            </div>
          </div>
          <ActiveFilters
            items={[
              ...(params.get("q")
                ? [{ key: "q", label: "Search", value: params.get("q")! }]
                : []),
              ...(params.get("actor_type")
                ? [
                    {
                      key: "actor_type",
                      label: "Actor type",
                      value: params.get("actor_type")!,
                    },
                  ]
                : []),
              ...(params.get("entity_type")
                ? [
                    {
                      key: "entity_type",
                      label: "Entity type",
                      value: params.get("entity_type")!,
                    },
                  ]
                : []),
              ...(params.get("outcome")
                ? [
                    {
                      key: "outcome",
                      label: "Outcome",
                      value: params.get("outcome")!,
                    },
                  ]
                : []),
              ...(params.get("from")
                ? [
                    {
                      key: "from",
                      label: "From (UTC)",
                      value: params.get("from")!,
                    },
                  ]
                : []),
              ...(params.get("to")
                ? [
                    {
                      key: "to",
                      label: "Through (UTC)",
                      value: params.get("to")!,
                    },
                  ]
                : []),
            ]}
            onRemove={(key) => {
              const next = new URLSearchParams(params);
              next.delete(key);
              next.delete("page");
              setParams(next);
            }}
            onClear={() => setParams(new URLSearchParams())}
          />
          {resource.error && (
            <ErrorState
              description={resource.error.message}
              onRetry={resource.reload}
            />
          )}{" "}
          {resource.data ? (
            <>
              <RecordsTable
                action={(row: Row) => (
                  <Button
                    aria-label={"Inspect " + row.action}
                    variant="outline"
                    key={row.id}
                    onClick={() => setSelected(row)}
                  >
                    Details
                  </Button>
                )}
                rows={resource.data.items}
                columns={[
                  "created_at",
                  "actor_name",
                  "actor_type",
                  "action",
                  "entity_type",
                  "entity_id",
                  "outcome",
                  "reason",
                  "correlation_id",
                ]}
              />

              <Paginator
                page={resource.data.page}
                total={resource.data.total}
                size={50}
                change={(page) => {
                  const next = new URLSearchParams(params);
                  next.set("page", String(page));
                  setParams(next);
                }}
              />
            </>
          ) : (
            <p>Loading audit logs…</p>
          )}
        </SectionCard>
      )}
      {selected && (
        <SectionCard title="Audit event details">
          <Button variant="outline" onClick={() => setSelected(null)}>
            Close audit event
          </Button>
          <Facts data={selected} />
        </SectionCard>
      )}
    </>
  );
}
export function AdministrationSettings() {
  const user = useAdminUser(),
    resource = useCompanyResource<Row>("/api/admin/settings"),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget),
      input: Row = { version: resource.data!.version };
    for (const [key, value] of Object.entries(adminDefaults))
      input[key] =
        typeof value === "number" ? Number(form.get(key)) : form.get(key);
    try {
      await companyRequest("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      resource.reload();
      setMessage(
        "Platform settings saved. Changes apply on subsequent worker cycles.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const groups: Record<string, string[]> = {
    General: ["application_name"],
    "Bulk imports": ["csv_max_bytes", "csv_max_rows", "upload_ttl_hours"],
    Monitoring: [
      "monitor_poll_seconds",
      "worker_warning_seconds",
      "worker_unavailable_seconds",
      "scheduler_warning_seconds",
      "queue_warning_seconds",
      "board_failure_threshold",
      "stale_interval_multiplier",
      "alert_cooldown_seconds",
      "provider_failure_percent",
      "provider_min_boards",
      "quality_blocking_percent",
    ],
    "Data retention": ["artifact_retention_days", "alert_retention_days"],
    Notifications: ["notifications"],
  };
  return (
    <>
      <AdminPageHeader
        title="Settings"
        description="Validated platform configuration with secrets kept in protected runtime environments."
      />
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      <FreeTrialSettings />
      <SectionCard title="Fetch methods and synchronization">
        <div className="cmp-actions">
          <Button variant="outline" asChild>
            <Link to="/admin/integrations">Manage fetch methods</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/admin/sync?tab=Settings">Synchronization settings</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/admin/monitoring">Monitoring and alerts</Link>
          </Button>
        </div>
        <p>
          Synchronization intervals, request limits, retries, publication and
          queue retention use the existing synchronization settings. Runtime
          credentials and pool capacity require environment/worker restart;
          database settings apply on later cycles.
        </p>
      </SectionCard>
      <SectionCard title="Authorized data exports">
        <div className="cmp-actions">
          <Button variant="outline" asChild>
            <a href="/api/admin/exports/companies" download>
              Export companies
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/api/admin/exports/boards" download>
              Export ATS boards
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/api/admin/exports/synchronization" download>
              Export failed synchronizations
            </a>
          </Button>
          <Button
            variant="outline"
            className="h-auto max-w-full whitespace-normal"
            asChild
          >
            <a href="/api/admin/exports/quality" download>
              Export jobs requiring quality review
            </a>
          </Button>
        </div>
      </SectionCard>
      {resource.data && (
        <form
          className="adm-settings-form"
          onSubmit={save}
          key={resource.data.version}
        >
          {Object.entries(groups).map(([group, keys]) => (
            <SectionCard key={group} title={group}>
              <div className="cmp-filters">
                {keys.map((key) => (
                  <Label key={key}>
                    {label(key)}
                    {key === "notifications" ? (
                      <SelectField
                        name={key}
                        defaultValue={resource.data!.configuration[key]}
                      >
                        <SelectOption value="in_app">
                          In-app operational alerts
                        </SelectOption>
                      </SelectField>
                    ) : (
                      <Input
                        name={key}
                        required
                        type={
                          typeof (adminDefaults as Row)[key] === "number"
                            ? "number"
                            : "text"
                        }
                        defaultValue={resource.data!.configuration[key]}
                      />
                    )}
                  </Label>
                ))}
              </div>
            </SectionCard>
          ))}
          <Button disabled={busy}>Save platform settings</Button>
        </form>
      )}
      <section id="account" tabIndex={-1}>
        <SectionCard
          title="Account settings"
          action={
            <StatusBadge tone="success">Verified administrator</StatusBadge>
          }
        >
          <dl className="adm-account-facts">
            <div>
              <dt>Name</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt>Email address</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Current role</dt>
              <dd>{user.role}</dd>
            </div>
          </dl>
          <Link className="adm-text-link" to="/account/change-password">
            Change password
          </Link>
        </SectionCard>
      </section>
    </>
  );
}
const monitoringFilterLabels: Record<string, string> = {
  from: "From (UTC)",
  to: "Through (UTC)",
  task_type: "Task type",
  company_id: "Company ID",
  board_id: "ATS board ID",
  source_provider: "Provider",
  job_category_id: "Category ID",
  normalization_status: "Normalization status",
  severity: "Severity",
  status: "Alert status",
};
export function MonitoringPage() {
  const [params, setParams] = useSearchParams(),
    tab = params.get("tab") ?? "Overview",
    resource = useCompanyResource<Row>("/api/admin/monitoring?" + params),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<Row | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => resource.reload(), 15000);
    return () => clearInterval(timer);
  }, [resource.reload]);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      await companyRequest("/api/admin/monitoring/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function alert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await companyRequest("/api/admin/monitoring/alerts/" + selected!.id, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: form.get("action"),
          note: form.get("note"),
          version: selected!.version,
        }),
      });
      resource.reload();
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const data = resource.data;
  const monitoringFilters = Object.entries(monitoringFilterLabels).flatMap(
    ([key, label]) =>
      params.get(key) ? [{ key, label, value: params.get(key)! }] : [],
  );
  let content: ReactNode = null;
  if (data) {
    if (tab === "Overview")
      content = (
        <>
          <SectionCard title="System health">
            <StatusBadge
              tone={data.overall === "healthy" ? "success" : "neutral"}
            >
              {data.overall}
            </StatusBadge>
            <p>
              Last monitoring update: {time(data.sampled_at)}
              {data.stale ? " · Monitoring information is stale" : ""}
            </p>
            {data.message && <p>{data.message}</p>}
            <Facts
              data={{
                database: data.database?.status ?? "unknown",
                database_query_ms: data.database?.query_ms ?? null,
                scheduler: data.scheduler?.status ?? "unknown",
                active_alerts: data.active_alert_conditions ?? 0,
                last_successful_sync: data.last_success_at
                  ? time(data.last_success_at)
                  : "No successful run",
                active_workers:
                  data.workers?.filter(
                    (worker: Row) =>
                      worker.kind === "worker" && worker.status === "healthy",
                  ).length ?? 0,
                unavailable_workers:
                  data.workers?.filter(
                    (worker: Row) => worker.status === "unavailable",
                  ).length ?? 0,
                overdue_boards:
                  data.board_counts?.overdue ??
                  data.boards?.filter((board: Row) => board.stale).length ??
                  0,
              }}
            />
            <p>
              Acknowledging an alert does not change the underlying system
              health. The independent worker health command detects database
              outages even when alerts cannot be persisted.
            </p>
          </SectionCard>
          <SectionCard title="Queue summary">
            <RecordsTable
              rows={data.queue ?? []}
              columns={[
                "kind",
                "pending",
                "scheduled",
                "running",
                "retrying",
                "failed",
                "completed",
                "oldest_pending_seconds",
                "abandoned",
              ]}
            />
          </SectionCard>
        </>
      );
    else if (tab === "Providers")
      content = (
        <SectionCard title="ATS provider health">
          <RecordsTable
            rows={data.providers ?? []}
            columns={[
              "provider",
              "region",
              "configured",
              "enabled",
              "verified",
              "successes",
              "failures",
              "success_rate",
              "failing_boards",
              "timeouts",
              "rate_limits",
              "configuration_errors",
              "average_request_ms",
              "last_success_at",
              "last_failure_at",
            ]}
          />
          <p>
            One board failure does not establish provider-wide degradation.
            Missing timing measurements remain unknown.
          </p>
        </SectionCard>
      );
    else if (tab === "Queue")
      content = (
        <SectionCard title="Persistent queue">
          <RecordsTable
            rows={data.queue ?? []}
            columns={[
              "kind",
              "pending",
              "scheduled",
              "running",
              "retrying",
              "failed",
              "completed",
              "oldest_pending_seconds",
              "average_wait_seconds",
              "average_processing_seconds",
              "processed_last_hour",
              "abandoned",
            ]}
          />
          <Link to="/admin/sync?tab=Queue">Manage synchronization tasks</Link>
        </SectionCard>
      );
    else if (tab === "Workers")
      content = (
        <>
          <SectionCard title="Workers and scheduler">
            <RecordsTable
              rows={data.workers ?? []}
              columns={[
                "id",
                "kind",
                "status",
                "heartbeat_at",
                "uptime_seconds",
                "active_tasks",
                "completed",
                "failed",
                "configured_concurrency",
                "scheduler_last_at",
                "scheduler_duration_ms",
                "scheduler_next_at",
              ]}
            />
          </SectionCard>
          <SectionCard title="Scheduler">
            <Facts data={data.scheduler ?? { status: "unknown" }} />
          </SectionCard>
        </>
      );
    else if (tab === "Freshness")
      content = (
        <>
          <SectionCard title="Job freshness">
            <Facts data={data.freshness ?? { status: "unknown" }} />
            <p>
              Discovery uses first_seen_at; it is separate from employer
              publication, latest source observation, source content change and
              platform publication dates. Today uses Asia/Kolkata.
            </p>
          </SectionCard>
          <SectionCard title="Board freshness">
            {data.board_counts && (
              <p>
                {Number(data.board_counts.overdue).toLocaleString()} of{" "}
                {Number(data.board_counts.total).toLocaleString()} boards are
                overdue. Showing the {(data.boards ?? []).length} that have gone
                longest without a successful sync.
              </p>
            )}
            <RecordsTable
              rows={data.boards ?? []}
              columns={[
                "company_name",
                "board_name",
                "provider",
                "api_region",
                "sync_enabled",
                "daily_times",
                "timezone",
                "last_success_at",
                "last_complete_snapshot_at",
                "next_sync_at",
                "stale",
                "consecutive_failures",
              ]}
            />
          </SectionCard>
        </>
      );
    else if (tab === "Quality")
      content = (
        <>
          <SectionCard title="Data quality">
            <Facts data={data.quality?.summary ?? { status: "unknown" }} />
            <p>
              Optional missing salary, workplace or classification information
              is separated from blocking publication issues.
            </p>
            <Link to="/admin/jobs/review">Open job quality review</Link>
          </SectionCard>
          <SectionCard title="Quality breakdown">
            <RecordsTable
              rows={data.quality?.groups ?? []}
              columns={["group_key", "jobs", "needs_review", "blocking_jobs"]}
            />
          </SectionCard>
        </>
      );
    else if (tab === "Imports")
      content = (
        <SectionCard title="Bulk import health">
          <RecordsTable
            rows={data.imports ?? []}
            columns={["status", "batches", "failed_rows"]}
          />
          <Link to="/admin/companies/import/history">
            Open company import history
          </Link>
        </SectionCard>
      );
    else if (tab === "Alerts")
      content = (
        <SectionCard
          className="adm-desktop-list"
          title="Operational alerts"
          action={
            <span className="adm-list-result">
              {(data.alerts?.total ?? 0).toLocaleString()} alerts
            </span>
          }
        >
          <RecordsTable
            action={(row: Row) => (
              <Button
                aria-label={"Review " + row.type}
                key={row.id}
                variant="outline"
                onClick={() => setSelected(row)}
              >
                Review
              </Button>
            )}
            rows={data.alerts?.items ?? []}
            columns={[
              "severity",
              "status",
              "type",
              "message",
              "first_detected_at",
              "last_detected_at",
              "occurrences",
              "resolution_note",
            ]}
          />

          <Paginator
            page={data.alerts?.page ?? 1}
            total={data.alerts?.total ?? 0}
            size={50}
            change={(page) => {
              const next = new URLSearchParams(params);
              next.set("page", String(page));
              setParams(next);
            }}
          />
        </SectionCard>
      );
  }
  return (
    <>
      <AdminPageHeader
        title="Monitoring"
        description="Actual database, workers, queue, provider, freshness and quality observations."
        children={
          <Button variant="outline" disabled={busy} onClick={refresh}>
            Refresh monitoring
          </Button>
        }
      />
      <nav className="adm-view-tabs" aria-label="Monitoring views">
        {[
          "Overview",
          "Providers",
          "Queue",
          "Workers",
          "Freshness",
          "Quality",
          "Imports",
          "Alerts",
        ].map((value) => (
          <Button
            key={value}
            type="button"
            variant="ghost"
            data-active={tab === value || undefined}
            aria-current={tab === value ? "page" : undefined}
            onClick={() => {
              const next = new URLSearchParams();
              next.set("tab", value);
              setParams(next);
            }}
          >
            {value}
          </Button>
        ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      <div className="adm-list-toolbar">
        <FilterDrawer
          key={tab}
          title={"Filter " + tab.toLowerCase()}
          params={params}
          count={monitoringFilters.length}
          onApply={(form) => {
            const next = new URLSearchParams({ tab });
            for (const [key, value] of form)
              if (String(value)) next.set(key, String(value));
            setParams(next);
          }}
        >
          {(values) => (
            <>
              <Label>
                From (UTC)
                <Input
                  type="date"
                  name="from"
                  defaultValue={values.get("from") ?? ""}
                />
              </Label>
              <Label>
                Through (UTC)
                <Input
                  type="date"
                  name="to"
                  defaultValue={values.get("to") ?? ""}
                />
              </Label>
              {tab === "Queue" && (
                <Label>
                  Task type
                  <SelectField
                    name="task_type"
                    defaultValue={values.get("task_type") ?? ""}
                  >
                    <SelectOption value="">All task types</SelectOption>
                    {[
                      "company_validate",
                      "company_import",
                      "connection_verify",
                      "initial_sync",
                      "scheduled",
                      "manual_sync",
                      "classification",
                    ].map((kind) => (
                      <SelectOption key={kind}>{kind}</SelectOption>
                    ))}
                  </SelectField>
                </Label>
              )}
              {tab === "Quality" && (
                <>
                  <Label>
                    Company ID
                    <Input
                      name="company_id"
                      defaultValue={values.get("company_id") ?? ""}
                    />
                  </Label>
                  <Label>
                    ATS board ID
                    <Input
                      name="board_id"
                      defaultValue={values.get("board_id") ?? ""}
                    />
                  </Label>
                  <Label>
                    Provider
                    <SelectField
                      name="source_provider"
                      defaultValue={values.get("source_provider") ?? ""}
                    >
                      <SelectOption value="">All providers</SelectOption>
                      {[...atsProviderIds, "manual"].map((p) => (
                        <SelectOption key={p}>{p}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                  <Label>
                    Category ID
                    <Input
                      name="job_category_id"
                      defaultValue={values.get("job_category_id") ?? ""}
                    />
                  </Label>
                  <Label>
                    Normalization status
                    <SelectField
                      name="normalization_status"
                      defaultValue={values.get("normalization_status") ?? ""}
                    >
                      <SelectOption value="">All statuses</SelectOption>
                      {["normalized", "needs_review", "invalid"].map((p) => (
                        <SelectOption key={p}>{p}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                  <Label>
                    Breakdown
                    <SelectField
                      name="breakdown"
                      defaultValue={
                        values.get("breakdown") ?? "source_provider"
                      }
                    >
                      {[
                        "source_provider",
                        "company_id",
                        "board_id",
                        "job_category_id",
                        "normalization_status",
                      ].map((p) => (
                        <SelectOption key={p}>{p}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                </>
              )}
              {tab === "Alerts" && (
                <>
                  <Label>
                    Severity
                    <SelectField
                      name="severity"
                      defaultValue={values.get("severity") ?? ""}
                    >
                      <SelectOption value="">All severities</SelectOption>
                      {["information", "warning", "critical"].map((p) => (
                        <SelectOption key={p}>{p}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                  <Label>
                    Alert status
                    <SelectField
                      name="status"
                      defaultValue={values.get("status") ?? ""}
                    >
                      <SelectOption value="">All statuses</SelectOption>
                      {["open", "acknowledged", "resolved"].map((p) => (
                        <SelectOption key={p}>{p}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                </>
              )}
            </>
          )}
        </FilterDrawer>
      </div>
      <ActiveFilters
        items={monitoringFilters}
        onRemove={(key) => {
          const next = new URLSearchParams(params);
          next.delete(key);
          setParams(next);
        }}
        onClear={() => setParams(new URLSearchParams({ tab }))}
      />
      {!data && !resource.error && <p>Loading monitoring information…</p>}
      {!selected && content}
      {selected && (
        <SectionCard title="Alert details">
          <Facts data={selected} />
          {selected.company_id && (
            <Link to={"/admin/companies/" + selected.company_id}>
              Related company
            </Link>
          )}
          {selected.board_id && (
            <Link to={"/admin/sync?board_id=" + selected.board_id}>
              Related synchronization history
            </Link>
          )}
          <form className="cmp-filters" onSubmit={alert}>
            <Label>
              Alert action
              <SelectField name="action">
                <SelectOption value="acknowledge">Acknowledge</SelectOption>
                <SelectOption value="resolve">Resolve with note</SelectOption>
              </SelectField>
            </Label>
            <Label>
              Note
              <Input name="note" required minLength={3} maxLength={1000} />
            </Label>
            <Button disabled={busy}>Save alert action</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelected(null)}
            >
              Close alert
            </Button>
          </form>
        </SectionCard>
      )}
    </>
  );
}
