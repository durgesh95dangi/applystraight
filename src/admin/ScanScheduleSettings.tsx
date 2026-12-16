import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard, ErrorState } from "./components/Page";
import { companyRequest, useCompanyResource } from "./companies/api";
import {
  scanSettingRanges,
  scanSettingsProblem,
  type ScanSettingKey,
  type SyncSettings,
} from "../shared/sync";

type ScanSchedule = {
  version: number;
  settings: Record<ScanSettingKey, number>;
  grades: {
    grade: string;
    companies: number;
    pinned: number;
    boosted: number;
  }[];
};
const fields: { key: ScanSettingKey; label: string }[] = [
  { key: "daily_hours", label: "Daily scan for every company (hours)" },
  { key: "grade_a_hours", label: "Grade A priority scan (hours)" },
  { key: "grade_b_hours", label: "Grade B priority scan (hours)" },
  { key: "grade_c_hours", label: "Grade C priority scan (hours)" },
  { key: "grade_a_score", label: "Lowest score for grade A" },
  { key: "grade_b_score", label: "Lowest score for grade B" },
  { key: "grade_c_score", label: "Lowest score for grade C" },
  {
    key: "burst_jobs",
    label: "Burst: new jobs in 24 hours after 30 quiet days",
  },
  { key: "burst_days", label: "Burst: days kept at grade B or higher" },
  { key: "priority_concurrency", label: "Priority worker scans at once" },
];

/**
 * Posting-score grades and scan cycles (Synchronization → Overview). The
 * daily worker scans every active company once per daily cycle; the priority
 * worker scans grade A, B and C companies on their shorter cycles.
 */
export function ScanScheduleSettings() {
  const resource = useCompanyResource<ScanSchedule>(
    "/api/admin/sync/scan-schedule",
  );
  const [values, setValues] = useState<Record<ScanSettingKey, number>>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const data = resource.data;
  useEffect(() => {
    if (data) setValues(data.settings);
  }, [data]);
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!data || !values) return <p>Loading scan schedule…</p>;
  const problem = scanSettingsProblem(
    values as Pick<SyncSettings, ScanSettingKey>,
  );
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await companyRequest("/api/admin/sync/scan-schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: data!.version, ...values }),
      });
      setMessage("Saved. Grades were recalculated with the new cutoffs.");
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const count = (grade: string) =>
    data.grades.find((g) => g.grade === grade) ?? {
      companies: 0,
      pinned: 0,
      boosted: 0,
    };
  return (
    <SectionCard
      title="Scan schedule"
      description="Every active company is scanned once a day. Companies that post more get a higher grade and extra priority scans."
    >
      <p>
        Posting score = 3 points per new job in the last 7 days, 2 per new job 8
        to 14 days ago and 1 per new job 15 to 30 days ago. A company only drops
        a grade once its score is 20% below that grade's cutoff.
      </p>
      <dl className="cmp-facts">
        {["A", "B", "C", "D"].map((grade) => {
          const g = count(grade);
          return (
            <div key={grade}>
              <dt>Grade {grade}</dt>
              <dd>
                {g.companies.toLocaleString()} active companies
                {g.pinned ? ` · ${g.pinned} pinned` : ""}
                {g.boosted ? ` · ${g.boosted} raised by a burst` : ""}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="company-sync-fields">
        {fields.map(({ key, label }) => (
          <Label key={key}>
            {label}
            <Input
              type="number"
              min={scanSettingRanges[key][0]}
              max={scanSettingRanges[key][1]}
              step={1}
              required
              disabled={busy}
              value={values[key]}
              onChange={(event) =>
                setValues({ ...values, [key]: Number(event.target.value) })
              }
            />
          </Label>
        ))}
      </div>
      {problem && <p role="alert">{problem}</p>}
      <Button type="button" disabled={busy || !!problem} onClick={save}>
        Save scan schedule
      </Button>
      {message && <p role="status">{message}</p>}
    </SectionCard>
  );
}
