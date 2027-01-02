import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  htmlDateFormats,
  htmlPageLimits,
  type HtmlPageConfig,
} from "../../shared/html-page";
import { companyRequest } from "../companies/api";

// Settings as typed; test and save validate them (validateHtmlPageConfig).
export type HtmlPageDraft = {
  list_url: string;
  pagination: {
    type: "none" | "page" | "offset" | "next_link";
    page_param?: string;
    offset_param?: string;
    first_page?: 0 | 1;
    page_size?: number;
    next_link_selector?: string;
    max_pages: number;
  };
  sort: "newest_first" | "unknown";
  mode: "auto" | "jsonld" | "selectors";
  selectors?: {
    item: string;
    title: string;
    link: string;
    location?: string;
    date?: string;
    department?: string;
  };
  id_from: "url_path_last" | "url_regex" | "attribute";
  id_regex?: string;
  id_attribute?: string;
  date_format?: (typeof htmlDateFormats)[number];
  detail?: {
    enabled: boolean;
    description_selector?: string;
    use_jsonld: boolean;
  };
};

export const emptyHtmlPageDraft: HtmlPageDraft = {
  list_url: "",
  pagination: { type: "none", max_pages: 1 },
  sort: "unknown",
  mode: "auto",
  id_from: "url_path_last",
  detail: { enabled: false, use_jsonld: true },
};

const trimmed = (value?: string) => value?.trim() || undefined;

/** Drops empty optional entries so the stored settings stay minimal. */
export function cleanHtmlPageDraft(draft: HtmlPageDraft) {
  const p = draft.pagination,
    s = draft.selectors;
  const selectors =
    s && (s.item.trim() || s.title.trim() || s.link.trim())
      ? Object.fromEntries(
          Object.entries(s)
            .map(([key, value]) => [key, trimmed(value)])
            .filter(([, value]) => value),
        )
      : undefined;
  return {
    list_url: draft.list_url.trim(),
    pagination:
      p.type === "none"
        ? { type: "none", max_pages: 1 }
        : {
            type: p.type,
            ...(p.type === "page"
              ? {
                  page_param: trimmed(p.page_param) ?? "page",
                  first_page: p.first_page ?? 1,
                }
              : {}),
            ...(p.type === "offset"
              ? {
                  offset_param: trimmed(p.offset_param) ?? "offset",
                  page_size: p.page_size ?? 20,
                }
              : {}),
            ...(p.type === "next_link"
              ? { next_link_selector: trimmed(p.next_link_selector) ?? "" }
              : {}),
            max_pages: p.max_pages,
          },
    sort: draft.sort,
    mode: draft.mode,
    ...(selectors && draft.mode !== "jsonld" ? { selectors } : {}),
    id_from: draft.id_from,
    ...(draft.id_from === "url_regex"
      ? { id_regex: draft.id_regex ?? "" }
      : {}),
    ...(draft.id_from === "attribute"
      ? { id_attribute: trimmed(draft.id_attribute) ?? "" }
      : {}),
    ...(draft.date_format ? { date_format: draft.date_format } : {}),
    ...(draft.detail?.enabled
      ? {
          detail: {
            enabled: true,
            use_jsonld: draft.detail.use_jsonld,
            ...(trimmed(draft.detail.description_selector)
              ? {
                  description_selector: trimmed(
                    draft.detail.description_selector,
                  ),
                }
              : {}),
          },
        }
      : {}),
  } as unknown as HtmlPageConfig;
}

type Detected = {
  message: string;
  config: HtmlPageDraft | null;
  suggestion: { label: string; board_url: string } | null;
};

const selectorFields = [
  ["item", "Job item *", "li.job, .opening"],
  ["title", "Title (inside the item) *", "h3, .title"],
  ["link", "Link (inside the item) *", "a"],
  ["location", "Location", ".location"],
  ["date", "Posted date", "time, .date"],
  ["department", "Department", ".team"],
] as const;

export function HtmlPageSettings({
  value,
  onChange,
  onUseAts,
}: {
  value: HtmlPageDraft;
  onChange: (draft: HtmlPageDraft) => void;
  /** The page links to a supported ATS board: switch to that method. */
  onUseAts: (boardUrl: string) => void;
}) {
  const [detecting, setDetecting] = useState(false),
    [detected, setDetected] = useState<Detected | null>(null),
    [detectError, setDetectError] = useState<string | null>(null);
  const p = value.pagination,
    s = value.selectors ?? { item: "", title: "", link: "" };
  const set = (changes: Partial<HtmlPageDraft>) =>
    onChange({ ...value, ...changes });
  const page = (changes: Partial<HtmlPageDraft["pagination"]>) =>
    set({ pagination: { ...p, ...changes } });
  const number = (raw: string) => (raw === "" ? 0 : Number(raw));
  async function detect() {
    setDetecting(true);
    setDetectError(null);
    setDetected(null);
    try {
      const result = await companyRequest<Detected>(
        "/api/admin/ats/html-detect",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: value.list_url.trim() }),
        },
      );
      setDetected(result);
      if (result.config) onChange({ ...value, ...result.config });
    } catch (error) {
      setDetectError((error as Error).message);
    } finally {
      setDetecting(false);
    }
  }
  return (
    <fieldset className="cmp-field-wide cmp-form-grid">
      <legend className="font-medium">HTML page settings</legend>
      <p className="cmp-help cmp-field-wide">
        For careers pages that list jobs in their HTML. Detect reads the page:
        JobPosting data fills the settings in; a link to a supported ATS board
        points you to that method. Pages that need JavaScript to show jobs
        can&apos;t be read.
      </p>
      <div className="cmp-field cmp-field-wide">
        <Label htmlFor="html-list-url">Jobs page URL *</Label>
        <div className="cmp-actions">
          <Input
            id="html-list-url"
            type="url"
            value={value.list_url}
            maxLength={2048}
            required
            placeholder="https://www.example.com/careers"
            onChange={(event) => set({ list_url: event.target.value })}
          />
          <Button
            type="button"
            variant="outline"
            disabled={detecting || !value.list_url.trim()}
            onClick={detect}
          >
            {detecting ? "Detecting…" : "Detect"}
          </Button>
        </div>
        {detected && (
          <p className="cmp-help" role="status">
            {detected.message}{" "}
            {detected.suggestion && !detected.config && (
              <Button
                type="button"
                variant="link"
                className="h-auto px-0"
                onClick={() => onUseAts(detected.suggestion!.board_url)}
              >
                Use {detected.suggestion.label}
              </Button>
            )}
          </p>
        )}
        {detectError && (
          <p className="cmp-help" role="alert">
            {detectError}
          </p>
        )}
      </div>
      <div className="cmp-field">
        <Label htmlFor="html-mode">Read jobs from</Label>
        <SelectField
          id="html-mode"
          value={value.mode}
          onValueChange={(mode) => set({ mode: mode as HtmlPageDraft["mode"] })}
        >
          <SelectOption value="auto">
            JobPosting data, else selectors
          </SelectOption>
          <SelectOption value="jsonld">JobPosting data only</SelectOption>
          <SelectOption value="selectors">Selectors only</SelectOption>
        </SelectField>
      </div>
      <div className="cmp-field">
        <Label htmlFor="html-sort">List order</Label>
        <SelectField
          id="html-sort"
          value={value.sort}
          onValueChange={(sort) => set({ sort: sort as HtmlPageDraft["sort"] })}
        >
          <SelectOption value="unknown">Unknown (read every page)</SelectOption>
          <SelectOption value="newest_first">
            Newest first (stop at seen jobs)
          </SelectOption>
        </SelectField>
      </div>
      {value.mode !== "jsonld" &&
        selectorFields.map(([key, label, placeholder]) => (
          <div className="cmp-field" key={key}>
            <Label htmlFor={"html-sel-" + key}>{label}</Label>
            <Input
              id={"html-sel-" + key}
              value={s[key] ?? ""}
              maxLength={htmlPageLimits.selectorLength}
              placeholder={placeholder}
              onChange={(event) =>
                set({ selectors: { ...s, [key]: event.target.value } })
              }
            />
          </div>
        ))}
      <div className="cmp-field">
        <Label htmlFor="html-id-from">Job ID from</Label>
        <SelectField
          id="html-id-from"
          value={value.id_from}
          onValueChange={(id_from) =>
            set({ id_from: id_from as HtmlPageDraft["id_from"] })
          }
        >
          <SelectOption value="url_path_last">
            Last part of the job link
          </SelectOption>
          <SelectOption value="url_regex">Pattern on the job link</SelectOption>
          <SelectOption value="attribute">
            Attribute of the job item
          </SelectOption>
        </SelectField>
      </div>
      {value.id_from === "url_regex" && (
        <div className="cmp-field">
          <Label htmlFor="html-id-regex">ID pattern (first group)</Label>
          <Input
            id="html-id-regex"
            value={value.id_regex ?? ""}
            maxLength={200}
            placeholder="/jobs/(\d+)"
            onChange={(event) => set({ id_regex: event.target.value })}
          />
        </div>
      )}
      {value.id_from === "attribute" && (
        <div className="cmp-field">
          <Label htmlFor="html-id-attribute">ID attribute</Label>
          <Input
            id="html-id-attribute"
            value={value.id_attribute ?? ""}
            maxLength={64}
            placeholder="data-job-id"
            onChange={(event) => set({ id_attribute: event.target.value })}
          />
        </div>
      )}
      <div className="cmp-field">
        <Label htmlFor="html-date-format">Date format</Label>
        <SelectField
          id="html-date-format"
          value={value.date_format ?? "iso"}
          onValueChange={(format) =>
            set({ date_format: format as HtmlPageDraft["date_format"] })
          }
        >
          {htmlDateFormats.map((format) => (
            <SelectOption key={format} value={format}>
              {format === "relative" ? "relative (2 days ago)" : format}
            </SelectOption>
          ))}
        </SelectField>
      </div>
      <div className="cmp-field">
        <Label htmlFor="html-paging">Paging</Label>
        <SelectField
          id="html-paging"
          value={p.type}
          onValueChange={(type) =>
            page({
              type: type as HtmlPageDraft["pagination"]["type"],
              max_pages: type === "none" ? 1 : Math.max(p.max_pages, 5),
            })
          }
        >
          <SelectOption value="none">One page</SelectOption>
          <SelectOption value="page">Page number</SelectOption>
          <SelectOption value="offset">Offset</SelectOption>
          <SelectOption value="next_link">Next-page link</SelectOption>
        </SelectField>
      </div>
      {p.type === "page" && (
        <div className="cmp-field">
          <Label htmlFor="html-page-param">Page parameter</Label>
          <Input
            id="html-page-param"
            value={p.page_param ?? ""}
            maxLength={40}
            placeholder="page"
            onChange={(event) => page({ page_param: event.target.value })}
          />
        </div>
      )}
      {p.type === "offset" && (
        <>
          <div className="cmp-field">
            <Label htmlFor="html-offset-param">Offset parameter</Label>
            <Input
              id="html-offset-param"
              value={p.offset_param ?? ""}
              maxLength={40}
              placeholder="offset"
              onChange={(event) => page({ offset_param: event.target.value })}
            />
          </div>
          <div className="cmp-field">
            <Label htmlFor="html-page-size">Jobs per page</Label>
            <Input
              id="html-page-size"
              type="number"
              min={htmlPageLimits.pageSize[0]}
              max={htmlPageLimits.pageSize[1]}
              value={p.page_size ?? 20}
              onChange={(event) =>
                page({ page_size: number(event.target.value) })
              }
            />
          </div>
        </>
      )}
      {p.type === "next_link" && (
        <div className="cmp-field">
          <Label htmlFor="html-next-link">Next-page link selector</Label>
          <Input
            id="html-next-link"
            value={p.next_link_selector ?? ""}
            maxLength={htmlPageLimits.selectorLength}
            placeholder="a[rel=next]"
            onChange={(event) =>
              page({ next_link_selector: event.target.value })
            }
          />
        </div>
      )}
      {p.type !== "none" && (
        <div className="cmp-field">
          <Label htmlFor="html-max-pages">Most pages per run</Label>
          <Input
            id="html-max-pages"
            type="number"
            min={htmlPageLimits.maxPages[0]}
            max={htmlPageLimits.maxPages[1]}
            value={p.max_pages}
            onChange={(event) =>
              page({ max_pages: number(event.target.value) })
            }
          />
        </div>
      )}
      <div className="cmp-field">
        <Label htmlFor="html-detail">Job pages</Label>
        <SelectField
          id="html-detail"
          value={value.detail?.enabled ? "on" : "off"}
          onValueChange={(on) =>
            set({
              detail: {
                use_jsonld: true,
                ...value.detail,
                enabled: on === "on",
              },
            })
          }
        >
          <SelectOption value="off">Don&apos;t open job pages</SelectOption>
          <SelectOption value="on">
            Open new matching jobs&apos; pages
          </SelectOption>
        </SelectField>
        <p className="cmp-help">
          Only for unseen jobs that match a role and aren&apos;t stale. Reads
          the description, posting date, job type, location and pay.
        </p>
      </div>
      {value.detail?.enabled && (
        <div className="cmp-field">
          <Label htmlFor="html-description">Description selector</Label>
          <Input
            id="html-description"
            value={value.detail.description_selector ?? ""}
            maxLength={htmlPageLimits.selectorLength}
            placeholder=".job-description (if no JobPosting data)"
            onChange={(event) =>
              set({
                detail: {
                  ...value.detail!,
                  description_selector: event.target.value,
                },
              })
            }
          />
        </div>
      )}
    </fieldset>
  );
}
