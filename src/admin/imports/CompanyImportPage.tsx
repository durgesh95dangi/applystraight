import { Alert, AlertDescription } from "@/components/ui/alert";
import { EmptyState } from "../components/Page";
import { RecordDetails } from "@/admin/components/RecordDetails";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Checkbox } from "@/components/ui/checkbox";
import { useEffect, useState, type FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { AdminPageHeader, SectionCard, ErrorState } from "../components/Page";
import { ActiveFilters, FilterDrawer } from "../components/FilterDrawer";
import { LiveSearchForm } from "../components/LiveSearchForm";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  importFields,
  importDefaults,
  mappingSuggestions,
} from "../../shared/imports";
import "../synchronization.css";
type Row = Record<string, any>;
function Paging({
  page,
  total,
  size,
  onChange,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}) {
  return (
    <nav className="cmp-pagination" aria-label="Import pages">
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </Button>
      <span>
        Page {page} · {total} rows
      </span>
      <Button
        variant="outline"
        disabled={page * size >= total}
        onClick={() => onChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
export default function CompanyImportPage() {
  const { id } = useParams(),
    navigate = useNavigate(),
    [params, setParams] = useSearchParams(),
    path = id
      ? "/api/admin/company-imports/" + id + "?" + params
      : "/api/admin/company-imports?" + params,
    request = useCompanyResource<Row>(path),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [mapping, setMapping] = useState<Record<string, string>>({});
  const [retained, setRetained] = useState<{ path: string; data: Row }>();
  useEffect(() => {
    if (request.data) setRetained({ path, data: request.data });
  }, [path, request.data]);
  const resource = {
    ...request,
    data: request.data ?? (retained?.path === path ? retained.data : undefined),
  };
  function setRowFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setParams(next);
  }
  const history = !id && window.location.pathname.endsWith("/history"),
    batch = resource.data?.batch;
  useEffect(() => {
    if (batch?.column_mapping) setMapping(batch.column_mapping);
  }, [batch?.id, batch?.version]);
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => resource.reload(), 3000);
    return () => clearInterval(timer);
  }, [id, resource.reload]);
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const file = new FormData(event.currentTarget).get("file");
      if (!(file instanceof File)) throw new Error("Choose a CSV file.");
      const response = await companyRequest<{ id: string }>(
        "/api/admin/company-imports",
        {
          method: "POST",
          headers: {
            "Content-Type": file.type || "text/csv",
            "X-Filename": encodeURIComponent(file.name),
          },
          body: file,
        },
      );
      navigate("/admin/companies/import/" + response.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function action(name: string, input: Row = {}) {
    setBusy(true);
    setError("");
    try {
      await companyRequest("/api/admin/company-imports/" + id + "/" + name, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      resource.reload();
      setSelected([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      preferences: Row = {};
    for (const [key, value] of Object.entries(importDefaults))
      preferences[key] =
        typeof value === "boolean"
          ? form.get(key) === "on"
          : key === "update_fields"
            ? String(form.get(key) || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : form.get(key);
    void action("confirm", { preferences, version: batch!.version });
  }
  return (
    <>
      <AdminPageHeader
        title={
          id
            ? "Company import details"
            : history
              ? "Company import history"
              : "Import companies"
        }
        description="Preview and confirm company records before background processing. Existing company data is preserved by default."
        children={
          <Link
            className="adm-text-link"
            to={
              history
                ? "/admin/companies/import"
                : "/admin/companies/import/history"
            }
          >
            {history ? "Import a CSV" : "Import history"}
          </Link>
        }
      />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {resource.error && (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      )}
      {!id && !history && (
        <SectionCard
          title="Upload companies CSV"
          description="UTF-8 CSV supports quoted commas and multiline descriptions. Up to 10 MB and 10,000 rows, subject to configured limits."
        >
          <a
            className="adm-text-link"
            href="/api/admin/company-imports/template"
            download
          >
            Download CSV template
          </a>
          <form className="cmp-filters" onSubmit={upload}>
            <Label>
              CSV file
              <Input type="file" name="file" accept=".csv,text/csv" required />
            </Label>
            <Button disabled={busy}>Upload CSV</Button>
          </form>
          <p>
            The template contains a fictional company. Replace it before
            importing. This upload creates only temporary staging records.
          </p>
        </SectionCard>
      )}
      {history && resource.data && (
        <SectionCard
          className="adm-desktop-list"
          title="Previous imports"
          action={
            <span className="adm-list-result">
              {resource.data.total.toLocaleString()} import batches
            </span>
          }
        >
          <div className="cmp-table-scroll">
            <Table containerClassName="contents" className="cmp-table">
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Processed / Total</TableHead>

                  <TableHead>Failed rows</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resource.data.items.map((item: Row) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.filename}</TableCell>
                    <TableCell>{item.status}</TableCell>
                    <TableCell>
                      {item.processed_rows} / {item.total_rows}
                    </TableCell>

                    <TableCell>{item.failed_rows}</TableCell>
                    <TableCell>
                      {new Date(item.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" asChild>
                        <Link to={"/admin/companies/import/" + item.id}>
                          Details
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!resource.data.total && (
            <EmptyState
              title="No company imports recorded."
              description="Upload a CSV to add companies and configure their ATS boards."
            >
              <Button asChild>
                <Link to="/admin/companies/import">Import a CSV</Link>
              </Button>
            </EmptyState>
          )}
          <Paging
            page={resource.data.page}
            total={resource.data.total}
            size={25}
            onChange={(page) => {
              const p = new URLSearchParams(params);
              p.set("page", String(page));
              setParams(p);
            }}
          />
        </SectionCard>
      )}
      {id && batch && (
        <>
          <SectionCard title={batch.filename}>
            <p role="status">
              Import status: {batch.status} · {batch.processed_rows} /{" "}
              {batch.total_rows} rows processed
            </p>
            <div className="cmp-actions">
              {[
                "companies_created",
                "companies_updated",
                "companies_reused",
                "boards_created",
                "boards_reused",
                "skipped_rows",
                "failed_rows",
              ].map((key) => (
                <p key={key}>
                  {key.replaceAll("_", " ")}: <strong>{batch[key]}</strong>
                </p>
              ))}
            </div>
            <p>{batch.error_summary}</p>
            <div className="cmp-actions">
              <a
                className="adm-text-link"
                href={"/api/admin/company-imports/" + id + "/export"}
                download
              >
                Download import results
              </a>
              <a
                className="adm-text-link"
                href={
                  "/api/admin/company-imports/" + id + "/export?invalid=true"
                }
                download
              >
                Download invalid or failed rows
              </a>
              {[
                "uploaded",
                "preview",
                "pending",
                "running",
                "validating",
              ].includes(batch.status) && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => action("cancel")}
                >
                  Cancel pending work
                </Button>
              )}
              {["partial", "failed", "cancelled"].includes(batch.status) &&
                batch.confirmed_at && (
                  <Button disabled={busy} onClick={() => action("retry")}>
                    Retry failed rows
                  </Button>
                )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => action("retry-connections")}
              >
                Retry failed connections
              </Button>
            </div>
          </SectionCard>
          {["uploaded", "preview"].includes(batch.status) && (
            <SectionCard title="Map CSV columns">
              <div className="cmp-filters">
                {importFields.map((field) => (
                  <Label key={field}>
                    {field.replaceAll("_", " ")}
                    <SelectField
                      value={mapping[field] ?? ""}
                      onValueChange={(value) =>
                        setMapping((previous) => {
                          const next = { ...previous };
                          if (value) next[field] = value;
                          else delete next[field];
                          return next;
                        })
                      }
                    >
                      <SelectOption value="">Ignore column</SelectOption>
                      {batch.headers.map((header: string) => (
                        <SelectOption key={header} value={header}>
                          {header}
                        </SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                ))}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setMapping(mappingSuggestions(batch.headers))}
                >
                  Suggest mappings
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => action("validate", { mapping })}
                >
                  Validate mapped records
                </Button>
              </div>
            </SectionCard>
          )}
          {resource.data?.summary && (
            <SectionCard
              className="adm-desktop-list"
              title="Import preview"
              action={
                <span className="adm-list-result">
                  {resource.data.total.toLocaleString()} matching rows
                </span>
              }
            >
              <div className="cmp-actions">
                {Object.entries(resource.data.summary).map(([key, value]) => (
                  <p key={key}>
                    {key.replaceAll("_", " ")}: <strong>{String(value)}</strong>
                  </p>
                ))}
              </div>
              <div className="adm-list-toolbar">
                <LiveSearchForm
                  inputId="import-preview-search"
                  label="Search preview"
                  placeholder="Search preview"
                  value={params.get("q") ?? ""}
                  onSearch={(q) => setRowFilter("q", q)}
                />
                <FilterDrawer
                  title="Filter rows"
                  params={params}
                  count={params.get("status") ? 1 : 0}
                  onApply={(form) =>
                    setRowFilter("status", String(form.get("status") ?? ""))
                  }
                >
                  {(values) => (
                    <Label>
                      Row status
                      <SelectField
                        name="status"
                        defaultValue={values.get("status") ?? ""}
                      >
                        <SelectOption value="">All rows</SelectOption>
                        {[
                          "valid",
                          "invalid",
                          "duplicate",
                          "conflict",
                          "completed",
                          "failed",
                          "excluded",
                        ].map((status) => (
                          <SelectOption key={status}>{status}</SelectOption>
                        ))}
                      </SelectField>
                    </Label>
                  )}
                </FilterDrawer>
              </div>
              <ActiveFilters
                items={
                  params.get("status")
                    ? [
                        {
                          key: "status",
                          label: "Row status",
                          value: params.get("status")!,
                        },
                      ]
                    : []
                }
                onRemove={(key) => setRowFilter(key, "")}
                onClear={() => setParams(new URLSearchParams())}
              />
              {batch.status === "preview" && (
                <div className="cmp-actions">
                  <Button
                    disabled={busy || !selected.length}
                    onClick={() =>
                      action("exclude", { row_ids: selected, excluded: true })
                    }
                  >
                    Exclude selected rows
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy || !selected.length}
                    onClick={() =>
                      action("exclude", { row_ids: selected, excluded: false })
                    }
                  >
                    Include selected rows
                  </Button>
                </div>
              )}
              <div className="cmp-table-scroll">
                <Table containerClassName="contents" className="cmp-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Company / Website</TableHead>

                      <TableHead>Provider / Board / Region</TableHead>

                      <TableHead>Validation / Processing</TableHead>
                      <TableHead>Errors / Warnings</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resource.data.rows.map((row: Row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="adm-selected-identity">
                            <Checkbox
                              aria-label={"Select import row " + row.row_number}
                              checked={selected.includes(row.id)}
                              onCheckedChange={(checked) =>
                                setSelected((old) =>
                                  checked === true
                                    ? [...old, row.id]
                                    : old.filter((id) => id !== row.id),
                                )
                              }
                            />
                            <div>
                              <small>
                                {row.row_number}
                                {row.is_excluded ? " · Excluded" : ""}
                              </small>
                              {row.validated_input?.company.name ??
                                row.source_values[mapping.company_name]}
                              <br />
                              {row.validated_input?.company.website_url ??
                                row.source_values[mapping.website_url]}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          {row.validated_input?.board?.provider ?? "Unknown"}
                          <br />
                          {row.validated_input?.board?.board_identifier ??
                            "—"}{" "}
                          · {row.validated_input?.board?.api_region ?? "—"}
                        </TableCell>

                        <TableCell>
                          {row.validation_status} / {row.processing_status}
                        </TableCell>
                        <TableCell>
                          {row.error_message}
                          <br />
                          {row.warnings.join(" ")}
                        </TableCell>
                        <TableCell>
                          <RecordDetails
                            title={String(row.name ?? row.id ?? "Record")}
                            data={row}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Paging
                page={resource.data.page}
                total={resource.data.total}
                size={50}
                onChange={(page) => {
                  const p = new URLSearchParams(params);
                  p.set("page", String(page));
                  setParams(p);
                }}
              />
            </SectionCard>
          )}
          {batch.status === "preview" && (
            <SectionCard title="Confirm import preferences">
              <form className="cmp-filters" onSubmit={confirm}>
                {Object.entries(importDefaults).map(([key, value]) => (
                  <Label
                    key={key}
                    className={
                      typeof value === "boolean" ? "sync-check" : undefined
                    }
                  >
                    {key.replaceAll("_", " ")}
                    {typeof value === "boolean" ? (
                      <Checkbox name={key} defaultChecked={value} />
                    ) : key === "existing_companies" ? (
                      <SelectField name={key} defaultValue={String(value)}>
                        <SelectOption value="reuse">
                          Preserve companies and add boards
                        </SelectOption>
                        <SelectOption value="skip">
                          Skip existing companies
                        </SelectOption>
                        <SelectOption value="update">
                          Update selected nonempty fields
                        </SelectOption>
                      </SelectField>
                    ) : key === "publication_policy" ? (
                      <SelectField name={key} defaultValue={String(value)}>
                        <SelectOption value="inherit">
                          Use existing publication policy
                        </SelectOption>
                        <SelectOption value="draft">
                          Keep new jobs as drafts
                        </SelectOption>
                        <SelectOption value="auto">
                          Publish eligible new jobs
                        </SelectOption>
                      </SelectField>
                    ) : (
                      <Input
                        type="text"
                        name={key}
                        defaultValue={
                          Array.isArray(value) ? value.join(",") : value
                        }
                      />
                    )}
                  </Label>
                ))}
                <p>
                  Update fields are comma separated: name, careers_url,
                  industry, company_size, headquarters_city,
                  headquarters_country, linkedin_url, logo_url, description,
                  internal_notes. Empty fields never overwrite existing values.
                  Inactive companies remain inactive.
                </p>
                <Button disabled={busy}>
                  Confirm and start background import
                </Button>
              </form>
            </SectionCard>
          )}
          <SectionCard title="Downstream verification and synchronization">
            <p>
              Company import completion is separate from connection testing and
              job synchronization. You may leave this page; all progress is
              persistent.
            </p>
            {resource.data?.tasks.map((task: Row, index: number) => (
              <p key={index}>
                {task.kind.replaceAll("_", " ")} · {task.status}: {task.count}
              </p>
            ))}
            {resource.data?.synchronizations.map((run: Row, index: number) => (
              <p key={index}>
                Synchronization {run.status}: {run.runs} · Jobs discovered:{" "}
                {run.jobs_discovered}
              </p>
            ))}
            <Link to="/admin/sync">Open synchronization history</Link>
          </SectionCard>
        </>
      )}
    </>
  );
}
