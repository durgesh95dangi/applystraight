// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useId, useRef, useState, type ReactNode } from "react";

import { Link } from "react-router-dom";
import { Button } from "../../components/ui/button";
import type { CompanyList } from "../../shared/companies";
import type { EffectiveData, OverrideField } from "../../shared/job-management";
import {
  seniorities,
  employmentTypes,
  type RuleSnapshot,
} from "../../shared/normalization";
import { useCompanyResource } from "../companies/api";
import "./jobs.css";
export const date = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString() : "Unavailable";
export const show = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? "Unavailable"
    : typeof value === "object"
      ? JSON.stringify(value, null, 2)
      : String(value);
export const emptyEffective: EffectiveData = {
  title_normalized: "",
  normalized_role_id: null,
  normalized_role: null,
  job_category_id: "unclassified",
  job_category: "Unclassified",
  role_family: null,
  seniority_level: "unknown",
  departments_normalized: [],
  teams_normalized: [],
  locations: [],
  workplace_type: "unknown",
  remote_eligibility: "unknown",
  remote_eligible_countries: [],
  remote_eligible_regions: [],
  employment_type: "unknown",
  contract_type: "unknown",
  working_hours_type: "unknown",
  salary_ranges: [],
  description_html_sanitized: null,
  description_text: null,
  apply_url: null,
  source_job_url: null,
};
export function CompanyChoice({
  value,
  onChange,
  name = "company_id",
  disabled = false,
}: {
  value: string;
  onChange: (id: string) => void;
  name?: string;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState(""),
    id = useId(),
    resource = useCompanyResource<CompanyList>(
      "/api/admin/companies?page_size=10&q=" + encodeURIComponent(search),
    );
  return (
    <div className="job-company-choice">
      <Label>
        Find a company
        <Input
          value={search}
          maxLength={200}
          disabled={disabled}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Company name or domain"
        />
      </Label>
      <Label htmlFor={id}>Company</Label>
      <SelectField
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        onValueChange={(value) => onChange(value)}
      >
        <SelectOption value="">All companies</SelectOption>
        {value &&
          !resource.data?.items.some((company) => company.id === value) && (
            <SelectOption value={value}>Selected company</SelectOption>
          )}
        {resource.data?.items.map((company) => (
          <SelectOption value={company.id} key={company.id}>
            {company.name}
          </SelectOption>
        ))}
      </SelectField>
      <small>
        Up to 10 matches. Refine the search to find another company.
      </small>
      {resource.error && <p role="alert">{resource.error.message}</p>}
    </div>
  );
}
export function ConfirmOperation({
  title,
  description,
  children,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    pending = useRef(false);
  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm(reason);
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending.current) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="adm-theme cmp-dialog-overlay"
        className="adm-theme cmp-dialog"
        onEscapeKeyDown={(event) => {
          if (pending.current) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (pending.current) event.preventDefault();
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
        <Label>
          Reason
          <Textarea
            value={reason}
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            required
            minLength={3}
          />
        </Label>
        {error && <p role="alert">{error}</p>}
        <div className="cmp-actions">
          <Button
            disabled={busy || reason.trim().length < 3}
            onClick={() => void submit()}
          >
            {busy ? "Working…" : "Confirm"}
          </Button>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function JobViews({
  company,
  active = "all",
}: {
  company?: string;
  active?: string;
}) {
  const query = (view: string) =>
    company
      ? `/admin/companies/${company}?tab=jobs&view=${view}`
      : `/admin/jobs?view=${view}`;
  return (
    <nav className="job-views" aria-label="Job views">
      {[
        ["all", "All Jobs"],
        ["published", "Published"],
        ["drafts", "Drafts"],
        ["hidden", "Hidden"],
        ["closed", "Closed"],
        ["review", "Needs Review"],
        ["manual", "Manual Jobs"],
      ].map(([view, label]) => (
        <Link
          key={view}
          aria-current={active === view ? "page" : undefined}
          to={query(view)}
        >
          {label}
        </Link>
      ))}
      <Link
        aria-current={active === "duplicates" ? "page" : undefined}
        to={
          "/admin/jobs/duplicates" + (company ? "?company_id=" + company : "")
        }
      >
        Duplicates
      </Link>
      {!company && (
        <Link
          aria-current={active === "reports" ? "page" : undefined}
          to="/admin/jobs/reports"
        >
          Customer Reports
        </Link>
      )}
    </nav>
  );
}
export function EffectiveEditor({
  value,
  snapshot,
  onChange,
}: {
  value: EffectiveData;
  snapshot: RuleSnapshot;
  onChange: (field: OverrideField, value: unknown) => void;
}) {
  function enumField(
    field: OverrideField,
    label: string,
    choices: readonly string[],
  ) {
    return (
      <Label key={field}>
        {label}
        <SelectField
          aria-label={label}
          value={String(value[field] ?? "")}
          onValueChange={(value) => onChange(field, value)}
        >
          {choices.map((choice) => (
            <SelectOption key={choice} value={choice}>
              {choice.replaceAll("_", " ")}
            </SelectOption>
          ))}
        </SelectField>
      </Label>
    );
  }
  function listField(
    field:
      | "departments_normalized"
      | "teams_normalized"
      | "remote_eligible_countries"
      | "remote_eligible_regions",
    label: string,
  ) {
    return (
      <Label>
        {label}
        <Input
          value={value[field].join("; ")}
          onChange={(event) =>
            onChange(
              field,
              event.target.value
                .split(";")
                .map((item) => item.trim())
                .filter(Boolean),
            )
          }
        />
        <small>Separate values with semicolons.</small>
      </Label>
    );
  }
  return (
    <div className="job-editor">
      <div className="job-field-grid">
        <Label>
          Effective job title
          <Input
            value={value.title_normalized}
            maxLength={2000}
            onChange={(event) =>
              onChange("title_normalized", event.target.value)
            }
          />
        </Label>
        <Label>
          Normalized role
          <SelectField
            aria-label="Normalized role"
            value={value.normalized_role_id ?? ""}
            onValueChange={(value) =>
              onChange("normalized_role_id", value || null)
            }
          >
            <SelectOption value="">Unclassified</SelectOption>
            {snapshot.roles
              .filter((role) => role.is_enabled)
              .map((role) => (
                <SelectOption key={role.id} value={role.id}>
                  {role.name}
                </SelectOption>
              ))}
          </SelectField>
        </Label>
        <Label>
          Job category
          <SelectField
            aria-label="Job category"
            value={value.job_category_id}
            onValueChange={(value) => onChange("job_category_id", value)}
          >
            {snapshot.categories
              .filter((category) => category.is_enabled)
              .map((category) => (
                <SelectOption key={category.id} value={category.id}>
                  {category.name}
                </SelectOption>
              ))}
          </SelectField>
        </Label>
        {enumField("seniority_level", "Seniority", seniorities)}
        {listField("departments_normalized", "Departments")}
        {listField("teams_normalized", "Teams")}
        {enumField("employment_type", "Employment type", employmentTypes)}
        {enumField("working_hours_type", "Working hours", [
          "full_time",
          "part_time",
          "unknown",
        ])}
        {enumField("contract_type", "Contract type", [
          "permanent",
          "fixed_term",
          "independent",
          "unknown",
        ])}
        {enumField("workplace_type", "Workplace type", [
          "remote",
          "hybrid",
          "onsite",
          "unknown",
        ])}
        {enumField("remote_eligibility", "Remote eligibility", [
          "worldwide",
          "country_restricted",
          "region_restricted",
          "location_restricted",
          "unknown",
        ])}
        {listField("remote_eligible_countries", "Eligible country codes")}
        {listField("remote_eligible_regions", "Eligible regions")}
        <Label>
          Official application URL
          <Input
            type="url"
            value={value.apply_url ?? ""}
            maxLength={2048}
            onChange={(event) =>
              onChange("apply_url", event.target.value || null)
            }
          />
        </Label>
      </div>
      <fieldset>
        <legend>Job locations</legend>
        {value.locations.map((location, index) => (
          <div className="job-repeat-row" key={index}>
            <strong>Location {index + 1}</strong>
            {(
              [
                "original_location",
                "city",
                "state_or_region",
                "country_code",
              ] as const
            ).map((field) => (
              <Label key={field}>
                {
                  {
                    original_location: "Original location",
                    city: "City",
                    state_or_region: "State or region",
                    country_code: "Country code",
                  }[field]
                }
                <Input
                  value={location[field] ?? ""}
                  maxLength={field === "country_code" ? 2 : 500}
                  onChange={(event) =>
                    onChange(
                      "locations",
                      value.locations.map((old, i) =>
                        i === index
                          ? { ...old, [field]: event.target.value || null }
                          : old,
                      ),
                    )
                  }
                />
              </Label>
            ))}
            <Label>
              Location type
              <SelectField
                aria-label="Location type"
                value={location.location_type}
                onValueChange={(selectedValue) =>
                  onChange(
                    "locations",
                    value.locations.map((old, i) =>
                      i === index
                        ? {
                            ...old,
                            location_type: selectedValue,
                            normalization_status:
                              selectedValue === "unknown"
                                ? "needs_review"
                                : "normalized",
                          }
                        : old,
                    ),
                  )
                }
              >
                {["city", "country", "region", "remote", "unknown"].map(
                  (type) => (
                    <SelectOption key={type}>{type}</SelectOption>
                  ),
                )}
              </SelectField>
            </Label>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onChange(
                  "locations",
                  value.locations.filter((_, i) => i !== index),
                )
              }
            >
              Remove location {index + 1}
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={value.locations.length >= 30}
          onClick={() =>
            onChange("locations", [
              ...value.locations,
              {
                original_location: "",
                city: null,
                state_or_region: null,
                country: null,
                country_code: null,
                location_type: "unknown",
                normalization_status: "needs_review",
              },
            ])
          }
        >
          Add location
        </Button>
      </fieldset>
      <fieldset>
        <legend>Salary ranges (optional)</legend>
        {value.salary_ranges.map((range, index) => (
          <div className="job-repeat-row" key={index}>
            {(["min", "max", "currency", "location"] as const).map((field) => (
              <Label key={field}>
                {field === "min"
                  ? "Minimum salary"
                  : field === "max"
                    ? "Maximum salary"
                    : field === "currency"
                      ? "Currency"
                      : "Salary location"}
                <Input
                  type={field === "min" || field === "max" ? "number" : "text"}
                  min={0}
                  step={0.0001}
                  value={range[field] ?? ""}
                  onChange={(event) =>
                    onChange(
                      "salary_ranges",
                      value.salary_ranges.map((old, i) =>
                        i === index
                          ? {
                              ...old,
                              [field]:
                                event.target.value === ""
                                  ? null
                                  : field === "min" || field === "max"
                                    ? Number(event.target.value)
                                    : field === "currency"
                                      ? event.target.value.toUpperCase()
                                      : event.target.value,
                            }
                          : old,
                      ),
                    )
                  }
                />
              </Label>
            ))}
            <Label>
              Salary period
              <SelectField
                aria-label="Salary period"
                value={range.period}
                onValueChange={(selectedValue) =>
                  onChange(
                    "salary_ranges",
                    value.salary_ranges.map((old, i) =>
                      i === index ? { ...old, period: selectedValue } : old,
                    ),
                  )
                }
              >
                {[
                  "hourly",
                  "daily",
                  "weekly",
                  "monthly",
                  "annual",
                  "unknown",
                ].map((period) => (
                  <SelectOption key={period}>{period}</SelectOption>
                ))}
              </SelectField>
            </Label>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                onChange(
                  "salary_ranges",
                  value.salary_ranges.filter((_, i) => i !== index),
                )
              }
            >
              Remove salary range {index + 1}
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={value.salary_ranges.length >= 30}
          onClick={() =>
            onChange("salary_ranges", [
              ...value.salary_ranges,
              {
                min: null,
                max: null,
                currency: null,
                period: "unknown",
                location: null,
              },
            ])
          }
        >
          Add salary range
        </Button>
      </fieldset>
      <Label>
        Job description HTML
        <Textarea
          rows={10}
          value={value.description_html_sanitized ?? ""}
          maxLength={60000}
          onChange={(event) =>
            onChange("description_html_sanitized", event.target.value || null)
          }
        />
        <small>
          Descriptions are sanitized by the server before saving or rendering.
        </small>
      </Label>
    </div>
  );
}
