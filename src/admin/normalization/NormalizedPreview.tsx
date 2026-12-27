import { ExternalIcon } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { FilterPanel } from "@/components/ui/filter-panel";
import { SearchField } from "@/components/ui/search-field";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useState } from "react";
import type {
  NormalizationBatch,
  NormalizedPreviewJob,
} from "../../shared/normalization";

const noFilters = {
  category: "",
  role: "",
  country: "",
  workplace: "",
  status: "",
};

export default function NormalizedPreview({
  batch,
  reviewOnly = false,
}: {
  batch: NormalizationBatch;
  reviewOnly?: boolean;
}) {
  const [query, setQuery] = useState(""),
    [filters, setFilters] = useState({
      ...noFilters,
      status: reviewOnly ? "unclassified" : "",
    }),
    [draft, setDraft] = useState(filters),
    [filtersOpen, setFiltersOpen] = useState(false),
    [page, setPage] = useState(1),
    [detail, setDetail] = useState<NormalizedPreviewJob | null>(null);
  const { category, role, country, workplace, status } = filters;
  const rows = batch.jobs.filter(
    (job) =>
      (!query ||
        [job.title_original, job.title_normalized]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (!category || job.job_category_id === category) &&
      (!role || job.normalized_role_id === role) &&
      (!country ||
        job.locations.some((location) => location.country_code === country)) &&
      (!workplace || job.workplace_type === workplace) &&
      (!status ||
        (status === "unclassified"
          ? !job.normalized_role_id
          : job.normalization_status === status)),
  );
  const options = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort();
  return (
    <section className="norm-preview" aria-label="Normalized jobs preview">
      <h3>Normalized job preview</h3>
      <p>
        Version {batch.version} · {batch.count} processed · {batch.normalized}{" "}
        normalized · {batch.needs_review} need review · {batch.invalid} invalid
        · {batch.duration_ms.toFixed(1)} ms
      </p>
      {batch.extraction_status && (
        <p>
          Source extraction: {batch.extraction_status}. Snapshot{" "}
          {batch.snapshot_complete ? "complete" : "incomplete"}. Normalization
          preserves this source status. {batch.jobs.length} preview rows from{" "}
          {batch.source_extracted} extracted postings.
        </p>
      )}
      <div className="adm-list-toolbar">
        <SearchField
          label="Search normalized titles"
          placeholder="Search normalized titles"
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          className="min-w-0 flex-1"
        />
        <FilterPanel
          className="adm-theme"
          title="Filter normalized jobs"
          count={Object.values(filters).filter(Boolean).length}
          open={filtersOpen}
          onOpenChange={(value) => {
            if (value) setDraft(filters);
            setFiltersOpen(value);
          }}
          onClear={() => setDraft(noFilters)}
          onApply={() => {
            setFilters(draft);
            setPage(1);
          }}
        >
          {(
            [
              [
                "Job category",
                "category",
                options(batch.jobs.map((j) => j.job_category_id)),
              ],
              [
                "Role",
                "role",
                options(batch.jobs.map((j) => j.normalized_role_id)),
              ],
              [
                "Country",
                "country",
                options(
                  batch.jobs.flatMap((j) =>
                    j.locations.map((l) => l.country_code),
                  ),
                ),
              ],
              [
                "Workplace",
                "workplace",
                ["remote", "hybrid", "onsite", "unknown"],
              ],
              [
                "Normalization status",
                "status",
                ["normalized", "needs_review", "invalid", "unclassified"],
              ],
            ] as [string, keyof typeof noFilters, string[]][]
          ).map(([label, field, values]) => (
            <Label key={field}>
              <span>{label}</span>
              <SelectField
                aria-label={label}
                value={draft[field]}
                onValueChange={(value) =>
                  setDraft({ ...draft, [field]: value })
                }
              >
                <SelectOption value="">All</SelectOption>
                {values.map((item) => (
                  <SelectOption key={item} value={item}>
                    {item.replaceAll("_", " ")}
                  </SelectOption>
                ))}
              </SelectField>
            </Label>
          ))}
        </FilterPanel>
      </div>
      <Button
        variant="outline"
        onClick={() => {
          setFilters({ ...filters, status: "unclassified" });
          setPage(1);
        }}
      >
        Review unclassified jobs
      </Button>
      <div
        className="cmp-table-scroll"
        role="region"
        aria-label="Normalized postings table"
        tabIndex={0}
      >
        <Table containerClassName="contents" className="cmp-table">
          <TableHeader>
            <TableRow>
              {["Job title", "Role", "Seniority", "Quality", "Status"].map(
                (label) => (
                  <TableHead key={label}>{label}</TableHead>
                ),
              )}
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice((page - 1) * 10, page * 10).map((job, index) => (
              <TableRow key={job.external_job_id ?? index}>
                <TableCell>{job.title_normalized}</TableCell>

                <TableCell>{job.normalized_role ?? "Unclassified"}</TableCell>

                <TableCell>{job.seniority_level}</TableCell>

                <TableCell>{job.data_quality_score}/100</TableCell>
                <TableCell>{job.normalization_status}</TableCell>
                <TableCell>
                  <Button
                    aria-label={job.title_original}
                    variant="ghost"
                    type="button"
                    className="adm-text-link"
                    onClick={() => setDetail(job)}
                  >
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!rows.length && <p>No jobs match these filters.</p>}
      {rows.length > 10 && (
        <nav className="cmp-pagination" aria-label="Normalized preview pages">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {Math.ceil(rows.length / 10)}
          </span>
          <Button
            variant="outline"
            disabled={page * 10 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
      {detail && (
        <article className="norm-detail">
          <h3>{detail.title_normalized}</h3>
          <p>
            Version {detail.normalization_version} ·{" "}
            {detail.normalization_status} · {detail.validation_mode}
          </p>
          <div className="norm-columns">
            <div>
              <h4>Original source values</h4>
              <dl>
                <dt>Title</dt>
                <dd>{detail.title_original}</dd>
                <dt>Location</dt>
                <dd>{detail.location_raw ?? "Unknown"}</dd>
                <dt>Departments</dt>
                <dd>{detail.departments_original.join(", ") || "Unknown"}</dd>
                <dt>Employment</dt>
                <dd>{detail.employment_type_original ?? "Unknown"}</dd>
                <dt>Salary</dt>
                <dd>{detail.salary_original ?? "Unknown"}</dd>
              </dl>
            </div>
            <div>
              <h4>Normalized values</h4>
              <dl>
                <dt>Role and category</dt>
                <dd>
                  {detail.normalized_role ?? "Unclassified"} ·{" "}
                  {detail.job_category}
                </dd>
                <dt>Remote eligibility</dt>
                <dd>
                  {detail.remote_eligibility}{" "}
                  {detail.remote_eligible_countries.join(", ")}{" "}
                  {detail.remote_eligible_regions.join(", ")}
                </dd>
                <dt>Contract / hours</dt>
                <dd>
                  {detail.contract_type} / {detail.working_hours_type}
                </dd>
                <dt>Salary</dt>
                <dd>
                  {detail.salary_min ?? "Unknown"} –{" "}
                  {detail.salary_max ?? "Unknown"} {detail.salary_currency}{" "}
                  {detail.salary_period}
                </dd>
              </dl>
            </div>
          </div>
          {detail.preview_abbreviated && (
            <p>
              Some long fields are abbreviated in this bounded preview. The
              server normalized the original source values.
            </p>
          )}
          <h4>Sanitized description</h4>
          <div
            className="norm-description"
            dangerouslySetInnerHTML={{
              __html:
                detail.description_html_sanitized ??
                "<p>Description unavailable.</p>",
            }}
          />
          <h4>Warnings and missing information</h4>
          <ul>
            {detail.normalization_warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
          <p>Missing: {detail.missing_fields.join(", ") || "None"}</p>
          <p>Invalid: {detail.invalid_fields.join(", ") || "None"}</p>
          <p>Matched rules: {detail.matched_rule_ids.join(", ") || "None"}</p>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-auto justify-start px-0 text-left whitespace-normal"
              >
                Field provenance and quality checks
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre>
                {JSON.stringify(
                  {
                    provenance: detail.field_provenance,
                    quality_checks: detail.quality_checks,
                  },
                  null,
                  2,
                )}
              </pre>
            </CollapsibleContent>
          </Collapsible>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-auto justify-start px-0 text-left whitespace-normal"
              >
                All normalized fields
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre>{JSON.stringify(detail, null, 2)}</pre>
            </CollapsibleContent>
          </Collapsible>
          <a
            className="adm-text-link"
            href={`/admin/normalization?tab=rules&pattern=${encodeURIComponent(detail.title_original)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Create or edit a matching rule <ExternalIcon size="sm" />
          </a>
          <p>
            Return here and rerun normalization after saving the rule. No
            job-level override is saved.
          </p>
        </article>
      )}
    </section>
  );
}
