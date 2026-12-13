import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SectionCard, ErrorState } from "./components/Page";
import { FeedbackNotice } from "./components/FeedbackNotice";
import { companyRequest, useCompanyResource } from "./companies/api";
import {
  alwaysRequiredForPublication,
  publicationRequirementLabels,
  type PublicationRequirements,
} from "../shared/sync";

type Publication = {
  version: number;
  publication_policy: "draft" | "auto";
  publication_requirements: PublicationRequirements;
  held: Record<string, number>;
  draft_boards: number;
};
const heldKeys: Record<keyof PublicationRequirements, string> = {
  role: "missing_role",
  location: "missing_location",
  employment_type: "missing_employment_type",
  seniority: "missing_seniority",
  no_open_warnings: "open_warnings",
};

/** Auto-publish switch and required fields (Synchronization → Overview). */
export function AutoPublishSettings() {
  const resource = useCompanyResource<Publication>(
    "/api/admin/sync/publication",
  );
  const [auto, setAuto] = useState(false),
    [required, setRequired] = useState<PublicationRequirements>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const data = resource.data;
  useEffect(() => {
    if (!data) return;
    setAuto(data.publication_policy === "auto");
    setRequired(data.publication_requirements);
  }, [data]);
  if (resource.error)
    return (
      <ErrorState
        description={resource.error.message}
        onRetry={resource.reload}
      />
    );
  if (!data || !required) return <p>Loading auto-publish settings…</p>;
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await companyRequest("/api/admin/sync/publication", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: data!.version,
          publication_policy: auto ? "auto" : "draft",
          publication_requirements: required,
        }),
      });
      setMessage(
        "Saved. Complete draft jobs are published on each company's next sync.",
      );
      resource.reload();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const keys = Object.keys(
    publicationRequirementLabels,
  ) as (keyof PublicationRequirements)[];
  return (
    <SectionCard title="Auto-publish">
      <Label>
        <Switch
          checked={auto}
          disabled={busy}
          onCheckedChange={(value) => setAuto(value === true)}
        />
        Publish complete jobs automatically after each sync
      </Label>
      <p>
        Always required: {alwaysRequiredForPublication.join(", ")}. Also
        required:
      </p>
      {keys.map((key) => (
        <Label key={key}>
          <Checkbox
            checked={required[key]}
            disabled={busy}
            onCheckedChange={(value) =>
              setRequired({ ...required, [key]: value === true })
            }
          />
          {publicationRequirementLabels[key]}
          <span>
            {" "}
            ({Number(data.held[heldKeys[key]] ?? 0).toLocaleString()} drafts
            missing it)
          </span>
        </Label>
      ))}
      <p>
        {Number(data.held.drafts ?? 0).toLocaleString()} active drafts ·{" "}
        {Number(data.held.missing_basics ?? 0).toLocaleString()} missing a
        title, apply link or description. Jobs you edited or hid yourself are
        never published automatically. Held jobs show their missing fields as
        review warnings in Jobs.
      </p>
      {data.draft_boards > 0 && (
        <FeedbackNotice>
          {data.draft_boards} boards are set to always keep jobs as drafts and
          are not auto-published.
        </FeedbackNotice>
      )}
      <Button type="button" disabled={busy} onClick={save}>
        Save auto-publish settings
      </Button>
      {message && <p role="status">{message}</p>}
    </SectionCard>
  );
}
