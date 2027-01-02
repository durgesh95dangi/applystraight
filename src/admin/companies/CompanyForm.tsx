import { useConfirmDialog } from "../components/useConfirmDialog";
// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Input } from "../../components/ui/input";
import {
  companyFields,
  companySizes,
  emptyCompany,
  validateCompany,
  type Company,
  type CompanyField,
  type CompanyInput,
  type FieldErrors,
} from "../../shared/companies";
import { AdminPageHeader, ErrorState, SectionCard } from "../components/Page";
import { ApiError, saveCompany, useCompanyResource } from "./api";
import { CompanyLoading } from "./components";
import { CompanyScheduleFields } from "./CompanyScheduleFields";
import { companyScheduleDefaults } from "../../shared/sync";

/** What the server did with the company's ATS link on save. */
type AtsBoardNotice = {
  status: "none" | "created" | "exists" | "conflict" | "failed";
  message?: string;
};

function useUnsavedChanges(
  dirty: boolean,
  confirm: (title: string, description: string) => Promise<boolean>,
) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !link ||
        link.target === "_blank" ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0 ||
        link.href === window.location.href
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      void confirm(
        "Discard unsaved changes?",
        "Your company changes have not been saved. Continue to leave this form.",
      ).then((accepted) => {
        if (!accepted) return;
        const target = new URL(link.href);
        if (target.origin === window.location.origin)
          navigate(target.pathname + target.search + target.hash);
        else window.location.assign(target.href);
      });
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty, confirm, navigate]);
}
const groups: {
  title: string;
  description: string;
  fields: {
    key: CompanyField;
    label: string;
    required?: boolean;
    area?: boolean;
    help?: string;
  }[];
}[] = [
  {
    title: "Basic information",
    description:
      "Register the organization independently of any ATS integration.",
    fields: [
      { key: "name", label: "Company name", required: true },
      {
        key: "website_url",
        label: "Official website URL",
        required: true,
        help: "Include https://. The website domain is used to prevent duplicate records.",
      },
      { key: "description", label: "Company description", area: true },
      {
        key: "logo_url",
        label: "Company logo URL",
        help: "Optional reference only. Initials are displayed; remote images are not loaded.",
      },
      { key: "industry", label: "Industry" },
      { key: "company_size", label: "Company size" },
    ],
  },
  {
    title: "Location",
    description: "Where the company is headquartered.",
    fields: [
      { key: "headquarters_country", label: "Headquarters country" },
      { key: "headquarters_city", label: "Headquarters city" },
    ],
  },
  {
    title: "Career information",
    description:
      "Store official links. No content will be fetched or jobs extracted.",
    fields: [
      { key: "careers_url", label: "Official career page URL" },
      { key: "linkedin_url", label: "LinkedIn company page URL" },
    ],
  },
  {
    title: "Administration",
    description:
      "Private information visible only to authorized administrators.",
    fields: [
      { key: "status", label: "Company status" },
      { key: "internal_notes", label: "Internal notes", area: true },
    ],
  },
];
function CompanyForm({ company }: { company?: Company }) {
  const initial: CompanyInput = company
    ? (Object.fromEntries(
        companyFields.map((key) => [key, company[key]]),
      ) as CompanyInput)
    : { ...emptyCompany };
  const [values, setValues] = useState(initial),
    [schedule, setSchedule] = useState(() => ({
      ...companyScheduleDefaults,
      daily_times: [...companyScheduleDefaults.daily_times],
    })),
    [fields, setFields] = useState<FieldErrors>({}),
    [error, setError] = useState<ApiError | null>(null),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const navigate = useNavigate(),
    form = useRef<HTMLFormElement>(null),
    saving = useRef(false);
  const dirty =
    JSON.stringify(values) !== JSON.stringify(initial) ||
    (!company &&
      JSON.stringify(schedule) !== JSON.stringify(companyScheduleDefaults));
  const confirmation = useConfirmDialog();
  useUnsavedChanges(dirty && !saved, confirmation.confirm);
  useEffect(() => {
    if (!saved) return;
    // The server adds and tests the board when the careers link is a known ATS.
    const board = (
      savedCompany.current as (Company & { ats_board?: AtsBoardNotice }) | null
    )?.ats_board;
    const shown = board && board.status !== "none" && board.status !== "exists";
    navigate(`/admin/companies/${savedCompany.current!.id}`, {
      replace: true,
      state: {
        notice:
          (company
            ? "Company updated successfully."
            : "Company created successfully.") +
          (shown ? " " + board.message : ""),
        ...(shown
          ? {
              noticeLink: {
                to: `/admin/companies/${savedCompany.current!.id}?tab=ats`,
                label: "Open the ATS tab",
              },
            }
          : {}),
      },
    });
  }, [saved, navigate, company]);
  const savedCompany = useRef<Company | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    setError(null);
    const parsed = validateCompany(values);
    setFields(parsed.fields);
    if (Object.keys(parsed.fields).length) {
      requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    if (
      company &&
      values.status !== company.status &&
      !(await confirmation.confirm(
        "Change company status?",
        `Change ${company.name} to ${values.status}? The company record and history will be preserved.`,
      ))
    )
      return;
    saving.current = true;
    setBusy(true);
    try {
      savedCompany.current = await saveCompany(
        {
          ...parsed.data,
          ...(company
            ? { expected_version: company.version }
            : { sync_schedule: schedule }),
        },
        company,
      );
      setSaved(true);
    } catch (error) {
      const failure = error as ApiError;
      setError(failure);
      setFields(failure.fields ?? {});
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[role="alert"]')?.focus(),
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      className="cmp-form"
      aria-label={company ? "Edit company" : "Add company"}
    >
      {error && (
        <div role="alert" tabIndex={-1} className="cmp-form-error">
          <strong>{error.message}</strong>
          {error.company && (
            <p>
              <Link
                className="adm-text-link"
                to={`/admin/companies/${error.company.id}`}
              >
                Review {error.company.name} ({error.company.website_domain})
              </Link>
            </p>
          )}
          {error.code === "STALE_VERSION" && (
            <p>
              <Button
                variant="ghost"
                type="button"
                className="adm-text-link"
                onClick={async () => {
                  if (
                    await confirmation.confirm(
                      "Reload company?",
                      "Reload and discard your unsaved changes?",
                    )
                  )
                    window.location.reload();
                }}
              >
                Reload current company
              </Button>
            </p>
          )}
        </div>
      )}
      {groups.map((group) => (
        <SectionCard
          title={group.title}
          description={group.description}
          key={group.title}
        >
          <div className="cmp-form-grid">
            {group.fields.map(({ key, label, required, area, help }) => {
              const props = {
                id: `company-${key}`,
                name: key,
                value: values[key] ?? "",
                disabled: busy,
                "aria-invalid": !!fields[key],
                "aria-describedby":
                  `${help ? `company-${key}-help ` : ""}${fields[key] ? `company-${key}-error` : ""}`.trim() ||
                  undefined,
                onChange: (
                  event: React.ChangeEvent<
                    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                  >,
                ) =>
                  setValues((current) => ({
                    ...current,
                    [key]: event.target.value,
                  })),
              };
              return (
                <div
                  className={`cmp-field ${area ? "cmp-field-wide" : ""}`}
                  key={key}
                >
                  <Label htmlFor={props.id}>
                    {label}
                    {required && <span aria-hidden="true"> *</span>}
                  </Label>
                  {key === "status" ? (
                    <SelectField
                      {...props}
                      onValueChange={(value) =>
                        setValues((current) => ({
                          ...current,
                          status: value === "inactive" ? "inactive" : "active",
                        }))
                      }
                    >
                      <SelectOption value="active">Active</SelectOption>
                      <SelectOption value="inactive">Inactive</SelectOption>
                    </SelectField>
                  ) : key === "company_size" ? (
                    <SelectField
                      {...props}
                      onValueChange={(value) =>
                        setValues((current) => ({ ...current, [key]: value }))
                      }
                    >
                      <SelectOption value="">Not specified</SelectOption>
                      {companySizes.map((size) => (
                        <SelectOption key={size} value={size}>
                          {size} employees
                        </SelectOption>
                      ))}
                    </SelectField>
                  ) : area ? (
                    <Textarea
                      {...props}
                      maxLength={10000}
                      rows={key === "description" ? 5 : 4}
                    />
                  ) : (
                    <Input
                      {...props}
                      required={required}
                      type={key.endsWith("_url") ? "url" : "text"}
                      maxLength={
                        key.endsWith("_url")
                          ? 2048
                          : key === "name"
                            ? 200
                            : key === "headquarters_country"
                              ? 100
                              : 120
                      }
                    />
                  )}
                  {help && (
                    <p id={`company-${key}-help`} className="cmp-help">
                      {help}
                    </p>
                  )}
                  {fields[key] && (
                    <p id={`company-${key}-error`} className="cmp-field-error">
                      {fields[key]}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      ))}
      {!company && (
        <SectionCard
          title="Recurring scraping schedule"
          description="Defaults to twice daily at 9:00 AM and 9:00 PM India Standard Time. Keep these times, choose your own, or disable recurrence."
        >
          <CompanyScheduleFields
            value={schedule}
            onChange={setSchedule}
            disabled={busy}
          />
          <p className="cmp-help">
            The schedule is saved with this company. Scraping starts at its next
            scheduled time once the company is active and has an enabled,
            connected ATS board. You can change it later in the company’s
            Synchronization tab.
          </p>
        </SectionCard>
      )}
      {confirmation.dialog}
      <div className="cmp-form-footer">
        <p>
          {dirty
            ? "You have unsaved changes."
            : "Required fields are marked with *."}
          {company && " Company ID and slug are preserved when editing."}
        </p>
        <div className="cmp-actions">
          <Button asChild variant="outline" disabled={busy}>
            <Link
              aria-disabled={busy}
              onClick={(event) => {
                if (busy) event.preventDefault();
              }}
              to={
                company ? `/admin/companies/${company.id}` : "/admin/companies"
              }
            >
              Cancel
            </Link>
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : company ? "Save Changes" : "Save Company"}
          </Button>
        </div>
      </div>
    </form>
  );
}
export default function CompanyFormPage() {
  const { id } = useParams();
  return (
    <>
      <AdminPageHeader
        title={id ? "Edit company" : "Add company"}
        description={
          id
            ? "Update company information and official links."
            : "Add an organization to your company registry."
        }
      />
      {id ? <EditCompany id={id} /> : <CompanyForm />}
    </>
  );
}
function EditCompany({ id }: { id: string }) {
  const resource = useCompanyResource<Company>(`/api/admin/companies/${id}`);
  return resource.loading ? (
    <CompanyLoading />
  ) : resource.error ? (
    <ErrorState
      description={resource.error.message}
      onRetry={resource.reload}
    />
  ) : resource.data ? (
    <CompanyForm
      key={`${id}-${resource.data.version}`}
      company={resource.data}
    />
  ) : null;
}
