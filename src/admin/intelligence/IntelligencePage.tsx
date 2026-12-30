import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { BackIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DataTable,
  type ColumnKind,
  type DataColumn,
} from "../components/DataTable";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { FeedbackNotice } from "../components/FeedbackNotice";
import {
  AdminHeading,
  AdminPageHeader,
  SectionCard,
  LoadingSkeleton,
  ErrorState,
  EmptyState,
} from "../components/Page";
import { StatCard } from "../Dashboard";
import { useConfirmDialog } from "../components/useConfirmDialog";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  intelligenceFields,
  type IntelligenceConfig,
  type IntelligenceKind,
  type IntelligenceRow,
  type ClassificationResult,
} from "../../shared/intelligence";
import { RoleBuilder } from "./RoleBuilder";
import { RoleJobs } from "./RoleJobs";
import "./intelligence.css";
import { HiringTrend } from "../insights/EntityTrend";
const base = "/api/admin/intelligence",
  root = "/admin/intelligence";
// Everyday tabs first; setup and bulk tools live under "More".
const primaryTabs = [
  ["overview", "Start here"],
  ["roles", "Roles"],
  ["role-jobs", "Jobs by role"],
  ["unmatched", "Titles without a role"],
  ["ai-roles", "AI roles"],
  ["tester", "Test a title"],
  ["skills", "Skills"],
] as const;
const moreTabs = [
  ["review", "Jobs to check"],
  ["categories", "Categories"],
  ["families", "Role families"],
  ["rules", "Matching rules"],
  ["flagged", "Marked not relevant"],
  ["transfer", "Import and export"],
] as const;
const intelligenceTabs = [...primaryTabs, ...moreTabs] as const;
type Row = Record<string, any>;
const names: Record<string, string> = {
  categories: "Categories",
  families: "Role families",
  roles: "Roles",
  skills: "Skills",
  rules: "Matching rules",
  review: "Jobs to check",
  unmatched: "Titles without a role",
  "ai-roles": "AI roles",
  "role-jobs": "Jobs by role",
  tester: "Test a title",
  transfer: "Import and Export",
  overview: "Job Intelligence",
  aliases: "Title Aliases",
  relationships: "Related Roles",
  role_skills: "Role Skills",
  skill_aliases: "Skill Aliases",
  skill_categories: "Skill Categories",
};
const send = <T,>(path: string, data: unknown, method = "POST") =>
  companyRequest<T>(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
function useRetainedResource<T>(path: string) {
  const resource = useCompanyResource<T>(path),
    [retained, setRetained] = useState<{ path: string; data: T }>();
  useEffect(() => {
    if (resource.data) setRetained({ path, data: resource.data });
  }, [path, resource.data]);
  const data =
    resource.data ?? (retained?.path === path ? retained.data : undefined);
  return { ...resource, data, loading: resource.loading && !data };
}
const headings: Record<string, string> = {
  jobs_24h: "Jobs · 24h",
  jobs_total: "Jobs · all time",
  category_id: "Category",
  family_id: "Family",
  role_id: "Role",
  related_role_id: "Related role",
  skill_id: "Skill",
};
function human(text: string) {
  if (headings[text]) return headings[text];
  return text.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function display(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Active" : "Inactive";
  if (Array.isArray(value) && value.every((item) => typeof item === "string"))
    return value.join(", ") || "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function Notice({ children }: { children: ReactNode }) {
  return children ? <FeedbackNotice>{children}</FeedbackNotice> : null;
}
function Pager({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (value: number) => void;
}) {
  return (
    <div className="ji-toolbar">
      <span>
        {total.toLocaleString()} records · Page {page} of{" "}
        {Math.max(1, Math.ceil(total / 25))}
      </span>
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </Button>
      <Button
        variant="outline"
        disabled={page * 25 >= total}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
function Records({
  rows,
  columns,
  action,
  cell,
}: {
  rows: Row[];
  columns: string[];
  action?: (row: Row) => ReactNode;
  cell?: (row: Row, key: string) => ReactNode;
}) {
  const kindOf = (c: string): ColumnKind =>
    ["evidence", "details", "record", "description", "message"].includes(c)
      ? "longText"
      : c.endsWith("_at")
        ? "date"
        : /(^|_)(count|score|weight|priority|order|jobs|total)$/.test(c)
          ? "number"
          : /(^|_)(status|enabled|type|indicator|mandatory|level)$/.test(c)
            ? "status"
            : /(^|_)(id|slug|key|alias)$/.test(c)
              ? "identifier"
              : "text";
  return (
    <DataTable
      label={"Records: " + columns.join(", ")}
      rows={rows}
      rowKey={(row, i) => String(row.id ?? row.job_id ?? i)}
      empty={
        <EmptyState
          title="No records found"
          description="Adjust the filters or create the first record."
        />
      }
      columns={[
        ...columns.map((c): DataColumn<Row> => ({
          id: c,
          header: human(c),
          kind: kindOf(c),
          cell: (row) =>
            cell?.(row, c) ??
            (c === "evidence" && Array.isArray(row[c]) ? (
              <div className="ji-evidence-list">
                {row[c].map((entry: Row, index: number) => (
                  <div key={index}>
                    <strong>
                      {human(String(entry.source ?? "Evidence"))} ·{" "}
                      {String(entry.alias ?? "")}
                    </strong>
                    <p>{String(entry.excerpt ?? "")}</p>
                  </div>
                ))}
              </div>
            ) : (
              display(row[c])
            )),
        })),
        ...(action
          ? [
              {
                id: "__actions",
                header: "Actions",
                kind: "actions" as const,
                actions: 2,
                cell: (row: Row) => action(row),
              },
            ]
          : []),
      ]}
    />
  );
}
function defaultValues(parent?: { key: string; id: string }): Row {
  return {
    is_enabled: true,
    onboarding_enabled: true,
    import_enabled: false,
    weight: 100,
    priority: 100,
    display_order: 0,
    mandatory: false,
    match_type: "normalized",
    indicator: "core",
    skill_type: "technical",
    settings: { related_threshold: 70 },
    conditions: {
      all: [
        { field: "normalized_title", operator: "phrase", value: "designer" },
      ],
    },
    actions: [{ type: "assign" }],
    ...(parent ? { [parent.key]: parent.id } : {}),
  };
}
function RecordForm({
  kind,
  record,
  config,
  parent,
  saved,
  cancel,
}: {
  kind: IntelligenceKind;
  record?: Row;
  config: IntelligenceConfig;
  parent?: { key: string; id: string };
  saved: () => void;
  cancel: () => void;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [category, setCategory] = useState(String(record?.category_id ?? ""));
  const values = { ...defaultValues(parent), ...record };
  const hasSlug = intelligenceFields[kind].some((f) => f.name === "slug");
  // New records: the slug follows the name until it is edited by hand.
  const [slug, setSlug] = useState(String(values.slug ?? "")),
    [slugTouched, setSlugTouched] = useState(Boolean(record)),
    missing = useRef(new Set<string>()),
    card = useRef<HTMLDivElement>(null);
  // The create form renders below the list; bring it into view and focus it.
  useEffect(() => {
    if (record) return;
    card.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    card.current
      ?.querySelector<HTMLInputElement>("input:not([type=hidden])")
      ?.focus({ preventScroll: true });
  }, [record]);
  // Browser validation blocks submit silently for the custom selects; say what is missing.
  function invalidField(event: FormEvent<HTMLFormElement>) {
    const name = (event.target as HTMLInputElement).name;
    if (name) missing.current.add(human(name));
    // invalid fires once per field; wait for all of them before reporting.
    setTimeout(() => {
      if (!missing.current.size) return;
      setMessage("Fill in: " + [...missing.current].join(", ") + ".");
      missing.current.clear();
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      data: Row = { expected_version: config.version };
    // New records use the slug as their stable id, like the seeded ones.
    if (!record && hasSlug && slugify(String(form.get("slug") ?? "")))
      data.id = slugify(String(form.get("slug")));
    try {
      setBusy(true);
      for (const field of intelligenceFields[kind]) {
        const value = String(form.get(field.name) ?? "");
        if (!value && !field.required) continue;
        data[field.name] =
          field.type === "boolean"
            ? value === "true"
            : field.type === "number"
              ? Number(value)
              : field.type === "json"
                ? JSON.parse(value)
                : value;
      }
      await send(
        `/${kind}${record ? "/" + record.id : ""}`,
        data,
        record ? "PATCH" : "POST",
      );
      setMessage(
        kind === "relationships"
          ? "Configuration saved. Customer matching uses this role relationship immediately."
          : "Configuration saved. The background worker will reclassify existing active jobs; customer matches update as jobs finish.",
      );
      saved();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div ref={card} className="ji-form-anchor">
      <SectionCard
        title={`${record ? "Edit" : "Create"} ${names[kind]
          .toLowerCase()
          .replace(/ies$/, "y")
          .replace(/s$/, "")}`}
      >
        <form
          onSubmit={submit}
          onInvalidCapture={invalidField}
          className="ji-form"
        >
          {intelligenceFields[kind].map((field) => (
            <Label key={field.name}>
              {field.name === "import_enabled"
                ? "Import new jobs for this role"
                : human(field.name)}
              {field.relation ? (
                <SelectField
                  name={field.name}
                  defaultValue={String(values[field.name] ?? "")}
                  required={field.required}
                  onValueChange={(value) =>
                    field.name === "category_id" && setCategory(value)
                  }
                >
                  <SelectOption value="">
                    Choose {human(field.name)}
                  </SelectOption>
                  {config[field.relation]
                    .filter(
                      (r) =>
                        field.name !== "family_id" ||
                        !category ||
                        r.category_id === category,
                    )
                    .map((row) => (
                      <SelectOption key={row.id} value={row.id}>
                        {row.name ?? row.id}
                      </SelectOption>
                    ))}
                </SelectField>
              ) : field.type === "boolean" ? (
                <SelectField
                  name={field.name}
                  defaultValue={String(values[field.name] ?? true)}
                >
                  <SelectOption value="true">Yes</SelectOption>
                  <SelectOption value="false">No</SelectOption>
                </SelectField>
              ) : field.options ? (
                <SelectField
                  name={field.name}
                  defaultValue={String(values[field.name] ?? field.options[0])}
                >
                  {field.options.map((option) => (
                    <SelectOption key={option} value={option}>
                      {human(option)}
                    </SelectOption>
                  ))}
                </SelectField>
              ) : field.type === "json" || field.type === "textarea" ? (
                <Textarea
                  name={field.name}
                  required={field.required}
                  rows={field.type === "json" ? 5 : 3}
                  defaultValue={
                    field.type === "json"
                      ? JSON.stringify(values[field.name] ?? {}, null, 2)
                      : String(values[field.name] ?? "")
                  }
                />
              ) : (
                <Input
                  name={field.name}
                  required={field.required}
                  type={field.type === "number" ? "number" : "text"}
                  min={field.type === "number" ? 0 : undefined}
                  max={
                    field.type === "number"
                      ? field.name === "priority"
                        ? 10000
                        : field.name === "display_order"
                          ? 100000
                          : 100
                      : undefined
                  }
                  maxLength={field.name === "context" ? 1000 : 200}
                  {...(field.name === "slug"
                    ? {
                        value: slug,
                        onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                          setSlug(e.target.value);
                          setSlugTouched(true);
                        },
                        onBlur: () => setSlug((s) => slugify(s)),
                        placeholder: "filled from the name",
                      }
                    : {
                        defaultValue: String(values[field.name] ?? ""),
                        ...(field.name === "name" && hasSlug && !slugTouched
                          ? {
                              onChange: (
                                e: React.ChangeEvent<HTMLInputElement>,
                              ) => setSlug(slugify(e.target.value)),
                            }
                          : {}),
                      })}
                />
              )}
            </Label>
          ))}
          {kind === "rules" && (
            <p className="ji-help ji-full">
              Conditions: use <code>all</code> / <code>any</code> groups.
              Fields: title, normalized_title, description, department, company,
              provider, skills. Operators: exact, phrase, any, all, not,
              skill_present, skill_absent. Actions: assign, increase, reduce,
              exclude, review. Skill values use stable IDs. Regular expressions
              are unavailable.
            </p>
          )}
          {kind === "aliases" && (
            <p className="ji-help ji-full">
              Context accepts phrases separated by |. Overlapping aliases across
              roles are flagged for review.
            </p>
          )}
          <div className="ji-toolbar ji-full">
            <Button disabled={busy}>
              {busy ? "Saving…" : "Save configuration"}
            </Button>
            <Button type="button" variant="outline" onClick={cancel}>
              Cancel
            </Button>
          </div>
          <Notice>{message}</Notice>
        </form>
      </SectionCard>
    </div>
  );
}
function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}
function Collection({
  kind,
  config,
  changed,
  parent,
}: {
  kind: IntelligenceKind;
  config: IntelligenceConfig;
  changed: () => void;
  parent?: { key: string; id: string };
}) {
  const location = useLocation(),
    filters = new URLSearchParams(location.search),
    confirmation = useConfirmDialog();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [page, setPage] = useState(1),
    [sort, setSort] = useState("name"),
    [category, setCategory] = useState(filters.get("category") ?? ""),
    [family, setFamily] = useState(filters.get("family") ?? ""),
    // "?new=1" (e.g. the "Add a role" button on Start here) opens the create form.
    [edit, setEdit] = useState<Row | null | undefined>(
      filters.get("new") === "1" && !parent ? null : undefined,
    ),
    [message, setMessage] = useState("");
  const resource = useCompanyResource<{ rows: Row[]; total: number }>(
    `${base}/${kind}?q=${encodeURIComponent(query)}&status=${status}&page=${page}&sort=${sort}${parent ? "&parent=" + encodeURIComponent(parent.id) : category ? "&parent=" + encodeURIComponent(category) : ""}${family ? "&family=" + encodeURIComponent(family) : ""}`,
    // Roles show live job counts while sync runs; refresh them quietly.
    { refreshMs: kind === "roles" ? 15000 : undefined },
  );
  const reload = () => {
    resource.reload();
    changed();
  };
  const detailColumns =
    kind === "roles"
      ? [
          "name",
          "category_id",
          "family_id",
          "alias_count",
          "related_count",
          "skill_count",
          "jobs_24h",
          "jobs_total",
          "active_jobs",
          "review_count",
          "is_enabled",
          "updated_at",
        ]
      : kind === "skills"
        ? [
            "name",
            "category_id",
            "skill_type",
            "role_count",
            "job_count",
            "is_enabled",
          ]
        : kind === "categories"
          ? [
              "name",
              "slug",
              "display_order",
              "role_count",
              "active_jobs",
              "is_enabled",
            ]
          : kind === "families"
            ? ["name", "category_id", "role_count", "is_enabled"]
            : kind === "aliases"
              ? ["title", "match_type", "context", "priority", "is_enabled"]
              : kind === "relationships"
                ? ["related_role_id", "weight", "description", "is_enabled"]
                : kind === "role_skills"
                  ? [
                      "skill_id",
                      "indicator",
                      "weight",
                      "mandatory",
                      "is_enabled",
                    ]
                  : kind === "skill_aliases"
                    ? ["name", "context", "is_enabled"]
                    : kind === "rules"
                      ? ["name", "role_id", "priority", "version", "is_enabled"]
                      : ["name", "is_enabled"];
  const columns =
    kind === "roles"
      ? [
          "name",
          "category_id",
          "jobs_24h",
          "jobs_total",
          "review_count",
          "is_enabled",
        ]
      : kind === "skills"
        ? ["name", "category_id", "skill_type", "job_count", "is_enabled"]
        : kind === "categories"
          ? ["name", "display_order", "role_count", "active_jobs", "is_enabled"]
          : detailColumns;
  return (
    <>
      <SectionCard
        title={names[kind]}
        action={
          <Button onClick={() => setEdit(null)}>
            Create{" "}
            {kind === "roles" ? "role" : kind === "skills" ? "skill" : "record"}
          </Button>
        }
      >
        <div className="adm-list-toolbar ji-toolbar">
          <Label className="ji-search">
            Search
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${names[kind].toLowerCase()}`}
            />
          </Label>
          <div className="adm-table-actions">
            <Label>
              Status
              <SelectField
                value={status}
                onValueChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
              >
                <SelectOption value="all">All statuses</SelectOption>
                <SelectOption value="active">Active</SelectOption>
                <SelectOption value="inactive">Inactive</SelectOption>
              </SelectField>
            </Label>
            <Label>
              Sort
              <SelectField value={sort} onValueChange={setSort}>
                <SelectOption value="name">Name</SelectOption>
                <SelectOption value="updated">Recently updated</SelectOption>
                {kind === "roles" && (
                  <SelectOption value="jobs">Most jobs</SelectOption>
                )}
              </SelectField>
            </Label>
            {["roles", "families", "skills"].includes(kind) && (
              <Label>
                Category
                <SelectField
                  value={category}
                  onValueChange={(value) => {
                    setCategory(value);
                    setFamily("");
                    setPage(1);
                  }}
                >
                  <SelectOption value="">All categories</SelectOption>
                  {config[
                    kind === "skills" ? "skill_categories" : "categories"
                  ].map((row) => (
                    <SelectOption key={row.id} value={row.id}>
                      {row.name}
                    </SelectOption>
                  ))}
                </SelectField>
              </Label>
            )}
            {kind === "roles" && (
              <Label>
                Role family
                <SelectField
                  value={family}
                  onValueChange={(value) => {
                    setFamily(value);
                    setPage(1);
                  }}
                >
                  <SelectOption value="">All families</SelectOption>
                  {config.families
                    .filter((row) => !category || row.category_id === category)
                    .map((row) => (
                      <SelectOption key={row.id} value={row.id}>
                        {row.name}
                      </SelectOption>
                    ))}
                </SelectField>
              </Label>
            )}
          </div>
        </div>
        {resource.loading ? (
          <LoadingSkeleton />
        ) : resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : (
          resource.data && (
            <>
              <Records
                rows={resource.data.rows}
                columns={columns}
                cell={(row, key) => {
                  // Job counts link to the jobs list filtered to this role (same definition).
                  if (
                    kind === "roles" &&
                    (key === "jobs_24h" || key === "jobs_total")
                  ) {
                    const count = Number(row[key] ?? 0);
                    if (!count) return <span className="ji-count-zero">0</span>;
                    const href =
                      "/admin/jobs?role=" +
                      encodeURIComponent(String(row.id)) +
                      (key === "jobs_24h" ? "&discovered_within=24h" : "");
                    return (
                      <Link
                        className="ji-count-link"
                        to={href}
                        aria-label={`${count.toLocaleString()} ${String(row.name)} jobs ${key === "jobs_24h" ? "found in the last 24 hours" : "found in total"}`}
                      >
                        {count.toLocaleString()}
                      </Link>
                    );
                  }
                  const relation = intelligenceFields[kind].find(
                    (f) => f.name === key,
                  )?.relation;
                  return relation
                    ? (config[relation].find((r) => r.id === row[key])?.name ??
                        display(row[key]))
                    : undefined;
                }}
                action={(row) => (
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button variant="outline" size="sm">
                        Details
                        <span className="adm-sr-only">
                          : {row.name ?? row.title ?? row.id}
                        </span>
                      </Button>
                    </SheetTrigger>
                    <SheetContent
                      className="adm-theme adm-record-details"
                      overlayClassName="adm-theme adm-panel-overlay"
                    >
                      <SheetTitle>
                        {row.name ?? row.title ?? names[kind]}
                      </SheetTitle>
                      <SheetDescription>
                        Record information and configuration actions.
                      </SheetDescription>
                      <dl className="adm-record-facts">
                        {detailColumns.map((key) => {
                          const relation = intelligenceFields[kind].find(
                            (field) => field.name === key,
                          )?.relation;
                          const value = relation
                            ? (config[relation].find(
                                (item) => item.id === row[key],
                              )?.name ?? row[key])
                            : row[key];
                          return (
                            <div key={key}>
                              <dt>{human(key)}</dt>
                              <dd>{display(value)}</dd>
                            </div>
                          );
                        })}
                      </dl>
                      <div className="ji-toolbar">
                        {kind === "categories" && (
                          <Link
                            className="adm-text-link"
                            to={`${root}/families?category=${row.id}`}
                          >
                            View families
                          </Link>
                        )}
                        {kind === "families" && (
                          <Link
                            className="adm-text-link"
                            to={`${root}/roles?category=${row.category_id}&family=${row.id}`}
                          >
                            View roles
                          </Link>
                        )}
                        {["roles", "skills"].includes(kind) && (
                          <Link
                            to={`${root}/${kind}/${row.id}`}
                            className="adm-text-link"
                          >
                            View
                          </Link>
                        )}
                        <SheetClose asChild>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEdit(row)}
                          >
                            Edit
                          </Button>
                        </SheetClose>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await send(
                                `/${kind}/${row.id}`,
                                {
                                  is_enabled: !row.is_enabled,
                                  expected_version: config.version,
                                },
                                "PATCH",
                              );
                              reload();
                              setMessage("Status updated.");
                            } catch (error) {
                              setMessage((error as Error).message);
                            }
                          }}
                        >
                          {row.is_enabled ? "Deactivate" : "Activate"}
                        </Button>
                        {[
                          "categories",
                          "families",
                          "aliases",
                          "relationships",
                          "skill_aliases",
                          "role_skills",
                          "rules",
                        ].includes(kind) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={async () => {
                              if (
                                !(await confirmation.confirm(
                                  "Delete this configuration?",
                                  `Remove ${row.name ?? row.title ?? row.id}? Categories and families with dependencies cannot be deleted.`,
                                ))
                              )
                                return;
                              try {
                                await send(
                                  `/${kind}/${row.id}`,
                                  { expected_version: config.version },
                                  "DELETE",
                                );
                                reload();
                                setMessage("Configuration deleted.");
                              } catch (error) {
                                setMessage((error as Error).message);
                              }
                            }}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </SheetContent>
                  </Sheet>
                )}
              />
              <Pager page={page} total={resource.data.total} onPage={setPage} />
            </>
          )
        )}
        <Notice>{message}</Notice>
      </SectionCard>
      {edit !== undefined && (
        <RecordForm
          key={edit?.id ?? "new"}
          kind={kind}
          record={edit ?? undefined}
          config={config}
          parent={parent}
          saved={() => {
            setEdit(undefined);
            setMessage(
              kind === "relationships"
                ? "Configuration saved. Customer matching uses this role relationship immediately."
                : "Configuration saved. The background worker will reclassify existing active jobs; customer matches update as jobs finish.",
            );
            reload();
          }}
          cancel={() => setEdit(undefined)}
        />
      )}
      {confirmation.dialog}
    </>
  );
}
function Merge({
  kind,
  id,
  config,
  changed,
}: {
  kind: "roles" | "skills";
  id: string;
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const [target, setTarget] = useState(""),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState(false);
  return (
    <SectionCard title="Merge duplicate">
      <p className="ji-help">
        Associations and protected corrections move to the destination. The
        source keeps its stable ID and becomes inactive. Affected jobs are
        queued for reprocessing.
      </p>
      <div className="ji-toolbar">
        <Label>
          Destination
          <SelectField
            value={target}
            onValueChange={(v) => {
              setTarget(v);
              setConfirm(false);
            }}
          >
            <SelectOption value="">Choose destination</SelectOption>
            {config[kind]
              .filter((r) => r.id !== id && r.is_enabled)
              .map((r) => (
                <SelectOption key={r.id} value={r.id}>
                  {r.name}
                </SelectOption>
              ))}
          </SelectField>
        </Label>
        <Button
          variant="outline"
          disabled={!target}
          onClick={() => setConfirm(true)}
        >
          Preview merge
        </Button>
        {confirm && (
          <Button
            onClick={async () => {
              try {
                await send(`/${kind}/${id}/merge`, {
                  target_id: target,
                  expected_version: config.version,
                });
                setConfirm(false);
                changed();
                setMessage(
                  "Merged. The source is inactive; affected jobs are queued.",
                );
              } catch (error) {
                setMessage((error as Error).message);
              }
            }}
          >
            Confirm merge into {config[kind].find((r) => r.id === target)?.name}
          </Button>
        )}
      </div>
      <Notice>{message}</Notice>
    </SectionCard>
  );
}
function Detail({
  kind,
  id,
  config,
  changed,
}: {
  kind: "roles" | "skills";
  id: string;
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const resource = useRetainedResource<{
    row: Row;
    history: Row[];
    jobs: Row[];
  }>(`${base}/${kind}/${id}`);
  if (resource.loading) return <LoadingSkeleton />;
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!resource.data) return null;
  const { row, history, jobs } = resource.data,
    reload = () => {
      resource.reload();
      changed();
    },
    parent = { key: kind === "roles" ? "role_id" : "skill_id", id };
  const included =
    kind === "roles"
      ? config.relationships.filter(
          (r) =>
            r.role_id === id &&
            r.is_enabled &&
            Number(r.weight) >=
              Number((row.settings as Row)?.related_threshold ?? 70),
        )
      : [];
  return (
    <>
      <div className="ji-toolbar">
        <Link className="adm-text-link" to={`${root}/${kind}`}>
          <BackIcon size="sm" /> Back to {names[kind]}
        </Link>
      </div>
      <AdminPageHeader
        title={row.name}
        description={`${names[kind]} · Stable ID: ${row.id}`}
      />
      {kind === "roles" && <HiringTrend kind="role" id={id} />}
      <Tabs defaultValue="general">
        <TabsList className="ji-tabs">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="aliases">
            {kind === "roles" ? "Title Aliases" : "Aliases"}
          </TabsTrigger>
          {kind === "roles" && (
            <TabsTrigger value="related">Related Roles</TabsTrigger>
          )}
          <TabsTrigger value="skills">
            {kind === "roles" ? "Skills" : "Associated Roles"}
          </TabsTrigger>
          {kind === "roles" && (
            <TabsTrigger value="rules">Classification Rules</TabsTrigger>
          )}
          <TabsTrigger value="jobs">Associated Jobs</TabsTrigger>
          <TabsTrigger value="history">Activity History</TabsTrigger>
        </TabsList>
        <TabsContent value="general">
          <RecordForm
            kind={kind}
            record={row}
            config={config}
            saved={reload}
            cancel={() => resource.reload()}
          />
          <Merge kind={kind} id={id} config={config} changed={reload} />
        </TabsContent>
        <TabsContent value="aliases">
          <Collection
            kind={kind === "roles" ? "aliases" : "skill_aliases"}
            config={config}
            changed={reload}
            parent={parent}
          />
        </TabsContent>
        <TabsContent value="related">
          <Collection
            kind="relationships"
            config={config}
            changed={reload}
            parent={parent}
          />
          <SectionCard title="Future feed eligibility">
            <p>
              Direct role: {row.name}. Included related roles at threshold{" "}
              {String(row.settings?.related_threshold ?? 70)}:
            </p>
            <div className="ji-tags">
              {included.map((r) => (
                <Badge key={r.id} variant="secondary">
                  {
                    config.roles.find((role) => role.id === r.related_role_id)
                      ?.name
                  }{" "}
                  · {String(r.weight)}
                </Badge>
              ))}
            </div>
            <p className="ji-help">
              Relationships are directional and expand one level. Changing these
              relationships does not reclassify jobs.
            </p>
          </SectionCard>
        </TabsContent>
        <TabsContent value="skills">
          {kind === "roles" ? (
            <Collection
              kind="role_skills"
              config={config}
              changed={reload}
              parent={parent}
            />
          ) : (
            <Records
              rows={config.role_skills.filter((r) => r.skill_id === id)}
              columns={["role_id", "indicator", "weight", "is_enabled"]}
            />
          )}
        </TabsContent>
        <TabsContent value="rules">
          <Collection
            kind="rules"
            config={config}
            changed={reload}
            parent={parent}
          />
        </TabsContent>
        <TabsContent value="jobs">
          <SectionCard title="Most recent associated jobs">
            <Records
              rows={jobs}
              columns={[
                "title_original",
                "company_name",
                ...(kind === "roles" ? ["score", "is_primary"] : []),
              ]}
              action={(job) => (
                <Link className="adm-text-link" to={`/admin/jobs/${job.id}`}>
                  View job
                </Link>
              )}
            />
            <p className="ji-help">Showing up to 50 recent associations.</p>
          </SectionCard>
        </TabsContent>
        <TabsContent value="history">
          <SectionCard title="Recent configuration activity">
            <Records
              rows={history}
              columns={["event", "created_at", "actor_id"]}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </>
  );
}
function MultiPicker({
  label,
  rows,
  value,
  onChange,
}: {
  label: string;
  rows: IntelligenceRow[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  return (
    <div>
      <Label>
        {label}
        <Input
          placeholder={`Search ${label.toLowerCase()}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Label>
      <div className="ji-options">
        {rows
          .filter(
            (r) =>
              r.is_enabled &&
              (value.includes(r.id) ||
                String(r.name).toLowerCase().includes(search.toLowerCase())),
          )
          .sort(
            (a, b) =>
              Number(value.includes(b.id)) - Number(value.includes(a.id)),
          )
          .slice(0, 30)
          .map((row) => (
            <Label key={row.id} className="ji-check">
              <Checkbox
                checked={value.includes(row.id)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...value, row.id]
                      : value.filter((id) => id !== row.id),
                  )
                }
              />
              {row.name}
              {value[0] === row.id && label === "Roles" && (
                <Badge variant="secondary">Primary</Badge>
              )}
              {value.includes(row.id) &&
                label === "Roles" &&
                value[0] !== row.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onChange([row.id, ...value.filter((id) => id !== row.id)])
                    }
                  >
                    Make primary
                  </Button>
                )}
            </Label>
          ))}
      </div>
      <p className="ji-help">
        {value.length} selected. Search narrows the first 30 options.
      </p>
    </div>
  );
}
function Review({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const jobId = new URLSearchParams(useLocation().search).get("job_id");
  const [page, setPage] = useState(1),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [open, setOpen] = useState<Row | null>(null),
    [roles, setRoles] = useState<string[]>([]),
    [skills, setSkills] = useState<string[]>([]),
    [correctSkills, setCorrectSkills] = useState(false),
    [reason, setReason] = useState(""),
    [alias, setAlias] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const resource = useCompanyResource<{ rows: Row[]; total: number }>(
    `${base}/review?page=${page}&q=${encodeURIComponent(query)}&status=${status}${jobId ? "&job_id=" + encodeURIComponent(jobId) : ""}`,
  );
  async function action(path: string, body: Row) {
    try {
      setBusy(true);
      await send(path, body);
      resource.reload();
      setSelected([]);
      setOpen(null);
      setMessage("Review action saved. Manual corrections remain protected.");
      changed();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function correct(event: FormEvent) {
    event.preventDefault();
    const jobIds = selected.length ? selected : open ? [open.id] : [];
    if (alias && (!open || jobIds.length !== 1 || !roles.length)) {
      setMessage("Verify aliases for one job with an assigned role.");
      return;
    }
    if (alias && open)
      try {
        await send("/aliases", {
          role_id: roles[0],
          title: open.title_original,
          match_type: "normalized",
          is_enabled: true,
          expected_version: config.version,
        });
        changed();
      } catch (error) {
        setMessage((error as Error).message);
        return;
      }
    await action("/override", {
      job_ids: jobIds,
      role_ids: roles,
      ...(correctSkills ? { skill_ids: skills } : {}),
      reason,
    });
  }
  return (
    <>
      <AdminHeading
        as="h2"
        title="Classification Review"
        description="Resolve ambiguous roles, unrecognized titles and processing failures."
      />
      <SectionCard title="Jobs needing review">
        <div className="adm-list-toolbar ji-toolbar">
          <Label className="ji-search">
            Search title
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </Label>
          <div className="adm-table-actions">
            <Label>
              Status
              <SelectField value={status} onValueChange={setStatus}>
                <SelectOption value="">All review reasons</SelectOption>
                {["unclassified", "review", "error"].map((s) => (
                  <SelectOption value={s} key={s}>
                    {human(s)}
                  </SelectOption>
                ))}
              </SelectField>
            </Label>
            <Button
              variant="outline"
              disabled={!selected.length || busy}
              onClick={() => action("/reprocess", { job_ids: selected })}
            >
              Reprocess selected
            </Button>
            <Button
              variant="outline"
              disabled={!selected.length || busy}
              onClick={() => action("/approve", { job_ids: selected })}
            >
              Approve suggestions
            </Button>
            <Link className="adm-text-link" to={`${root}/roles`}>
              Create a standardized role
            </Link>
          </div>
        </div>
        {resource.loading ? (
          <LoadingSkeleton />
        ) : resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : (
          resource.data && (
            <>
              <DataTable
                label="Classification review queue"
                rows={resource.data.rows}
                rowKey={(row) => String(row.id)}
                empty={null}
                selection={{
                  selected,
                  label: (row) => `Select ${row.title_original}`,
                  onChange: (id, checked) =>
                    setSelected(
                      checked
                        ? [...selected, id]
                        : selected.filter((item) => item !== id),
                    ),
                }}
                columns={[
                  {
                    id: "title",
                    header: "Original title",
                    width: "auto",
                    cell: (row) => row.title_original,
                  },
                  {
                    id: "company",
                    header: "Company",
                    kind: "text",
                    cell: (row) => row.company_name,
                  },
                  {
                    id: "status",
                    header: "Status",
                    kind: "status",
                    cell: (row) => row.error_code ?? row.status,
                  },
                  {
                    id: "suggestion",
                    header: "Suggestion",
                    kind: "longText",
                    width: 240,
                    cell: (row) =>
                      row.result?.assigned
                        ?.map((r: Row) => `${r.name} (${r.score})`)
                        .join(", ") || "No supported role",
                  },
                  {
                    id: "processed",
                    header: "Last processed",
                    kind: "date",
                    cell: (row) => row.last_classified_at ?? "Pending",
                  },
                  {
                    id: "actions",
                    header: "Actions",
                    kind: "actions",
                    width: 110,
                    cell: (row) => (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setOpen(row);
                          setRoles(
                            row.result?.assigned?.map((r: Row) => r.role_id) ??
                              [],
                          );
                          setSkills(
                            row.result?.skills?.map((s: Row) => s.skill_id) ??
                              [],
                          );
                          setCorrectSkills(false);
                          setAlias(false);
                          setReason("");
                          setSelected([]);
                        }}
                      >
                        Review
                      </Button>
                    ),
                  },
                ]}
              />
              <Pager page={page} total={resource.data.total} onPage={setPage} />
            </>
          )
        )}
        <Notice>{message}</Notice>
      </SectionCard>
      {(open || selected.length > 0) && (
        <SectionCard
          title={
            selected.length
              ? `Correct ${selected.length} selected jobs`
              : open!.title_original
          }
        >
          {open && (
            <>
              <p>
                {open.result?.explanation ??
                  "This title has no classification yet."}
              </p>
              <p className="ji-description">
                {open.description || "Description unavailable."}
              </p>
              <div className="ji-tags">
                {open.result?.skills?.map((s: Row) => (
                  <Badge variant="secondary" key={s.skill_id}>
                    {s.name} · {s.requirement}
                  </Badge>
                ))}
              </div>
              <Records
                rows={open.result?.candidates ?? []}
                columns={["name", "score", "positive", "negative", "excluded"]}
              />
            </>
          )}
          <form onSubmit={correct} className="ji-stack">
            <MultiPicker
              label="Roles"
              rows={config.roles}
              value={roles}
              onChange={setRoles}
            />
            <Label className="ji-check">
              <Checkbox
                checked={correctSkills}
                onCheckedChange={(v) => setCorrectSkills(Boolean(v))}
              />
              Correct extracted skills
            </Label>
            {correctSkills && (
              <MultiPicker
                label="Skills"
                rows={config.skills}
                value={skills}
                onChange={setSkills}
              />
            )}
            <Label>
              Correction reason
              <Textarea
                required
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Label>
            {open && (
              <Label className="ji-check">
                <Checkbox
                  checked={alias}
                  onCheckedChange={(v) => setAlias(Boolean(v))}
                />
                Also create a verified global title alias for the primary role
              </Label>
            )}
            <div className="ji-toolbar">
              <Button disabled={busy}>
                {roles.length
                  ? "Save protected classification"
                  : "Reject all suggested roles"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setOpen(null);
                  setSelected([]);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </SectionCard>
      )}
    </>
  );
}
function Tester({ config }: { config: IntelligenceConfig }) {
  const [result, setResult] = useState<
      ClassificationResult & { matching_preview: Row }
    >(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function test(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      setResult(
        await send(
          "/test",
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      );
      setMessage("");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AdminHeading
        as="h2"
        title="Classification Tester"
        description="Run the production classifier on a sample. Tests do not save jobs or classifications."
      />
      <SectionCard title="Job sample">
        <form onSubmit={test} className="ji-form">
          <Label>
            Job title
            <Input name="title" required maxLength={400} />
          </Label>
          <Label>
            Department
            <Input name="department" maxLength={400} />
          </Label>
          <Label>
            Company context
            <Input name="company" maxLength={400} />
          </Label>
          <Label>
            Selected user preference
            <SelectField name="preference" defaultValue="ui-ux-designer">
              <SelectOption value="">No preference</SelectOption>
              {config.roles
                .filter((r) => r.is_enabled && r.onboarding_enabled)
                .map((r) => (
                  <SelectOption key={r.id} value={r.id}>
                    {r.name}
                  </SelectOption>
                ))}
            </SelectField>
          </Label>
          <Label className="ji-full">
            Job description
            <Textarea name="description" rows={7} maxLength={60000} />
          </Label>
          <Button disabled={busy}>
            {busy ? "Testing…" : "Test classification"}
          </Button>
          <Notice>{message}</Notice>
        </form>
      </SectionCard>
      {result && (
        <>
          <SectionCard title="Classification result">
            <div className="ji-tags">
              <Badge>{human(result.status)}</Badge>
              <Badge variant="secondary">
                Seniority: {result.seniority ?? "Unspecified"}
              </Badge>
            </div>
            <p>
              Normalized title: <strong>{result.normalized_title}</strong>
            </p>
            <p>{result.explanation}</p>
            <p>
              Primary:{" "}
              {result.assigned.find((r) => r.is_primary)?.name ?? "None"}.
              Secondary:{" "}
              {result.assigned
                .filter((r) => !r.is_primary)
                .map((r) => r.name)
                .join(", ") || "None"}
              .
            </p>
            <p>
              Manual review:{" "}
              {result.status === "classified"
                ? "Not recommended"
                : "Recommended"}{" "}
              · Taxonomy version {result.taxonomy_version}
            </p>
            <p>
              Future feed preview:{" "}
              <strong>
                {result.matching_preview.included ? "Included" : "Excluded"}
              </strong>{" "}
              for{" "}
              {config.roles.find(
                (r) => r.id === result.matching_preview.preference,
              )?.name ?? "no preference"}
              .
            </p>
            <p className="ji-help">
              Scores are deterministic evidence heuristics, not calibrated
              probabilities.
            </p>
          </SectionCard>
          <SectionCard title="Candidate roles and supporting evidence">
            <Records
              rows={result.candidates}
              cell={(row, key) =>
                ["positive", "negative", "mandatory_missing"].includes(key)
                  ? row[key]
                      .map(
                        (id: string) =>
                          config.skills.find((skill) => skill.id === id)
                            ?.name ?? id,
                      )
                      .join(", ") || "—"
                  : key === "aliases"
                    ? row.aliases
                        .map(
                          (id: string) =>
                            config.aliases.find((alias) => alias.id === id)
                              ?.title ?? id,
                        )
                        .join(", ") || "—"
                    : key === "rules"
                      ? row.rules
                          .map(
                            (id: string) =>
                              config.rules.find((rule) => rule.id === id)
                                ?.name ?? id,
                          )
                          .join(", ") || "—"
                      : undefined
              }
              columns={[
                "name",
                "score",
                "title_score",
                "aliases",
                "rules",
                "positive",
                "negative",
                "mandatory_missing",
                "excluded",
                "explanation",
              ]}
            />
          </SectionCard>
          <SectionCard title="Extracted skills">
            <Records
              rows={result.skills}
              columns={["name", "requirement", "confidence", "evidence"]}
            />
          </SectionCard>
        </>
      )}
    </>
  );
}
function Backfill({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const [type, setType] = useState("unclassified"),
    [role, setRole] = useState(""),
    [impact, setImpact] = useState<Row>(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const scope = { type, ...(type === "role" ? { role_id: role } : {}) };
  return (
    <SectionCard title="Background classification">
      <p className="ji-help">
        Preview the impact before starting. Only one backfill runs at a time.
        Administrator overrides remain protected.
      </p>
      <div className="ji-toolbar">
        <Label>
          Scope
          <SelectField
            value={type}
            onValueChange={(v) => {
              setType(v);
              setImpact(undefined);
            }}
          >
            {[
              ["unclassified", "Unclassified jobs"],
              ["all", "All existing jobs"],
              ["role", "Jobs associated with a role"],
              ["rules", "Jobs with outdated rules"],
              ["skills", "Re-extract outdated skill definitions"],
            ].map(([value, label]) => (
              <SelectOption key={value} value={value}>
                {label}
              </SelectOption>
            ))}
          </SelectField>
        </Label>
        {type === "role" && (
          <Label>
            Role
            <SelectField
              value={role}
              onValueChange={(v) => {
                setRole(v);
                setImpact(undefined);
              }}
            >
              <SelectOption value="">Choose role</SelectOption>
              {config.roles.map((r) => (
                <SelectOption key={r.id} value={r.id}>
                  {r.name}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
        )}
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            try {
              setImpact(await send("/impact", scope));
              setMessage("");
            } catch (error) {
              setMessage((error as Error).message);
            }
          }}
        >
          Preview impact
        </Button>
      </div>
      {impact && (
        <div className="ji-toolbar">
          <p>
            {impact.total.toLocaleString()} jobs · {impact.protected_overrides}{" "}
            protected overrides
          </p>
          <Button
            disabled={!impact.total || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await send("/backfill", {
                  scope,
                  expected_total: impact.total,
                });
                setMessage(
                  "Background classification queued. Progress appears below.",
                );
                setImpact(undefined);
                changed();
              } catch (error) {
                setMessage((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Start background classification
          </Button>
        </div>
      )}
      <Notice>{message}</Notice>
    </SectionCard>
  );
}
function Settings({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const [message, setMessage] = useState("");
  return (
    <SectionCard title="Classification settings">
      <form
        className="ji-form ji-settings"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await send(
              "/settings",
              {
                configuration: Object.fromEntries(
                  Object.entries(data).map(([k, v]) => [k, Number(v)]),
                ),
                expected_version: config.version,
              },
              "PATCH",
            );
            changed();
            setMessage(
              "Settings saved. The background worker will reclassify existing active jobs.",
            );
          } catch (error) {
            setMessage((error as Error).message);
          }
        }}
      >
        {Object.entries(config.settings).map(([key, value]) => (
          <Label key={key}>
            {human(key)}
            <Input
              type="number"
              name={key}
              min={0}
              max={key === "max_attempts" ? 3 : 100}
              defaultValue={value}
              required
            />
          </Label>
        ))}
        <Button>Save settings</Button>
        <Notice>{message}</Notice>
      </form>
    </SectionCard>
  );
}
function Overview({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const resource = useRetainedResource<Row>(base + "/overview");
  useEffect(() => {
    // Only while this tab is on screen, every 30 seconds (30 Dec 2026: the
    // server was full of repeated admin refreshes).
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") resource.reload();
    }, 30000);
    return () => clearInterval(timer);
  }, []);
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!resource.data) return <LoadingSkeleton />;
  const { metrics, recent, top_roles, top_skills, batches } = resource.data;
  return (
    <>
      <SectionCard title="How Job Intelligence works">
        <ol className="ji-start-steps">
          <li>
            <strong>Every job gets a role from its title.</strong>
            <span>
              “Sr. Frontend Engineer” becomes the role “Frontend Engineer”. This
              happens on its own for every new job.
            </span>
          </li>
          <li>
            <strong>Some titles don’t match any role.</strong>
            <span>
              Open “Titles without a role” and add each title to the right role,
              or add a new role if none fits.
            </span>
          </li>
          <li>
            <strong>Check before you save.</strong>
            <span>Use “Test a title” to see which role a job title gets.</span>
          </li>
        </ol>
        <div className="cmp-actions">
          <Button asChild>
            <Link to={root + "/roles?new=1"}>Add a role</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={root + "/unmatched"}>Titles without a role</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={root + "/tester"}>Test a title</Link>
          </Button>
        </div>
      </SectionCard>
      <div className="adm-stats-grid">
        {(
          [
            [
              "Active jobs",
              metrics.active_jobs,
              "/admin/jobs?source_status=active",
            ],
            ["Jobs with a role", metrics.classified_jobs, undefined],
            ["Jobs to check", metrics.review_jobs, root + "/review"],
            ["Failed to process", metrics.failures, undefined],
          ] as [string, number, string | undefined][]
        ).map(([title, value, to]) => (
          <StatCard
            key={title}
            title={title}
            value={Number(value)}
            to={to}
            linkLabel={to ? "Open " + title.toLowerCase() : undefined}
          />
        ))}
      </div>
      <Collapsible className="ji-stack">
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="justify-self-start">
            Technical details
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="ji-stack">
          <Collapsible className="ji-stack">
            <CollapsibleTrigger asChild>
              <Button variant="outline">Operational statistics</Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <dl className="adm-record-facts">
                <div>
                  <dt>Standardized roles</dt>
                  <dd>{metrics.roles}</dd>
                </div>
                <div>
                  <dt>Active skills</dt>
                  <dd>{metrics.skills}</dd>
                </div>
                <div>
                  <dt>Queued jobs</dt>
                  <dd>{metrics.queued}</dd>
                </div>
              </dl>
            </CollapsibleContent>
          </Collapsible>
          <SectionCard title="Classification coverage">
            <strong className="ji-coverage">{metrics.coverage}%</strong>
            <p>
              {metrics.active_jobs - metrics.classified_jobs} active jobs are
              not yet confidently classified.
            </p>
            <p className="ji-help">
              Coverage measures confidently classified active jobs. Accuracy
              requires a separate labelled evaluation dataset.
            </p>
          </SectionCard>
          <Backfill
            config={config}
            changed={() => {
              resource.reload();
              changed();
            }}
          />
          <SectionCard title="Backfill progress">
            <Records
              rows={batches.map((b: Row) => ({
                ...b,
                progress:
                  Math.round((b.processed * 100) / Math.max(1, b.total)) + "%",
              }))}
              columns={[
                "status",
                "total",
                "processed",
                "successful",
                "unclassified",
                "failed",
                "progress",
                "duration_seconds",
              ]}
            />
          </SectionCard>
          <div className="ji-grid">
            <SectionCard title="Most common roles">
              <Records rows={top_roles} columns={["name", "jobs"]} />
            </SectionCard>
            <SectionCard title="Most extracted skills">
              <Records rows={top_skills} columns={["name", "jobs"]} />
            </SectionCard>
          </div>
          <Settings config={config} changed={changed} />
          <SectionCard title="Recent activity">
            <Records
              rows={recent}
              columns={["event", "title_original", "created_at"]}
            />
          </SectionCard>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
function Transfer({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const [kind, setKind] = useState<IntelligenceKind>("categories"),
    [csv, setCsv] = useState(""),
    [preview, setPreview] = useState<Row>(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(isPreview: boolean) {
    setBusy(true);
    try {
      const result = await send<Row>(`/import/${kind}`, {
        csv,
        preview: isPreview,
        expected_version: config.version,
      });
      setPreview(result);
      if (!isPreview) {
        changed();
        setMessage("Import finished. Review row-level outcomes below.");
      }
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AdminHeading
        as="h2"
        title="Import and Export"
        description="Exchange editable taxonomy CSV files with validation and row-level outcomes."
      />
      <SectionCard title="Taxonomy transfer">
        <div className="ji-toolbar">
          <Label>
            Collection
            <SelectField
              value={kind}
              onValueChange={(v) => {
                setKind(v as IntelligenceKind);
                setPreview(undefined);
              }}
            >
              {Object.keys(intelligenceFields).map((k) => (
                <SelectOption key={k} value={k}>
                  {names[k]}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <a className="adm-text-link" href={`${base}/template/${kind}`}>
            Download CSV template
          </a>
          <a className="adm-text-link" href={`${base}/export/${kind}`}>
            Export CSV
          </a>
        </div>
        <p className="ji-help">
          Use stable IDs to update records. Import parent collections first:
          categories → families → roles; skill categories → skills; then aliases
          and associations. Up to 500 rows / 110 KB per chunk.
        </p>
        <Label>
          CSV file
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              setPreview(undefined);
              if (!file) return;
              if (file.size > 110000) {
                setMessage("Choose a CSV up to 110 KB.");
                return;
              }
              setCsv(await file.text());
            }}
          />
        </Label>
        <Label>
          CSV content
          <Textarea
            value={csv}
            rows={10}
            onChange={(e) => {
              setCsv(e.target.value);
              setPreview(undefined);
            }}
          />
        </Label>
        <div className="ji-toolbar">
          <Button
            variant="outline"
            disabled={!csv || busy}
            onClick={() => run(true)}
          >
            Validate and preview
          </Button>
          {preview?.preview && (
            <Button
              disabled={busy || preview.created + preview.updated === 0}
              onClick={() => run(false)}
            >
              Import {preview.created + preview.updated} valid rows
            </Button>
          )}
        </div>
        <Notice>{message}</Notice>
      </SectionCard>
      {preview && (
        <SectionCard
          title={preview.preview ? "Import preview" : "Import summary"}
        >
          <p>
            {preview.created} creates · {preview.updated} updates ·{" "}
            {preview.failed} errors
          </p>
          <Records
            rows={preview.rows}
            columns={["row", "status", "error", "record"]}
          />
        </SectionCard>
      )}
      <SectionCard title="Import history">
        <ImportHistory />
      </SectionCard>
    </>
  );
}
function ImportHistory() {
  const [page, setPage] = useState(1),
    resource = useCompanyResource<Row>(
      base + "/activity?event=taxonomy.import&page=" + page,
    );
  return (
    <>
      <Records
        rows={resource.data?.rows ?? []}
        columns={["event", "entity_id", "details", "created_at"]}
      />
      <Pager page={page} total={resource.data?.total ?? 0} onPage={setPage} />
    </>
  );
}
type UnmatchedRow = {
  title_key: string;
  sample_title: string;
  open_jobs: number;
  companies: number;
  latest_seen: string;
  sample_companies: string[] | null;
};
type FlaggedRow = {
  role_id: string | null;
  role_name: string | null;
  title: string;
  job_role_id: string | null;
  flags: number;
  users: number;
  last_flagged_at: string;
};
/** Job titles customers marked "Not relevant", grouped by the role they chose. */
function Flagged() {
  const resource = useRetainedResource<{ rows: FlaggedRow[]; days: number }>(
    `${base}/relevance-flags`,
  );
  const data = resource.data;
  return (
    <SectionCard title="Marked not relevant">
      <p className="ji-help">
        Titles customers marked &ldquo;Not relevant&rdquo; on a job card in the
        last 90 days, grouped by the role they were browsing, most flagged
        first. A title that keeps showing up here usually needs an exclude term
        for that role in server/roles/role-rules.config.ts.
      </p>
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : !data ? (
        <LoadingSkeleton />
      ) : !data.rows.length ? (
        <EmptyState
          title="No flags yet"
          description="Customers have not marked any job as not relevant in this period."
        />
      ) : (
        <DataTable
          label="Not relevant flags"
          rows={data.rows}
          rowKey={(row) => `${row.role_id ?? "none"}:${row.title}`}
          columns={[
            {
              id: "role",
              header: "Role chosen",
              kind: "text",
              width: 200,
              cell: (row) => row.role_name ?? row.role_id ?? "None",
            },
            {
              id: "title",
              header: "Job title",
              width: "auto",
              cell: (row) => <strong>{row.title}</strong>,
            },
            {
              id: "tagged",
              header: "Job tagged as",
              kind: "identifier",
              width: 200,
              cell: (row) => row.job_role_id ?? "No role",
            },
            {
              id: "flags",
              header: "Flags",
              kind: "number",
              cell: (row) => row.flags.toLocaleString(),
            },
            {
              id: "customers",
              header: "Customers",
              kind: "number",
              cell: (row) => row.users.toLocaleString(),
            },
          ]}
        />
      )}
    </SectionCard>
  );
}
type SuggestionRow = {
  key: string;
  name: string;
  definition: string;
  example_titles: string[];
  job_count: number;
  status: "open" | "created" | "dismissed";
  role_id: string | null;
};
type AiJobRow = {
  job_id: string;
  title: string;
  role_id: string | null;
  role_name: string | null;
  ai_model: string | null;
  ai_classified_at: string | null;
  version: number;
  visibility_status: "draft" | "published" | "hidden";
  source_status: string;
  publishable: boolean;
};
type MissedTitleRow = {
  title_key: string;
  title: string;
  checked_at: string;
  open_listings: number;
};
const suggestionStatus: Record<SuggestionRow["status"], string> = {
  open: "Waiting for you",
  created: "Role created",
  dismissed: "Rejected",
};
const slugOf = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
const sameText = (a: unknown, b: unknown) =>
  String(a ?? "")
    .trim()
    .toLowerCase() ===
  String(b ?? "")
    .trim()
    .toLowerCase();
/**
 * Approve an AI role suggestion (Durga, 30 Dec 2026: "there is no option to
 * approve or decline"): edit its name and definition, choose where it sits,
 * then the role is created, its name and example titles become its job
 * titles, and stored jobs with those titles get the role in the background.
 */
function ReviewSuggestion({
  row,
  config,
  onDone,
  onReject,
}: {
  row: SuggestionRow;
  config: IntelligenceConfig;
  onDone: (message: string) => void;
  onReject: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false),
    [name, setName] = useState(row.name),
    [definition, setDefinition] = useState(row.definition),
    [category, setCategory] = useState(""),
    [family, setFamily] = useState(""),
    [isOn, setIsOn] = useState(true),
    [onboarding, setOnboarding] = useState(false),
    [importJobs, setImportJobs] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const categories = (config.categories as IntelligenceRow[])
    .filter((c) => c.is_enabled)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const families = (config.families as IntelligenceRow[])
    .filter((f) => f.category_id === category && f.is_enabled)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const slug = slugOf(name);
  const taken = (config.roles as IntelligenceRow[]).some(
    (r) => r.id === slug || r.slug === slug || sameText(r.name, name),
  );
  async function approve() {
    setBusy(true);
    setError("");
    let version = Number(config.version);
    try {
      await send("/roles", {
        id: slug,
        name: name.trim(),
        slug,
        category_id: category,
        family_id: family,
        description: definition.trim() || undefined,
        is_enabled: isOn,
        onboarding_enabled: onboarding,
        import_enabled: importJobs,
        expected_version: version,
      });
      version += 1;
      const existing = new Set(
        (config.aliases as IntelligenceRow[]).map((a) =>
          String(a.title ?? "")
            .trim()
            .toLowerCase(),
        ),
      );
      const titles = [...new Set([name.trim(), ...row.example_titles])].filter(
        (title) => title && !existing.has(title.trim().toLowerCase()),
      );
      let added = 0;
      for (const title of titles) {
        try {
          await send("/aliases", {
            role_id: slug,
            title: title.slice(0, 200),
            match_type: "normalized",
            is_enabled: true,
            expected_version: version,
          });
          version += 1;
          added += 1;
        } catch {
          // A title another role already owns stays with that role.
        }
      }
      setOpen(false);
      onDone(
        `Created ${name.trim()} with ${added} job title${added === 1 ? "" : "s"}. Stored jobs with those titles get the role in the background, and new ones ${importJobs ? "are imported" : "are not imported"} from the next scan.`,
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">
          Review
        </Button>
      </SheetTrigger>
      <SheetContent
        className="adm-theme adm-record-details"
        overlayClassName="adm-theme adm-panel-overlay"
      >
        <SheetTitle>Review “{row.name}”</SheetTitle>
        <SheetDescription>
          The same form as Add role, filled in from what the AI found. Fill in
          anything empty, change anything you like, then approve or reject. On
          approve, its name and the example titles become its job titles.
        </SheetDescription>
        <form
          className="ji-approve"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && slug && !taken && category && family) void approve();
          }}
        >
          <Label>
            Role name
            <Input
              value={name}
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
            />
          </Label>
          {taken && name.trim() && (
            <p role="alert">A role with this name already exists.</p>
          )}
          <Label>
            Definition
            <Textarea
              value={definition}
              maxLength={1000}
              onChange={(event) => setDefinition(event.target.value)}
            />
          </Label>
          <Label>
            Category
            <SelectField
              aria-label="Category"
              value={category}
              onValueChange={(value) => {
                setCategory(value);
                setFamily("");
              }}
            >
              <SelectOption value="">Choose</SelectOption>
              {categories.map((c) => (
                <SelectOption key={String(c.id)} value={String(c.id)}>
                  {String(c.name)}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <Label>
            Family
            <SelectField
              aria-label="Family"
              value={family}
              disabled={!category}
              onValueChange={setFamily}
            >
              <SelectOption value="">Choose</SelectOption>
              {families.map((f) => (
                <SelectOption key={String(f.id)} value={String(f.id)}>
                  {String(f.name)}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
          <Label className="ji-approve-check">
            <Switch checked={isOn} onCheckedChange={setIsOn} />
            On
          </Label>
          <Label className="ji-approve-check">
            <Switch checked={onboarding} onCheckedChange={setOnboarding} />
            Shown in onboarding
          </Label>
          <Label className="ji-approve-check">
            <Switch checked={importJobs} onCheckedChange={setImportJobs} />
            Import new jobs
          </Label>
          <p className="ji-help">
            Example titles: {row.example_titles.join(", ") || "none"}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="cmp-actions">
            <Button
              type="submit"
              disabled={busy || !slug || taken || !category || !family}
            >
              {busy ? "Working…" : "Approve"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onReject();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Reject
            </Button>
            <SheetClose asChild>
              <Button type="button" variant="outline" disabled={busy}>
                Cancel
              </Button>
            </SheetClose>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
/** AI role check: new roles it suggested, and the jobs it gave a role. */
function AiRoles({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const resource = useRetainedResource<{
    suggestions: SuggestionRow[];
    jobs: AiJobRow[];
    totals: { ai_roles: number; asked_24h: number };
    missed_titles?: MissedTitleRow[];
    title_totals?: { asked_24h: number; tech_24h: number };
  }>(`${base}/ai-roles`);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState("");
  const data = resource.data;
  async function markTitle(row: MissedTitleRow, tech: boolean) {
    setBusy(row.title_key);
    try {
      await send(
        `/ai-roles/tech-titles/${encodeURIComponent(row.title_key)}/${tech ? "tech" : "not-tech"}`,
        {},
      );
      setMessage(
        tech
          ? `"${row.title}" is now a tech title. Its jobs are imported at the company's next scan, within a few minutes.`
          : `"${row.title}" stays out.`,
      );
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function publish(row: AiJobRow) {
    setBusy(row.job_id);
    try {
      const result = await companyRequest<{
        succeeded: number;
        results: { success: boolean; error?: string }[];
      }>("/api/admin/jobs/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobs: [{ id: row.job_id, expected_version: row.version }],
          action: "publish",
          reason: "Approved after the AI set its role",
        }),
      });
      setMessage(
        result.succeeded
          ? `Published "${row.title}".`
          : `"${row.title}" can't be published yet: ${result.results[0]?.error ?? "something it needs is missing"}`,
      );
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function dismiss(row: SuggestionRow) {
    setBusy(row.key);
    try {
      await send(
        `/ai-roles/suggestions/${encodeURIComponent(row.key)}/dismiss`,
        {},
      );
      setMessage(`Rejected "${row.name}".`);
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy("");
    }
  }
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!data) return <LoadingSkeleton />;
  return (
    <>
      <SectionCard title="New roles the AI suggested">
        <p className="ji-help">
          The AI only maps roles, and only for jobs in review whose title fits
          no role. When a title is a real kind of job that has no role yet, it
          names and defines one here. Nothing is created by itself: Review opens
          the Add role form filled in from what the AI found, with Approve and
          Reject. {data.totals.ai_roles.toLocaleString()} jobs have a role from
          the AI; {data.totals.asked_24h.toLocaleString()} were checked in the
          last 24 hours.
        </p>
        <Notice>{message}</Notice>
        {!data.suggestions.length ? (
          <EmptyState
            title="No suggestions yet"
            description="New roles the AI suggests will show here."
          />
        ) : (
          <DataTable
            label="Suggested roles"
            rows={data.suggestions}
            rowKey={(row) => row.key}
            columns={[
              {
                id: "name",
                header: "Suggested role",
                width: 200,
                cell: (row) => <strong>{row.name}</strong>,
              },
              {
                id: "definition",
                header: "What it does",
                kind: "longText",
                width: "auto",
                cell: (row) => row.definition,
              },
              {
                id: "examples",
                header: "Example titles",
                kind: "longText",
                width: 240,
                cell: (row) => row.example_titles.join(", "),
              },
              {
                id: "jobs",
                header: "Jobs",
                kind: "number",
                cell: (row) => row.job_count.toLocaleString(),
              },
              {
                id: "status",
                header: "Status",
                kind: "status",
                width: 150,
                cell: (row) => suggestionStatus[row.status],
              },
              {
                id: "action",
                header: "",
                width: 110,
                cell: (row) =>
                  row.status === "open" ? (
                    <ReviewSuggestion
                      row={row}
                      config={config}
                      onDone={(text) => {
                        setMessage(text);
                        changed();
                        resource.reload();
                      }}
                      onReject={() => dismiss(row)}
                    />
                  ) : null,
              },
            ]}
          />
        )}
      </SectionCard>
      <SectionCard title="Jobs the AI gave a role">
        <p className="ji-help">
          The latest 100 jobs whose role was set by the AI. A title rule always
          wins over the AI, and a role you set on a job wins over both.
        </p>
        {!data.jobs.length ? (
          <EmptyState
            title="No AI roles yet"
            description="Jobs will show here once the AI role check runs."
          />
        ) : (
          <DataTable
            label="Jobs with an AI role"
            rows={data.jobs}
            rowKey={(row) => row.job_id}
            columns={[
              {
                id: "title",
                header: "Job title",
                width: "auto",
                cell: (row) => (
                  <Link
                    className="adm-text-link"
                    to={`/admin/jobs/${row.job_id}`}
                  >
                    {row.title}
                  </Link>
                ),
              },
              {
                id: "role",
                header: "Role set by AI",
                width: 220,
                cell: (row) => row.role_name ?? row.role_id ?? "None",
              },
              {
                id: "when",
                header: "Checked",
                kind: "date",
                width: 180,
                cell: (row) =>
                  row.ai_classified_at
                    ? new Date(row.ai_classified_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "—",
              },
              {
                id: "published",
                header: "On the site",
                width: 200,
                cell: (row) =>
                  row.visibility_status === "published" ? (
                    "Published"
                  ) : row.source_status !== "active" ? (
                    "Closed"
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === row.job_id}
                      title={
                        row.publishable
                          ? "Everything it needs is there; the next scan publishes it, or publish it now"
                          : "Something it needs is missing; publishing shows what"
                      }
                      onClick={() => publish(row)}
                    >
                      Approve and publish
                    </Button>
                  ),
              },
            ]}
          />
        )}
      </SectionCard>
      <SectionCard title="Possibly missed tech titles">
        <p className="ji-help">
          Only tech jobs are imported. A title that fits no role is still
          imported when it has a clear tech word, or when the AI says it is a
          tech job. These titles were not imported because the AI and the words
          disagree: a word that is often tech but the AI said no, or no tech
          word but the AI said yes. If one is a tech job, choose "This is tech"
          and its jobs are imported at the company's next scan.{" "}
          {(data.title_totals?.asked_24h ?? 0).toLocaleString()} titles were
          checked in the last 24 hours, and{" "}
          {(data.title_totals?.tech_24h ?? 0).toLocaleString()} were tech.
        </p>
        {!data.missed_titles?.length ? (
          <EmptyState
            title="Nothing to check"
            description="Titles the AI was unsure about will show here."
          />
        ) : (
          <DataTable
            label="Possibly missed tech titles"
            rows={data.missed_titles}
            rowKey={(row) => row.title_key}
            columns={[
              {
                id: "title",
                header: "Job title",
                width: "auto",
                cell: (row) => <strong>{row.title}</strong>,
              },
              {
                id: "open",
                header: "Open jobs",
                kind: "number",
                cell: (row) => row.open_listings.toLocaleString(),
              },
              {
                id: "when",
                header: "Checked",
                kind: "date",
                width: 180,
                cell: (row) =>
                  new Date(row.checked_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
              },
              {
                id: "action",
                header: "",
                width: 230,
                cell: (row) => (
                  <span className="flex items-center gap-1">
                    <Button
                      size="sm"
                      disabled={busy === row.title_key}
                      onClick={() => markTitle(row, true)}
                    >
                      This is tech
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === row.title_key}
                      onClick={() => markTitle(row, false)}
                    >
                      Not tech
                    </Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </SectionCard>
    </>
  );
}
function Unmatched({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [choice, setChoice] = useState<Record<string, string>>({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState("");
  const resource = useRetainedResource<{
    rows: UnmatchedRow[];
    total_titles: number;
    total_jobs: number;
    page: number;
    page_size: number;
  }>(`${base}/unmatched-titles?q=${encodeURIComponent(search)}&page=${page}`);
  const roles = config.roles.filter((role) => role.is_enabled);
  async function addAlias(row: UnmatchedRow) {
    const role = choice[row.title_key];
    if (!role) return setMessage("Choose a role for this title first.");
    setBusy(row.title_key);
    try {
      await send("/aliases", {
        role_id: role,
        title: row.sample_title,
        match_type: "normalized",
        is_enabled: true,
        expected_version: config.version,
      });
      setMessage(
        `"${row.sample_title}" added to ${roles.find((r) => r.id === role)?.name ?? "the role"}. Stored jobs with this title are reclassified in the background, and matching companies are re-synced first.`,
      );
      changed();
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy("");
    }
  }
  const data = resource.data;
  return (
    <SectionCard title="Unmatched titles">
      <p className="ji-help">
        Open jobs from every tracked career page whose title matched no role,
        grouped by title, most common first. Add a title to a role as an alias
        and stored jobs are reclassified without scraping again. Check this list
        weekly to catch new job titles.
      </p>
      <form
        className="ji-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(q);
        }}
      >
        <Label>
          Search titles
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="e.g. designer"
          />
        </Label>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      <Notice>{message}</Notice>
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : !data ? (
        <LoadingSkeleton />
      ) : !data.rows.length ? (
        <EmptyState
          title="No unmatched titles"
          description="Every open listed job matches a role, or no listings have been recorded yet. Listings are recorded on each company sync."
        />
      ) : (
        <>
          <p className="ji-help">
            {data.total_titles.toLocaleString()} titles ·{" "}
            {data.total_jobs.toLocaleString()} open jobs
          </p>
          <DataTable
            label="Unmatched titles"
            rows={data.rows}
            rowKey={(row) => row.title_key}
            columns={[
              {
                id: "title",
                header: "Title",
                width: "auto",
                cell: (row) => (
                  <>
                    <strong>{row.sample_title}</strong>
                    {row.sample_companies?.length ? (
                      <div className="ji-help">
                        {row.sample_companies.join(", ")}
                      </div>
                    ) : null}
                  </>
                ),
              },
              {
                id: "jobs",
                header: "Open jobs",
                kind: "number",
                cell: (row) => row.open_jobs.toLocaleString(),
              },
              {
                id: "companies",
                header: "Companies",
                kind: "number",
                cell: (row) => row.companies.toLocaleString(),
              },
              {
                id: "add",
                header: "Add to role",
                kind: "actions",
                width: 340,
                cell: (row) => (
                  <div className="ji-toolbar">
                    <SelectField
                      aria-label={`Role for ${row.sample_title}`}
                      value={choice[row.title_key] ?? ""}
                      onValueChange={(value) =>
                        setChoice((prev) => ({
                          ...prev,
                          [row.title_key]: value,
                        }))
                      }
                    >
                      <SelectOption value="">Choose role</SelectOption>
                      {roles.map((role) => (
                        <SelectOption key={role.id} value={role.id}>
                          {role.name}
                        </SelectOption>
                      ))}
                    </SelectField>
                    <Button
                      size="sm"
                      disabled={!!busy || !choice[row.title_key]}
                      onClick={() => addAlias(row)}
                    >
                      Add alias
                    </Button>
                  </div>
                ),
              },
            ]}
          />
          <Pager page={data.page} total={data.total_titles} onPage={setPage} />
        </>
      )}
    </SectionCard>
  );
}
export default function IntelligencePage() {
  const { pathname, search } = useLocation(),
    tableView = new URLSearchParams(search).get("view") === "table",
    navigate = useNavigate(),
    { id } = useParams(),
    section =
      pathname.slice(root.length).split("/").filter(Boolean)[0] ?? "overview",
    resource = useCompanyResource<IntelligenceConfig & { conflicts: Row }>(
      base + "/configuration",
    );
  const [retained, setRetained] = useState<typeof resource.data>();
  useEffect(() => {
    if (resource.data) setRetained(resource.data);
  }, [resource.data]);
  const config = resource.data ?? retained;
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!config) return <LoadingSkeleton />;
  if (id && (section === "roles" || section === "skills")) {
    return (
      <div className="ji-workspace">
        {(config.conflicts.aliases.length > 0 ||
          config.conflicts.skills.length > 0) && (
          <Notice>
            {config.conflicts.aliases.length} overlapping title aliases ·{" "}
            {config.conflicts.skills.length} conflicting skill aliases. Inspect
            aliases on role and skill detail pages.
          </Notice>
        )}
        <Detail
          key={id}
          kind={section}
          id={id}
          config={config}
          changed={resource.reload}
        />
      </div>
    );
  }
  const isKnownTab = intelligenceTabs.some(([key]) => key === section);
  let content: ReactNode;
  if (section === "overview")
    content = <Overview config={config} changed={resource.reload} />;
  else if (section === "tester") content = <Tester config={config} />;
  else if (section === "review")
    content = <Review config={config} changed={resource.reload} />;
  else if (section === "transfer")
    content = <Transfer config={config} changed={resource.reload} />;
  else if (section === "unmatched")
    content = <Unmatched config={config} changed={resource.reload} />;
  else if (section === "flagged") content = <Flagged />;
  else if (section === "ai-roles")
    content = <AiRoles config={config} changed={resource.reload} />;
  else if (section === "role-jobs") content = <RoleJobs config={config} />;
  else if (section === "roles" && !tableView)
    content = (
      <>
        <div className="rb-heading">
          <AdminHeading
            as="h2"
            title="Roles"
            description="Pick a role, then drag the job titles and skills that belong to it. Every change is versioned and recorded in activity history."
          />
          <Link className="adm-text-link" to={`${root}/roles?view=table`}>
            Table view
          </Link>
        </div>
        <RoleBuilder config={config} changed={resource.reload} />
      </>
    );
  else if (
    ["categories", "families", "roles", "skills", "rules"].includes(section)
  )
    content = (
      <>
        <div className="rb-heading">
          <AdminHeading
            as="h2"
            title={names[section]}
            description="Configure the shared job taxonomy. Changes are versioned and recorded in activity history."
          />
          {section === "roles" && (
            <Link className="adm-text-link" to={`${root}/roles`}>
              Visual builder
            </Link>
          )}
        </div>
        <Collection
          key={section}
          kind={section as IntelligenceKind}
          config={config}
          changed={resource.reload}
        />
        {section === "skills" && (
          <Collection
            kind="skill_categories"
            config={config}
            changed={resource.reload}
          />
        )}
      </>
    );
  else
    content = (
      <EmptyState
        title="Page not found"
        description="Choose a Job Intelligence tab or return to Overview."
      >
        <Link className="adm-text-link" to={root}>
          Return to Job Intelligence
        </Link>
      </EmptyState>
    );
  return (
    <div className="ji-workspace">
      <AdminPageHeader
        title="Job Intelligence"
        description="Give every job a clear role, like “Frontend Engineer”, so job seekers find the right jobs."
      />
      {(config.conflicts.aliases.length > 0 ||
        config.conflicts.skills.length > 0) && (
        <Notice>
          {config.conflicts.aliases.length} overlapping title aliases ·{" "}
          {config.conflicts.skills.length} conflicting skill aliases. Inspect
          aliases on role and skill detail pages.
        </Notice>
      )}
      {isKnownTab ? (
        <Tabs
          value={section}
          onValueChange={(next) =>
            navigate(next === "overview" ? root : `${root}/${next}`)
          }
        >
          <TabsList
            variant="line"
            className="ji-tabs"
            aria-label="Job Intelligence sections"
          >
            {primaryTabs.map(([key, label]) => (
              <TabsTrigger
                key={key}
                value={key}
                id={`ji-tab-${key}`}
                aria-controls="ji-panel"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <nav className="ji-more" aria-label="More Job Intelligence tools">
            <span>More:</span>
            {moreTabs.map(([key, label]) => (
              <Link
                key={key}
                to={`${root}/${key}`}
                aria-current={section === key ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <TabsContent
            value={section}
            id="ji-panel"
            aria-labelledby={`ji-tab-${section}`}
            className="ji-stack"
          >
            {content}
          </TabsContent>
        </Tabs>
      ) : (
        content
      )}
    </div>
  );
}
