import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRef, useState, type FormEvent } from "react";

import { Download } from "lucide-react";
import { Button } from "../../components/ui/button";
import { companyRequest } from "./api";
const actions: Record<string, string> = {
  activate: "Activate companies",
  deactivate: "Deactivate companies",
  verify: "Queue connection verification",
};
export function CompanyBulkActions({
  ids,
  names,
  onClear,
  onDone,
}: {
  ids: string[];
  names: Record<string, string>;
  onClear: () => void;
  onDone: () => void;
}) {
  const [action, setAction] = useState(""),
    [open, setOpen] = useState(false),
    [reviewIds, setReviewIds] = useState<string[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [results, setResults] = useState<
      Array<{ id: string; name: string; success: boolean; error?: string }>
    >([]);
  const pending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await companyRequest<{
        results: Array<{ id: string; success: boolean; error?: string }>;
      }>("/api/admin/companies/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ids: reviewIds,
          confirmed: form.get("confirmed") === "on",
        }),
      });
      setResults(
        response.results.map((row) => ({
          ...row,
          name: names[row.id] ?? row.id,
        })),
      );
      setOpen(false);
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      {results.length > 0 && (
        <section
          className="adm-bulk-results"
          role="status"
          aria-label="Bulk company results"
        >
          <strong>
            {results.filter((row) => row.success).length} completed ·{" "}
            {results.filter((row) => !row.success).length} failed
          </strong>
          <ul>
            {results.map((row) => (
              <li key={row.id}>
                {row.name}: {row.success ? "Completed" : row.error}
              </li>
            ))}
          </ul>
        </section>
      )}
      {ids.length > 0 && (
        <div
          className="adm-bulk-bar"
          role="region"
          aria-label="Selected company actions"
        >
          <strong>
            {ids.length} {ids.length === 1 ? "company" : "companies"} selected
          </strong>
          <Label className="adm-sr-only" htmlFor="company-bulk-action">
            Bulk company action
          </Label>
          <SelectField
            id="company-bulk-action"
            value={action}
            onValueChange={(value) => setAction(value)}
          >
            <SelectOption value="">Choose an action…</SelectOption>
            {Object.entries(actions).map(([key, label]) => (
              <SelectOption key={key} value={key}>
                {label}
              </SelectOption>
            ))}
          </SelectField>
          <Dialog
            open={open}
            onOpenChange={(value) => {
              if (pending.current) return;
              if (value) {
                setReviewIds([...ids]);
                setError("");
              }
              setOpen(value);
            }}
          >
            <DialogTrigger asChild>
              <Button type="button" disabled={!action || ids.length > 50}>
                Review action
              </Button>
            </DialogTrigger>

            <DialogContent
              showCloseButton={false}
              overlayClassName="adm-theme adm-panel-overlay"
              className="adm-theme adm-action-dialog"
              onEscapeKeyDown={(event) => {
                if (pending.current) event.preventDefault();
              }}
              onPointerDownOutside={(event) => {
                if (pending.current) event.preventDefault();
              }}
            >
              <DialogTitle>
                {actions[action] ?? "Review company action"}
              </DialogTitle>
              <DialogDescription>
                Apply this action to {reviewIds.length} selected{" "}
                {reviewIds.length === 1 ? "company" : "companies"}. Each company
                is checked independently.
              </DialogDescription>
              <form onSubmit={submit}>
                {reviewIds.length > 10 && (
                  <Label className="adm-confirm-check">
                    <Checkbox name="confirmed" required />I confirm this action
                    affects {reviewIds.length} companies.
                  </Label>
                )}
                {error && <p role="alert">{error}</p>}
                <footer className="adm-panel-footer">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? "Applying…" : "Apply company action"}
                  </Button>
                </footer>
              </form>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline">
                <Download size={16} aria-hidden="true" />
                Export
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent className="adm-theme adm-dropdown" align="end">
              <DropdownMenuItem asChild>
                <a
                  className="adm-menu-item"
                  download
                  href={
                    "/api/admin/exports/companies?" +
                    ids.map((id) => "id=" + encodeURIComponent(id)).join("&")
                  }
                >
                  Export selected companies
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a
                  className="adm-menu-item"
                  download
                  href={
                    "/api/admin/exports/boards?" +
                    ids.map((id) => "id=" + encodeURIComponent(id)).join("&")
                  }
                >
                  Export selected ATS boards
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" variant="ghost" onClick={onClear}>
            Clear selection
          </Button>
        </div>
      )}
    </>
  );
}
