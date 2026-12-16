import { FeedbackNotice } from "../components/FeedbackNotice";
import { CompanyScheduleFields } from "./CompanyScheduleFields";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SectionCard, ErrorState } from "../components/Page";
import { companyRequest, useCompanyResource } from "./api";
import type {
  CompanyScheduleInput,
  ScheduleFrequency,
} from "../../shared/sync";
type Schedule = {
  company_id: string;
  enabled: boolean;
  timezone: string;
  daily_times: string[];
  version: number;
  next_run_at: string | null;
  last_queued_at?: string | null;
  frequency?: ScheduleFrequency;
  posting_score?: number;
  score_grade?: string;
  grade?: string;
  grade_override?: string | null;
  boost_until?: string | null;
  new_jobs_7d?: number;
  new_jobs_30d?: number;
  priority_next_run_at?: string | null;
  priority_last_queued_at?: string | null;
  cycles?: Record<"A" | "B" | "C" | "D", number>;
  company: { name: string; status: string };
};
const when = (value: string | null | undefined, zone: string) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: zone,
        dateStyle: "medium",
        timeStyle: "short",
      }) +
      " (" +
      zone +
      ")"
    : "Not scheduled";
function ScheduleForm({ data, saved }: { data: Schedule; saved: () => void }) {
  const [schedule, setSchedule] = useState<CompanyScheduleInput>({
      enabled: data.enabled,
      daily_times: data.daily_times.map((t) => t.slice(0, 5)),
      timezone: data.timezone,
      frequency: data.frequency ?? ("auto" as ScheduleFrequency),
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { enabled, daily_times: times, timezone: zone, frequency } = schedule;
  const cycles = data.cycles ?? { A: 4, B: 8, C: 12, D: 24 },
    effective = data.grade_override ?? data.grade ?? "D",
    boosted =
      !data.grade_override &&
      !!data.boost_until &&
      new Date(data.boost_until) > new Date();
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await companyRequest(
        "/api/admin/companies/" + data.company_id + "/sync",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version: data.version,
            enabled,
            timezone: zone,
            daily_times: times,
            frequency,
          }),
        },
      );
      saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="cmp-form company-sync-form" onSubmit={save}>
      <CompanyScheduleFields
        value={schedule}
        onChange={setSchedule}
        disabled={busy}
      />
      <p className="cmp-help">
        Every active company is scanned once every {cycles.D} hours. Companies
        that post often also get priority scans: grade A every {cycles.A} hours,
        B every {cycles.B} and C every {cycles.C}. The grade comes from the
        posting score (3 points per new job in the last 7 days, 2 for days 8 to
        14, 1 for days 15 to 30) unless you pin one. Fixed daily times set when
        the daily scan runs. Applies to all enabled, connected ATS boards for
        this company, including boards added later.
      </p>
      {data.company.status !== "active" && (
        <FeedbackNotice>
          This company is inactive. Activate it before scheduled jobs can run.
        </FeedbackNotice>
      )}
      <dl className="cmp-facts">
        <div>
          <dt>Grade</dt>
          <dd>
            {effective}
            {data.grade_override
              ? " (pinned)"
              : boosted
                ? ` (raised from ${data.score_grade} for a burst of new jobs until ${when(data.boost_until, zone)})`
                : ""}
          </dd>
        </div>
        <div>
          <dt>Posting score</dt>
          <dd>
            {data.posting_score ?? 0} ({data.new_jobs_7d ?? 0} new jobs in 7
            days, {data.new_jobs_30d ?? 0} in 30 days)
          </dd>
        </div>
        <div>
          <dt>Next daily scan</dt>
          <dd>{enabled ? when(data.next_run_at, zone) : "Not scheduled"}</dd>
        </div>
        <div>
          <dt>Next priority scan</dt>
          <dd>
            {enabled && effective !== "D"
              ? when(data.priority_next_run_at, zone) +
                ` · every ${cycles[effective as "A" | "B" | "C"]} hours`
              : "None (grade D gets the daily scan only)"}
          </dd>
        </div>
      </dl>
      {error && (
        <p role="alert" className="cmp-field-error">
          {error}
        </p>
      )}
      <div className="cmp-actions">
        <Button disabled={busy}>
          {busy ? "Saving…" : "Save company schedule"}
        </Button>
      </div>
    </form>
  );
}
export function CompanySyncSettings({ id }: { id: string }) {
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const resource = useCompanyResource<Schedule>(
    "/api/admin/companies/" + id + "/sync",
  );
  return (
    <SectionCard
      title="Company synchronization schedule"
      description="Choose when this company’s jobs are fetched each day."
      action={
        <div className="cmp-actions">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const result = await companyRequest<{ runs: unknown[] }>(
                  "/api/admin/companies/" + id + "/sync",
                  { method: "POST" },
                );
                setNotice(
                  "Queued synchronization for " +
                    result.runs.length +
                    " board(s).",
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Sync Now
          </Button>
        </div>
      }
    >
      {error && <p role="alert">{error}</p>}
      {notice && <FeedbackNotice role="status">{notice}</FeedbackNotice>}
      {resource.error ? (
        <ErrorState
          description={resource.error.message}
          onRetry={resource.reload}
        />
      ) : resource.data ? (
        <ScheduleForm
          key={resource.data.version}
          data={resource.data}
          saved={() => {
            setNotice("Company schedule saved.");
            resource.reload();
          }}
        />
      ) : (
        <p>Loading company schedule…</p>
      )}
    </SectionCard>
  );
}
