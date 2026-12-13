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
  tier?: string;
  new_jobs_14d?: number;
  company: { name: string; status: string };
};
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
        Automatic checks busy companies every 8 hours, normal every 12, quiet
        once a day and dormant every 3 days, based on new jobs in the last 14
        days
        {data.tier
          ? ` (now ${data.tier}, ${data.new_jobs_14d ?? 0} new jobs in 14 days)`
          : ""}
        . Fixed daily times run at the local times you set. Applies to all
        enabled, connected ATS boards for this company, including boards added
        later.
      </p>
      {data.company.status !== "active" && (
        <FeedbackNotice>
          This company is inactive. Activate it before scheduled jobs can run.
        </FeedbackNotice>
      )}
      <dl className="cmp-facts">
        <div>
          <dt>Next scheduled run</dt>
          <dd>
            {enabled && data.next_run_at
              ? new Date(data.next_run_at).toLocaleString("en-IN", {
                  timeZone: zone,
                  dateStyle: "medium",
                  timeStyle: "short",
                }) +
                " (" +
                zone +
                ")"
              : "Not scheduled"}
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
