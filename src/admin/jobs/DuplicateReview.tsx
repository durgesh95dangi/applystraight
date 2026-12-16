import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Input } from "@/components/ui/input";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/button";
import type {
  DuplicateCandidate,
  JobDetail,
} from "../../shared/job-management";
import { atsProviderIds } from "../../shared/ats";
import { companyRequest, useCompanyResource } from "../companies/api";
import {
  ActiveFilters,
  FilterDrawer,
  type FilterChip,
} from "../components/FilterDrawer";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  SectionCard,
} from "../components/Page";
import { CompanyLoading } from "../companies/components";
import {
  CompanyChoice,
  ConfirmOperation,
  JobViews,
  date,
  show,
} from "./JobControls";
function Comparison({
  pair,
  onSaved,
}: {
  pair: DuplicateCandidate;
  onSaved: () => void;
}) {
  const first = useCompanyResource<JobDetail>("/api/admin/jobs/" + pair.job_id),
    second = useCompanyResource<JobDetail>(
      "/api/admin/jobs/" + pair.candidate_job_id,
    ),
    [canonical, setCanonical] = useState(pair.job_id),
    [decision, setDecision] = useState<string | null>(null);
  if (first.loading || second.loading) return <CompanyLoading />;
  if (first.error || second.error)
    return (
      <ErrorState
        description={(first.error ?? second.error)!.message}
        onRetry={() => {
          first.reload();
          second.reload();
        }}
      />
    );
  if (!first.data || !second.data) return null;
  const a = first.data,
    b = second.data,
    fields = [
      ["Job title", a.effective.title_normalized, b.effective.title_normalized],
      ["Company", a.job.company_name, b.job.company_name],
      ["Role", a.effective.normalized_role, b.effective.normalized_role],
      ["Locations", a.effective.locations, b.effective.locations],
      ["Employment", a.effective.employment_type, b.effective.employment_type],
      ["Workplace", a.effective.workplace_type, b.effective.workplace_type],
      [
        "Description",
        a.effective.description_text,
        b.effective.description_text,
      ],
      ["Application URL", a.effective.apply_url, b.effective.apply_url],
      ["Requisition ID", a.job.requisition_id, b.job.requisition_id],
      [
        "Posted on career page",
        date(a.job.source_published_at),
        date(b.job.source_published_at),
      ],
      [
        "First discovered",
        date(a.job.first_seen_at),
        date(b.job.first_seen_at),
      ],
      ["Provider", a.job.source_provider, b.job.source_provider],
      ["Source status", a.job.source_status, b.job.source_status],
      ["Visibility", a.job.visibility_status, b.job.visibility_status],
    ];
  return (
    <SectionCard
      title="Side-by-side job comparison"
      description="Matching fields support review; the rule score is not proof that these are the same vacancy."
    >
      <div
        className="cmp-table-scroll"
        role="region"
        aria-label="Duplicate comparison"
        tabIndex={0}
      >
        <Table containerClassName="contents" className="job-comparison">
          <TableHeader>
            <TableRow>
              <TableHead>Field</TableHead>
              <TableHead>
                <Link to={"/admin/jobs/" + a.job.id}>
                  {a.effective.title_normalized}
                </Link>
              </TableHead>
              <TableHead>
                <Link to={"/admin/jobs/" + b.job.id}>
                  {b.effective.title_normalized}
                </Link>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map(([label, x, y]) => (
              <TableRow
                key={String(label)}
                data-different={JSON.stringify(x) !== JSON.stringify(y)}
              >
                <TableHead scope="row">
                  {String(label)}
                  <small>
                    {" "}
                    ·{" "}
                    {JSON.stringify(x) === JSON.stringify(y)
                      ? "matches"
                      : "differs"}
                  </small>
                </TableHead>
                <TableCell>{show(x)}</TableCell>
                <TableCell>{show(y)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Label>
        Canonical job
        <SelectField
          aria-label="Canonical job"
          value={canonical}
          onValueChange={(value) => setCanonical(value)}
        >
          <SelectOption value={a.job.id}>
            {a.effective.title_normalized} · {a.job.source_provider}
          </SelectOption>
          <SelectOption value={b.job.id}>
            {b.effective.title_normalized} · {b.job.source_provider}
          </SelectOption>
        </SelectField>
      </Label>
      <p>
        Both source records remain stored. The secondary job is suppressed.
        Existing duplicate groups are flattened to one canonical root.
      </p>
      <div className="cmp-actions">
        {[
          ["confirm", "Confirm Duplicate"],
          ["dismiss", "Dismiss Candidate"],
          ["reopen", "Reopen Review"],
        ].map(([action, label]) => (
          <Button
            key={action}
            variant={action === "confirm" ? "default" : "outline"}
            disabled={pair.review_status === "pending" && action === "reopen"}
            onClick={() => setDecision(action)}
          >
            {label}
          </Button>
        ))}
      </div>
      {decision && (
        <ConfirmOperation
          title={decision + " duplicate decision?"}
          description="This decision preserves source identities and history. Reopening reverses this pair’s confirmed relationship and recalculates the remaining groups."
          onClose={() => setDecision(null)}
          onConfirm={async (why) => {
            await companyRequest("/api/admin/jobs/duplicates/" + pair.id, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                expected_version: pair.version,
                action: decision,
                canonical_job_id:
                  decision === "confirm" ? canonical : undefined,
                reason: why,
              }),
            });
            onSaved();
          }}
        />
      )}
    </SectionCard>
  );
}
function DrawerCompanyChoice({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  return <CompanyChoice value={value} onChange={setValue} />;
}
export default function DuplicateReview() {
  const [params, setParams] = useSearchParams(),
    [pair, setPair] = useState<DuplicateCandidate | null>(null),
    resource = useCompanyResource<{
      items: DuplicateCandidate[];
      total: number;
      page: number;
      pages: number;
    }>("/api/admin/jobs/duplicates?" + params),
    drawerKeys = ["company_id", "provider", "min_score"] as const,
    drawerCount =
      (params.get("company_id") ? 1 : 0) +
      (params.get("provider") ? 1 : 0) +
      (params.get("min_score") && params.get("min_score") !== "0" ? 1 : 0),
    activeFilters: FilterChip[] = [
      ...(params.has("status") && params.get("status") !== "pending"
        ? [
            {
              key: "status",
              label: "Review status",
              value: params.get("status") || "All reviews",
            },
          ]
        : []),
      ...(params.get("company_id")
        ? [
            {
              key: "company_id",
              label: "Company",
              value: params.get("company_id")!,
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
      ...(params.get("min_score") && params.get("min_score") !== "0"
        ? [
            {
              key: "min_score",
              label: "Minimum match score",
              value: params.get("min_score")!,
            },
          ]
        : []),
    ];
  function filters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === "string") next.set(key, value);
    next.delete("page");
    setParams(next);
    setPair(null);
  }
  return (
    <>
      <AdminPageHeader
        title="Duplicate Review"
        description="Compare potential matches, preserve source records and select reversible canonical relationships."
      />
      <JobViews active="duplicates" />
      <SectionCard
        className="adm-desktop-list"
        title="Potential duplicate candidates"
        action={
          <span className="adm-list-result">
            {resource.loading
              ? "Loading candidates…"
              : resource.data
                ? resource.data.total.toLocaleString() + " matching candidates"
                : "Candidates unavailable"}
          </span>
        }
      >
        <div className="adm-list-toolbar">
          <form
            className="adm-table-actions"
            key={params.toString()}
            onSubmit={filters}
          >
            <Label className="adm-list-sort">
              Review status
              <SelectField
                aria-label="Review status"
                name="status"
                defaultValue={params.get("status") ?? "pending"}
              >
                <SelectOption value="">All reviews</SelectOption>
                {["pending", "confirmed", "dismissed"].map((status) => (
                  <SelectOption key={status}>{status}</SelectOption>
                ))}
              </SelectField>
            </Label>
            <Button type="submit" variant="outline">
              Apply filters
            </Button>
          </form>
          <div className="adm-table-actions">
            <FilterDrawer
              title="Duplicate filters"
              description="Narrow potential duplicate candidates by company, ATS provider, and match score."
              params={params}
              count={drawerCount}
              onApply={(data) => {
                const next = new URLSearchParams(params);
                for (const key of drawerKeys) {
                  const value = String(data.get(key) ?? "").trim();
                  if (value && !(key === "min_score" && value === "0"))
                    next.set(key, value);
                  else next.delete(key);
                }
                next.delete("page");
                setParams(next);
                setPair(null);
              }}
            >
              {(values) => (
                <>
                  <DrawerCompanyChoice
                    initialValue={values.get("company_id") ?? ""}
                  />
                  <Label>
                    Provider
                    <SelectField
                      aria-label="Provider"
                      name="provider"
                      defaultValue={values.get("provider") ?? ""}
                    >
                      <SelectOption value="">All providers</SelectOption>
                      {[...atsProviderIds, "manual"].map((provider) => (
                        <SelectOption key={provider}>{provider}</SelectOption>
                      ))}
                    </SelectField>
                  </Label>
                  <Label>
                    Minimum match score
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      name="min_score"
                      defaultValue={values.get("min_score") ?? "0"}
                    />
                  </Label>
                </>
              )}
            </FilterDrawer>
          </div>
        </div>
        <ActiveFilters
          items={activeFilters}
          onRemove={(key) => {
            const next = new URLSearchParams(params);
            next.delete(key);
            next.delete("page");
            setParams(next);
            setPair(null);
          }}
          onClear={() => {
            const next = new URLSearchParams();
            if (params.has("job_id")) next.set("job_id", params.get("job_id")!);
            setParams(next);
            setPair(null);
          }}
        />
        {resource.loading ? (
          <CompanyLoading />
        ) : resource.error ? (
          <ErrorState
            description={resource.error.message}
            onRetry={resource.reload}
          />
        ) : resource.data?.items.length ? (
          <div
            className="cmp-table-scroll"
            role="region"
            aria-label="Duplicate candidates"
            tabIndex={0}
          >
            <Table containerClassName="contents" className="cmp-table">
              <TableHeader>
                <TableRow>
                  {[
                    "Company / records",
                    "Providers",
                    "Score",
                    "Review",
                    "Action",
                  ].map((label) => (
                    <TableHead key={label}>{label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {resource.data.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      {item.company_name}
                      <p>{item.job_title}</p>
                      <p>{item.candidate_title}</p>
                    </TableCell>
                    <TableCell>
                      {item.source_provider} / {item.candidate_provider}
                    </TableCell>

                    <TableCell>{item.match_score}</TableCell>

                    <TableCell>{item.review_status}</TableCell>
                    <TableCell>
                      <Button variant="outline" onClick={() => setPair(item)}>
                        Compare jobs
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState
            title="No duplicate candidates match"
            description="Review another status, change the filters, or return after importing jobs."
          />
        )}
        {resource.data && (
          <nav className="cmp-pagination" aria-label="Duplicate pages">
            <Button
              variant="outline"
              disabled={resource.data.page <= 1}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("page", String(resource.data!.page - 1));
                setParams(next);
              }}
            >
              Previous
            </Button>
            <span className="cmp-page-status">
              {resource.data.total.toLocaleString()} candidates · Page{" "}
              {resource.data.page} of {resource.data.pages}
            </span>
            <Button
              variant="outline"
              disabled={resource.data.page >= resource.data.pages}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set("page", String(resource.data!.page + 1));
                setParams(next);
              }}
            >
              Next
            </Button>
          </nav>
        )}
      </SectionCard>
      {pair && (
        <Comparison
          key={pair.id + ":" + pair.version}
          pair={pair}
          onSaved={() => {
            setPair(null);
            resource.reload();
          }}
        />
      )}
    </>
  );
}
