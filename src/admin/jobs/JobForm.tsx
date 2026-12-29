import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import type {
  EffectiveData,
  JobDetail,
  OverrideField,
} from "../../shared/job-management";
import {
  employmentTypes,
  seniorities,
  type NormalizationConfiguration,
  type SalaryRange,
} from "../../shared/normalization";
import { companyRequest, useCompanyResource } from "../companies/api";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import { CompanyLoading } from "../companies/components";
import { CompanyChoice, EffectiveEditor } from "./JobControls";
type Selections = Partial<Record<OverrideField, unknown>>;
type Match = { id: string; title_normalized: string };
const periods: SalaryRange["period"][] = [
  "annual",
  "monthly",
  "weekly",
  "daily",
  "hourly",
];
const known = (value: string | null | undefined) =>
  !value || value === "unknown" ? "" : value;
function localDateTime(timestamp: string) {
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
/** What the form shows for a saved job: its current values, corrections included. */
function initialValues(detail: JobDetail | undefined) {
  const job = detail?.effective,
    salary = job?.salary_ranges[0],
    places = detail?.overrides.some(
      (o) => o.is_active && o.field_name === "locations",
    )
      ? job?.locations.map((place) => place.original_location).join("; ")
      : detail?.manual_input?.location_raw;
  return {
    title: job?.title_normalized ?? "",
    description: job?.description_html_sanitized ?? "",
    apply_url: job?.apply_url ?? "",
    location: places ?? "",
    workplace_type: known(job?.workplace_type),
    role: job?.normalized_role_id ?? "",
    employment_type: known(job?.employment_type),
    seniority: known(job?.seniority_level),
    posted: detail?.job.source_published_at
      ? localDateTime(detail.job.source_published_at)
      : "",
    salary_min: salary?.min == null ? "" : String(salary.min),
    salary_max: salary?.max == null ? "" : String(salary.max),
    currency: salary?.currency ?? "",
    period: known(salary?.period) || "annual",
  };
}
function ManualForm({
  detail,
  company: initialCompany,
  config,
}: {
  detail?: JobDetail;
  company: string;
  config: NormalizationConfiguration;
}) {
  const navigate = useNavigate(),
    pending = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [company, setCompany] = useState(detail?.job.company_id ?? initialCompany),
    [values, setValues] = useState(() => initialValues(detail)),
    [matches, setMatches] = useState<Match[]>([]),
    [duplicateReason, setDuplicateReason] = useState("");
  const set = (field: keyof typeof values) => (value: string) => {
    setError("");
    setValues((previous) => ({ ...previous, [field]: value }));
  };
  function missing() {
    return [
      ["job description", values.description],
      ["apply link", values.apply_url],
      ["location", values.location],
      ["workplace type", values.workplace_type],
      ["role", values.role],
    ]
      .filter(([, value]) => !value.trim())
      .map(([label]) => label);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const visibility =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
        "data-visibility",
      ) ?? "draft";
    const gaps = visibility === "published" ? missing() : [];
    if (gaps.length) {
      setError("Fill these in before publishing: " + gaps.join(", ") + ".");
      return;
    }
    const paid = values.salary_min !== "" || values.salary_max !== "";
    if (paid && !values.currency.trim()) {
      setError("Enter the salary currency, for example USD.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    const amount = (value: string) => (value === "" ? null : Number(value));
    const selections: Selections = {
      ...(values.workplace_type && { workplace_type: values.workplace_type }),
      ...(values.role && { normalized_role_id: values.role }),
      ...(values.employment_type && {
        employment_type: values.employment_type,
      }),
      ...(values.seniority && { seniority_level: values.seniority }),
      ...(paid && {
        salary_ranges: [
          {
            min: amount(values.salary_min),
            max: amount(values.salary_max),
            currency: values.currency.trim().toUpperCase(),
            period: values.period,
            location: null,
          },
        ],
      }),
    };
    try {
      const result = await companyRequest<
        JobDetail | { duplicate_warning: boolean; matches: Match[] }
      >("/api/admin/jobs" + (detail ? "/" + detail.job.id : ""), {
        method: detail ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: company,
          input: {
            title: values.title,
            description_html: values.description || null,
            location_raw: values.location || null,
            apply_url: values.apply_url || null,
            source_published_at: values.posted
              ? new Date(values.posted).toISOString()
              : null,
          },
          selections,
          visibility_status: visibility,
          duplicate_reason: duplicateReason || undefined,
          ...(detail ? { expected_version: detail.job.version } : {}),
        }),
      });
      if ("duplicate_warning" in result) {
        setMatches(result.matches);
        setError(
          "Similar jobs exist. Check them, or give a reason to save this as a separate job.",
        );
      } else navigate("/admin/jobs/" + result.job.id);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <form className="job-editor" onSubmit={(event) => void submit(event)}>
      <SectionCard
        title="Job"
        description="Everything here is needed to publish the job. A draft needs only the company and the title."
      >
        <div className="grid gap-5">
          <div>
            <CompanyChoice
              value={company}
              disabled={!!detail}
              onChange={setCompany}
            />
            <Link className="adm-text-link" to="/admin/companies/new">
              Create a company
            </Link>
          </div>
          <div className="job-field-grid">
            <Label>
              Job title
              <Input
                required
                maxLength={2000}
                value={values.title}
                onChange={(event) => set("title")(event.target.value)}
              />
            </Label>
            <Label>
              Role
              <SelectField
                aria-label="Role"
                value={values.role}
                onValueChange={set("role")}
              >
                <SelectOption value="">Choose a role</SelectOption>
                {config.snapshot.roles
                  .filter((role) => role.is_enabled || role.id === values.role)
                  .map((role) => (
                    <SelectOption key={role.id} value={role.id}>
                      {role.name}
                    </SelectOption>
                  ))}
              </SelectField>
            </Label>
            <Label>
              Apply link
              <Input
                type="url"
                maxLength={2048}
                value={values.apply_url}
                onChange={(event) => set("apply_url")(event.target.value)}
              />
            </Label>
            <Label>
              Location
              <Input
                aria-label="Location"
                maxLength={2048}
                placeholder="City, country"
                value={values.location}
                onChange={(event) => set("location")(event.target.value)}
              />
              <small>Separate several locations with semicolons.</small>
            </Label>
            <Label>
              Workplace type
              <SelectField
                aria-label="Workplace type"
                value={values.workplace_type}
                onValueChange={set("workplace_type")}
              >
                <SelectOption value="">Choose a workplace type</SelectOption>
                <SelectOption value="remote">Remote</SelectOption>
                <SelectOption value="hybrid">Hybrid</SelectOption>
                <SelectOption value="onsite">Onsite</SelectOption>
              </SelectField>
            </Label>
          </div>
          <Label>
            Job description
            <Textarea
              rows={10}
              maxLength={60000}
              value={values.description}
              onChange={(event) => set("description")(event.target.value)}
            />
          </Label>
        </div>
      </SectionCard>
      <SectionCard
        title="Optional details"
        description="Leave empty what the company does not say."
      >
        <div className="job-field-grid">
          <Label>
            Employment type
            <SelectField
              aria-label="Employment type"
              value={values.employment_type}
              onValueChange={set("employment_type")}
            >
              <SelectOption value="">Not specified</SelectOption>
              {employmentTypes
                .filter((type) => type !== "unknown")
                .map((type) => (
                  <SelectOption key={type} value={type}>
                    {type.replaceAll("_", " ")}
                  </SelectOption>
                ))}
            </SelectField>
          </Label>
          <Label>
            Seniority
            <SelectField
              aria-label="Seniority"
              value={values.seniority}
              onValueChange={set("seniority")}
            >
              <SelectOption value="">Not specified</SelectOption>
              {seniorities
                .filter((level) => level !== "unknown")
                .map((level) => (
                  <SelectOption key={level} value={level}>
                    {level}
                  </SelectOption>
                ))}
            </SelectField>
          </Label>
          <Label>
            Posted date
            <Input
              type="datetime-local"
              value={values.posted}
              onChange={(event) => set("posted")(event.target.value)}
            />
          </Label>
          <Label>
            Minimum salary
            <Input
              type="number"
              min={0}
              step={0.0001}
              value={values.salary_min}
              onChange={(event) => set("salary_min")(event.target.value)}
            />
          </Label>
          <Label>
            Maximum salary
            <Input
              type="number"
              min={0}
              step={0.0001}
              value={values.salary_max}
              onChange={(event) => set("salary_max")(event.target.value)}
            />
          </Label>
          <Label>
            Currency
            <Input
              maxLength={3}
              placeholder="USD"
              value={values.currency}
              onChange={(event) =>
                set("currency")(event.target.value.toUpperCase())
              }
            />
          </Label>
          <Label>
            Salary period
            <SelectField
              aria-label="Salary period"
              value={values.period}
              onValueChange={set("period")}
            >
              {periods.map((period) => (
                <SelectOption key={period} value={period}>
                  {period}
                </SelectOption>
              ))}
            </SelectField>
          </Label>
        </div>
        {matches.length > 0 && (
          <div className="job-warning">
            <h3>Possible existing vacancies</h3>
            <ul>
              {matches.map((match) => (
                <li key={match.id}>
                  <Link
                    to={"/admin/jobs/" + match.id}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {match.title_normalized}
                  </Link>
                </li>
              ))}
            </ul>
            <Label>
              Reason for a separate vacancy
              <Textarea
                value={duplicateReason}
                minLength={3}
                required
                maxLength={1000}
                onChange={(event) => setDuplicateReason(event.target.value)}
              />
            </Label>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="job-sticky-actions">
          <Button disabled={busy || !company} data-visibility="draft">
            {busy ? "Saving…" : "Save as Draft"}
          </Button>
          <Button
            variant="outline"
            data-visibility="hidden"
            disabled={busy || !company}
          >
            Save as Hidden
          </Button>
          <Button
            variant="outline"
            data-visibility="published"
            disabled={busy || !company}
          >
            Save and Publish
          </Button>
          <Link
            className="adm-text-link"
            to={detail ? "/admin/jobs/" + detail.job.id : "/admin/jobs"}
          >
            Cancel
          </Link>
        </div>
      </SectionCard>
    </form>
  );
}
/** Corrections to a fetched job, stored apart from what the company published. */
function CorrectionForm({
  detail,
  config,
}: {
  detail: JobDetail;
  config: NormalizationConfiguration;
}) {
  const navigate = useNavigate(),
    pending = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selections, setSelections] = useState<Selections>({}),
    [effective, setEffective] = useState<EffectiveData>(detail.effective),
    [why, setWhy] = useState("");
  function change(field: OverrideField, value: unknown) {
    const next = { ...selections, [field]: value };
    if (field === "normalized_role_id" && value) {
      const role = config.snapshot.roles.find((role) => role.id === value);
      if (role) next.job_category_id = role.category_id;
    }
    setSelections(next);
    setEffective((previous) => ({ ...previous, ...next }) as EffectiveData);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!Object.keys(selections).length)
        throw new Error("Change at least one field.");
      await companyRequest("/api/admin/jobs/" + detail.job.id + "/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: detail.job.version,
          values: selections,
          reason: why,
        }),
      });
      navigate("/admin/jobs/" + detail.job.id);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <form className="job-editor" onSubmit={(event) => void submit(event)}>
      <SectionCard
        title="Administrator corrections"
        description="Corrections are stored separately from ATS source values and survive future imports."
      >
        <EffectiveEditor
          value={effective}
          snapshot={config.snapshot}
          onChange={change}
        />
      </SectionCard>
      <SectionCard title="Administrator information">
        <Label>
          Correction reason
          <Textarea
            required
            minLength={3}
            maxLength={1000}
            value={why}
            onChange={(event) => setWhy(event.target.value)}
          />
        </Label>
        {error && <p role="alert">{error}</p>}
        <div className="job-sticky-actions">
          <Button disabled={busy}>
            {busy ? "Saving…" : "Save corrections"}
          </Button>
          <Link className="adm-text-link" to={"/admin/jobs/" + detail.job.id}>
            Cancel
          </Link>
        </div>
      </SectionCard>
    </form>
  );
}
export default function JobForm() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    config = useCompanyResource<NormalizationConfiguration>(
      "/api/admin/normalization/configuration",
    ),
    detail = useCompanyResource<JobDetail>(
      id ? "/api/admin/jobs/" + id : "/api/admin/jobs/statistics",
    );
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  if (config.loading || (id && detail.loading)) return <CompanyLoading />;
  if (config.error || (id && detail.error))
    return (
      <ErrorState
        description={(config.error ?? detail.error)!.message}
        onRetry={() => {
          config.reload();
          detail.reload();
        }}
      />
    );
  return (
    <>
      <AdminPageHeader
        title={id ? "Edit Job" : "Create Manual Job"}
        description={
          id
            ? "Change this job's details."
            : "Add a job by hand from the company's own posting."
        }
      />
      {config.data &&
        (id && detail.data && detail.data.job.source_provider !== "manual" ? (
          <CorrectionForm key={id} config={config.data} detail={detail.data} />
        ) : (
          <ManualForm
            key={id ?? "new"}
            config={config.data}
            detail={id ? detail.data : undefined}
            company={params.get("company_id") ?? ""}
          />
        ))}
    </>
  );
}
