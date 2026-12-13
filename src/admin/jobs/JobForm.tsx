// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
import type {
  NormalizationConfiguration,
  NormalizedJob,
  NormalizationInput,
} from "../../shared/normalization";
import { companyRequest, useCompanyResource } from "../companies/api";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import { CompanyLoading } from "../companies/components";
import { CompanyChoice, EffectiveEditor, emptyEffective } from "./JobControls";
function localDateTime(timestamp: string) {
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function editableInput(input: NormalizationInput): NormalizationInput {
  const fields = [
    "title",
    "location_raw",
    "locations_raw",
    "teams_raw",
    "source_departments",
    "description_html",
    "description_text",
    "employment_type_raw",
    "workplace_type_raw",
    "salary_raw",
    "salary_ranges_raw",
    "source_job_url",
    "apply_url",
    "source_published_at",
    "requisition_id",
  ];
  return Object.fromEntries(
    Object.entries(input).filter(([key]) => fields.includes(key)),
  ) as NormalizationInput;
}
function Form({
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
    [input, setInput] = useState<NormalizationInput>(
      detail?.manual_input
        ? editableInput(detail.manual_input)
        : {
            title: "",
            description_html: "",
            location_raw: "",
            apply_url: null,
          },
    ),
    [selections, setSelections] = useState<
      Partial<Record<OverrideField, unknown>>
    >(
      detail?.job.source_provider === "manual"
        ? Object.fromEntries(
            detail.overrides
              .filter((override) => override.is_active)
              .map((override) => [
                override.field_name,
                override.override_value,
              ]),
          )
        : {},
    ),
    [suggestions, setSuggestions] = useState<NormalizedJob | null>(null),
    [effective, setEffective] = useState<EffectiveData>(
      detail?.effective ?? emptyEffective,
    ),
    [notes, setNotes] = useState(detail?.job.internal_notes ?? ""),
    [reference, setReference] = useState(
      detail?.job.manual_source_reference ?? "",
    ),
    [why, setWhy] = useState(""),
    [matches, setMatches] = useState<
      { id: string; title_normalized: string }[]
    >([]),
    [duplicateReason, setDuplicateReason] = useState("");
  const [sourceStatus, setSourceStatus] = useState(
    detail?.job.source_status ?? "active",
  );
  const imported = !!detail && detail.job.source_provider !== "manual";
  function change(field: OverrideField, value: unknown) {
    const next = { ...selections, [field]: value };
    if (field === "normalized_role_id" && value) {
      const role = config.snapshot.roles.find((role) => role.id === value);
      if (role) next.job_category_id = role.category_id;
    }
    setSelections(next);
    setEffective((previous) => ({ ...previous, ...next }) as EffectiveData);
  }
  async function normalize() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const normalized = await companyRequest<NormalizedJob>(
        "/api/admin/jobs/normalize",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ company_id: company, input }),
        },
      );
      setSuggestions(normalized);
      setEffective({ ...normalized, ...selections } as EffectiveData);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const visibility =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
        "data-visibility",
      ) ?? "draft";
    try {
      if (imported) {
        if (!Object.keys(selections).length)
          throw new Error("Change at least one field.");
        await companyRequest(
          "/api/admin/jobs/" + detail!.job.id + "/overrides",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              expected_version: detail!.job.version,
              values: selections,
              reason: why,
            }),
          },
        );
        navigate("/admin/jobs/" + detail!.job.id);
      } else {
        const result = await companyRequest<
          | JobDetail
          | {
              duplicate_warning: boolean;
              matches: { id: string; title_normalized: string }[];
            }
        >("/api/admin/jobs" + (detail ? "/" + detail.job.id : ""), {
          method: detail ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company_id: company,
            input,
            selections,
            internal_notes: notes,
            manual_source_reference: reference || null,
            visibility_status: visibility,
            source_status: sourceStatus,
            duplicate_reason: duplicateReason || undefined,
            ...(detail ? { expected_version: detail.job.version } : {}),
          }),
        });
        if ("duplicate_warning" in result) {
          setMatches(result.matches);
          setError(
            "Similar jobs exist. Inspect them, or provide a reason to save a separate vacancy.",
          );
        } else navigate("/admin/jobs/" + result.job.id);
      }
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
        title={
          imported ? "Administrator corrections" : "Manual source information"
        }
        description={
          imported
            ? "Corrections are stored separately from ATS source values and survive future imports."
            : "Use verified company and source information. Missing optional values remain unknown."
        }
      >
        {!imported && (
          <>
            <CompanyChoice
              value={company}
              disabled={!!detail}
              onChange={setCompany}
            />
            <Link className="adm-text-link" to="/admin/companies/new">
              Create a company
            </Link>
            <div className="job-field-grid">
              <Label>
                Source status
                <SelectField
                  aria-label="Source status"
                  value={sourceStatus}
                  disabled={!!detail}
                  onValueChange={(value) =>
                    setSourceStatus(value as typeof sourceStatus)
                  }
                >
                  <SelectOption value="active">Active</SelectOption>
                  <SelectOption value="closed">Closed</SelectOption>
                  <SelectOption value="unknown">Unknown</SelectOption>
                </SelectField>
                <small>
                  Use Close or Reopen on the detail page to change an existing
                  job's lifecycle.
                </small>
              </Label>
              <Label>
                Original job title
                <Input
                  required
                  maxLength={2000}
                  value={input.title}
                  onChange={(event) =>
                    setInput({ ...input, title: event.target.value })
                  }
                />
              </Label>
              <Label>
                Original locations
                <Input
                  aria-label="Original locations"
                  value={input.location_raw ?? ""}
                  onChange={(event) =>
                    setInput({ ...input, location_raw: event.target.value })
                  }
                />
                <small>Separate multiple locations with semicolons.</small>
              </Label>
              <Label>
                Original employment information
                <Input
                  value={input.employment_type_raw ?? ""}
                  onChange={(event) =>
                    setInput({
                      ...input,
                      employment_type_raw: event.target.value || null,
                    })
                  }
                />
              </Label>
              <Label>
                Original workplace information
                <Input
                  value={input.workplace_type_raw ?? ""}
                  onChange={(event) =>
                    setInput({
                      ...input,
                      workplace_type_raw: event.target.value || null,
                    })
                  }
                />
              </Label>
              <Label>
                Original posting URL
                <Input
                  type="url"
                  value={input.source_job_url ?? ""}
                  onChange={(event) =>
                    setInput({
                      ...input,
                      source_job_url: event.target.value || null,
                    })
                  }
                />
              </Label>
              <Label>
                Official application URL
                <Input
                  type="url"
                  value={input.apply_url ?? ""}
                  onChange={(event) =>
                    setInput({
                      ...input,
                      apply_url: event.target.value || null,
                    })
                  }
                />
              </Label>
              <Label>
                Verified source publication date
                <Input
                  type="datetime-local"
                  value={
                    input.source_published_at
                      ? localDateTime(input.source_published_at)
                      : ""
                  }
                  onChange={(event) =>
                    setInput({
                      ...input,
                      source_published_at: event.target.value
                        ? new Date(event.target.value).toISOString()
                        : null,
                    })
                  }
                />
              </Label>
              <Label>
                Internal source reference
                <Input
                  value={reference}
                  maxLength={2048}
                  onChange={(event) => setReference(event.target.value)}
                />
              </Label>
            </div>
            <Label>
              Original job description
              <Textarea
                rows={8}
                value={input.description_html ?? ""}
                maxLength={60000}
                onChange={(event) =>
                  setInput({
                    ...input,
                    description_html: event.target.value || null,
                  })
                }
              />
            </Label>
            <div className="cmp-actions">
              <Button
                type="button"
                disabled={busy || !company || !input.title.trim()}
                onClick={() => void normalize()}
              >
                Run normalization
              </Button>
              <span>
                Suggestions use the existing rules. Your explicit selections are
                preserved.
              </span>
            </div>
          </>
        )}
        {imported && (
          <p>
            Source identity, original timestamps and raw ATS payloads cannot be
            edited here.
          </p>
        )}
      </SectionCard>
      {(imported || suggestions || detail) && (
        <SectionCard
          title={
            imported
              ? "Effective job corrections"
              : "Normalized suggestions and selections"
          }
        >
          <EffectiveEditor
            value={effective}
            snapshot={config.snapshot}
            onChange={change}
          />
          {suggestions && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto justify-start px-0 text-left whitespace-normal"
                >
                  Sanitized source preview
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div
                  className="job-description"
                  dangerouslySetInnerHTML={{
                    __html: suggestions.description_html_sanitized ?? "",
                  }}
                />
                <pre className="job-pre">{suggestions.description_text}</pre>
              </CollapsibleContent>
            </Collapsible>
          )}
        </SectionCard>
      )}
      <SectionCard title="Administrator information">
        {imported ? (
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
        ) : (
          <Label>
            Internal notes
            <Textarea
              maxLength={10000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Label>
        )}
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
            {busy ? "Saving…" : imported ? "Save corrections" : "Save as Draft"}
          </Button>
          {!imported && (
            <Button
              variant="outline"
              data-visibility="hidden"
              disabled={busy || !company}
            >
              Save as Hidden
            </Button>
          )}
          {!imported && (
            <Button
              variant="outline"
              data-visibility="published"
              disabled={busy || !company}
            >
              Save and Publish
            </Button>
          )}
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
        description="Verified administrator information, shared normalization and preserved source identity."
      />
      {config.data && (
        <Form
          key={id ?? "new"}
          config={config.data}
          detail={id ? detail.data : undefined}
          company={params.get("company_id") ?? ""}
        />
      )}
    </>
  );
}
