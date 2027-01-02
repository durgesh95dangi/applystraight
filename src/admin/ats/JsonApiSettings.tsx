import { useState } from "react";
import { AddIcon, DeleteIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  jsonApiFieldKeys,
  jsonApiFieldLabels,
  jsonApiLimits,
  type JsonApiConfig,
  type JsonApiExcludeRule,
  type JsonApiField,
} from "../../shared/json-api";

// The settings are kept as entered (empty optional entries are ignored by
// validateJsonApiConfig); test and save validate them, so a half-filled form
// simply has no endpoint yet.
export type JsonApiDraft = {
  list_url: string;
  pagination: {
    type: "none" | "page" | "offset";
    page_param?: string;
    size_param?: string;
    offset_param?: string;
    first_page?: number;
    page_size: number;
    max_pages: number;
  };
  records_path: string;
  total_path?: string;
  fields: Partial<Record<JsonApiField, string>>;
  exclude?: JsonApiExcludeRule[];
  detail_hosts?: string[];
  /** Per-job detail request; set outside this form, kept when it is saved. */
  detail?: JsonApiConfig["detail"];
  sort?: "newest_first" | "unknown";
};

export const emptyJsonApiDraft: JsonApiDraft = {
  list_url: "",
  pagination: {
    type: "page",
    page_param: "page",
    size_param: "",
    first_page: 1,
    page_size: 100,
    max_pages: 10,
  },
  records_path: "",
  total_path: "",
  fields: { id: "", title: "" },
  exclude: [],
  detail_hosts: [],
};

/** Drops empty optional entries so the stored settings stay minimal. */
export function cleanJsonApiDraft(draft: JsonApiDraft) {
  const p = draft.pagination;
  const fields = Object.fromEntries(
    Object.entries(draft.fields).filter(([, path]) => path?.trim()),
  );
  return {
    list_url: draft.list_url.trim(),
    pagination:
      p.type === "none"
        ? { type: p.type, page_size: p.page_size, max_pages: 1 }
        : {
            type: p.type,
            ...(p.type === "page"
              ? {
                  page_param: p.page_param?.trim() || "page",
                  first_page: p.first_page ?? 1,
                }
              : { offset_param: p.offset_param?.trim() || "offset" }),
            ...(p.size_param?.trim()
              ? { size_param: p.size_param.trim() }
              : {}),
            page_size: p.page_size,
            max_pages: p.max_pages,
          },
    records_path: draft.records_path.trim(),
    ...(draft.total_path?.trim()
      ? { total_path: draft.total_path.trim() }
      : {}),
    fields,
    ...(draft.exclude?.length ? { exclude: draft.exclude } : {}),
    ...(draft.detail_hosts?.length ? { detail_hosts: draft.detail_hosts } : {}),
    ...(draft.detail ? { detail: draft.detail } : {}),
    ...(draft.sort === "newest_first" ? { sort: "newest_first" } : {}),
  } as unknown as JsonApiConfig;
}

const fieldHelp: Partial<Record<JsonApiField, string>> = {
  id: "Required. Stays the same for a job between runs.",
  title: "Required.",
  posted_at: "ISO date or date-time. Leave empty if the API has none.",
};

export function JsonApiSettings({
  value,
  onChange,
}: {
  value: JsonApiDraft;
  onChange: (draft: JsonApiDraft) => void;
}) {
  const p = value.pagination,
    rules = value.exclude ?? [];
  // Typed text, so a trailing comma is kept while the next host is entered.
  const [hosts, setHosts] = useState((value.detail_hosts ?? []).join(", "));
  const set = (changes: Partial<JsonApiDraft>) =>
    onChange({ ...value, ...changes });
  const page = (changes: Partial<JsonApiDraft["pagination"]>) =>
    set({ pagination: { ...p, ...changes } });
  const rule = (index: number, changes: Partial<JsonApiExcludeRule>) =>
    set({
      exclude: rules.map((current, i) =>
        i === index
          ? ({ ...current, ...changes } as JsonApiExcludeRule)
          : current,
      ),
    });
  const number = (raw: string) => (raw === "" ? 0 : Number(raw));
  return (
    <fieldset className="cmp-field-wide cmp-form-grid">
      <legend className="font-medium">JSON API settings</legend>
      <p className="cmp-help cmp-field-wide">
        Open the careers page with the browser&apos;s network tab and find the
        request that returns the jobs as JSON. Paths are dot paths such as data,
        location.city or locations.0.name.
      </p>
      <div className="cmp-field cmp-field-wide">
        <Label htmlFor="json-list-url">Jobs list URL *</Label>
        <Input
          id="json-list-url"
          type="url"
          value={value.list_url}
          maxLength={2048}
          required
          placeholder="https://api.example.com/jobs?country=in"
          onChange={(event) => set({ list_url: event.target.value })}
        />
        <p className="cmp-help">
          https only, a public host name (no IP address, port or login). Leave
          paging parameters out; they are added below.
        </p>
      </div>
      <div className="cmp-field">
        <Label htmlFor="json-paging">Paging</Label>
        <SelectField
          id="json-paging"
          value={p.type}
          onValueChange={(type) =>
            page({ type: type as JsonApiDraft["pagination"]["type"] })
          }
        >
          <SelectOption value="none">One response</SelectOption>
          <SelectOption value="page">Page number</SelectOption>
          <SelectOption value="offset">Offset</SelectOption>
        </SelectField>
      </div>
      <div className="cmp-field">
        <Label htmlFor="json-page-size">Jobs per page</Label>
        <Input
          id="json-page-size"
          type="number"
          min={jsonApiLimits.pageSize[0]}
          max={jsonApiLimits.pageSize[1]}
          value={p.page_size}
          onChange={(event) => page({ page_size: number(event.target.value) })}
        />
      </div>
      {p.type !== "none" && (
        <>
          <div className="cmp-field">
            <Label htmlFor="json-sort">List order</Label>
            <SelectField
              id="json-sort"
              value={value.sort ?? "unknown"}
              onValueChange={(sort) =>
                set({ sort: sort as JsonApiDraft["sort"] })
              }
            >
              <SelectOption value="unknown">
                Unknown (read every page)
              </SelectOption>
              <SelectOption value="newest_first">
                Newest first (stop at seen jobs)
              </SelectOption>
            </SelectField>
          </div>
          <div className="cmp-field">
            <Label htmlFor="json-page-param">
              {p.type === "page" ? "Page parameter" : "Offset parameter"}
            </Label>
            <Input
              id="json-page-param"
              value={(p.type === "page" ? p.page_param : p.offset_param) ?? ""}
              maxLength={64}
              placeholder={p.type === "page" ? "page" : "offset"}
              onChange={(event) =>
                page(
                  p.type === "page"
                    ? { page_param: event.target.value }
                    : { offset_param: event.target.value },
                )
              }
            />
          </div>
          <div className="cmp-field">
            <Label htmlFor="json-size-param">Page size parameter</Label>
            <Input
              id="json-size-param"
              value={p.size_param ?? ""}
              maxLength={64}
              placeholder="size (optional)"
              onChange={(event) => page({ size_param: event.target.value })}
            />
          </div>
          {p.type === "page" && (
            <div className="cmp-field">
              <Label htmlFor="json-first-page">First page number</Label>
              <SelectField
                id="json-first-page"
                value={String(p.first_page ?? 1)}
                onValueChange={(first) => page({ first_page: Number(first) })}
              >
                <SelectOption value="0">0</SelectOption>
                <SelectOption value="1">1</SelectOption>
              </SelectField>
            </div>
          )}
          <div className="cmp-field">
            <Label htmlFor="json-max-pages">Most pages per run</Label>
            <Input
              id="json-max-pages"
              type="number"
              min={jsonApiLimits.maxPages[0]}
              max={jsonApiLimits.maxPages[1]}
              value={p.max_pages}
              onChange={(event) =>
                page({ max_pages: number(event.target.value) })
              }
            />
          </div>
        </>
      )}
      <div className="cmp-field">
        <Label htmlFor="json-records-path">Jobs array path</Label>
        <Input
          id="json-records-path"
          value={value.records_path}
          maxLength={200}
          placeholder="data (empty if the response is the array)"
          onChange={(event) => set({ records_path: event.target.value })}
        />
      </div>
      <div className="cmp-field">
        <Label htmlFor="json-total-path">Total count path</Label>
        <Input
          id="json-total-path"
          value={value.total_path ?? ""}
          maxLength={200}
          placeholder="count (optional)"
          onChange={(event) => set({ total_path: event.target.value })}
        />
      </div>
      <p className="cmp-field-wide font-medium">Field map</p>
      {jsonApiFieldKeys.map((key) => (
        <div className="cmp-field" key={key}>
          <Label htmlFor={"json-field-" + key}>
            {jsonApiFieldLabels[key]}
            {key === "id" || key === "title" ? " *" : ""}
          </Label>
          <Input
            id={"json-field-" + key}
            value={value.fields[key] ?? ""}
            maxLength={200}
            required={key === "id" || key === "title"}
            onChange={(event) =>
              set({ fields: { ...value.fields, [key]: event.target.value } })
            }
          />
          {fieldHelp[key] && <p className="cmp-help">{fieldHelp[key]}</p>}
        </div>
      ))}
      <p className="cmp-field-wide font-medium">Skip rules</p>
      <p className="cmp-help cmp-field-wide">
        A job matching any rule is left out, for example a deleted_at value that
        is present, or a status not equal to 1.
      </p>
      {rules.map((current, index) => (
        <div className="cmp-field-wide cmp-actions" key={index}>
          <Input
            aria-label={`Skip rule ${index + 1} field path`}
            value={current.path}
            maxLength={200}
            placeholder="deleted_at"
            onChange={(event) => rule(index, { path: event.target.value })}
          />
          <SelectField
            aria-label={`Skip rule ${index + 1} check`}
            value={current.op}
            onValueChange={(op) =>
              rule(index, {
                op: op as JsonApiExcludeRule["op"],
                ...(op === "present" ? { value: undefined } : {}),
              })
            }
          >
            <SelectOption value="present">has a value</SelectOption>
            <SelectOption value="equals">equals</SelectOption>
            <SelectOption value="not_equals">does not equal</SelectOption>
          </SelectField>
          {current.op !== "present" && (
            <Input
              aria-label={`Skip rule ${index + 1} value`}
              value={current.value ?? ""}
              maxLength={200}
              onChange={(event) => rule(index, { value: event.target.value })}
            />
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove skip rule ${index + 1}`}
            onClick={() =>
              set({ exclude: rules.filter((_, i) => i !== index) })
            }
          >
            <DeleteIcon />
          </Button>
        </div>
      ))}
      {rules.length < jsonApiLimits.excludeRules && (
        <div className="cmp-field-wide">
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={() =>
              set({ exclude: [...rules, { path: "", op: "present" }] })
            }
          >
            <AddIcon />
            Add skip rule
          </Button>
        </div>
      )}
      <div className="cmp-field cmp-field-wide">
        <Label htmlFor="json-detail-hosts">Job page hosts</Label>
        <Input
          id="json-detail-hosts"
          value={hosts}
          maxLength={300}
          placeholder="www.example.com (optional, up to 3)"
          onChange={(event) => {
            setHosts(event.target.value);
            set({
              detail_hosts: event.target.value
                .split(",")
                .map((host) => host.trim())
                .filter(Boolean),
            });
          }}
        />
        <p className="cmp-help">
          Only used to read a posting date from a job&apos;s own page when the
          list has none.
        </p>
      </div>
    </fieldset>
  );
}
