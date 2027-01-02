import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, SectionCard } from "./components/Page";
import { companyRequest, useCompanyResource } from "./companies/api";

type Setting = { days: number; changed_at: string; min: number; max: number };

/** How long a new account has the apply links free (Settings page). */
export function FreeTrialSettings() {
  const resource = useCompanyResource<Setting>("/api/admin/free-trial");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const data = resource.data;
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = Number(new FormData(event.currentTarget).get("days"));
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await companyRequest("/api/admin/free-trial", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days }),
      });
      setMessage(`Saved. The free trial is now ${days} days.`);
      resource.reload();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard title="Free trial">
      <p>
        Days are counted from each person&apos;s sign-up. After them, the apply
        links ask for a plan. More days help everyone at once. Fewer days count
        only for people who sign up after you save.
      </p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {data && (
        <form onSubmit={save} key={data.days}>
          <div className="cmp-filters">
            <Label>
              Free trial days
              <Input
                name="days"
                type="number"
                required
                min={data.min}
                max={data.max}
                step={1}
                defaultValue={data.days}
              />
            </Label>
          </div>
          <Button disabled={busy}>Save free trial days</Button>
        </form>
      )}
    </SectionCard>
  );
}
