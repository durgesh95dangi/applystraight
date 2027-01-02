import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from "react";
import { Link } from "react-router-dom";

import { ExternalIcon } from "@/components/ui/icons";
import type { Company, CompanySummary } from "../../shared/companies";

import { StatusBadge, LoadingSkeleton } from "../components/Page";
import { RowActions } from "../components/RowActions";
import { StatCard } from "../Dashboard";
import { saveCompany } from "./api";

export function CompanyLogo({ name }: { name: string }) {
  // Initials deliberately avoid fetching arbitrary remote logo URLs on either tier.
  return (
    <span className="cmp-logo" aria-hidden="true">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => Array.from(part)[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function CompanyStatusBadge({ status }: { status: Company["status"] }) {
  return (
    <StatusBadge tone={status === "active" ? "success" : "neutral"}>
      {status === "active" ? "Active" : "Inactive"}
    </StatusBadge>
  );
}
/** Scan grade from the posting score (A/B/C get priority scans, D daily only). */
export function CompanyGradeBadge({
  grade = "D",
  score = 0,
  pinned = false,
  boosted = false,
}: {
  grade?: string;
  score?: number;
  pinned?: boolean;
  boosted?: boolean;
}) {
  const note = pinned
    ? " (pinned by an admin)"
    : boosted
      ? " (raised for a burst of new jobs)"
      : "";
  return (
    <span
      title={`Grade ${grade}, posting score ${score}${note}. A, B and C get extra scans every 4, 8 or 12 hours by default; D is scanned once a day.`}
    >
      <StatusBadge tone={grade === "D" ? "neutral" : "success"}>
        {grade}
        {pinned ? " · pinned" : boosted ? " · burst" : ""}
      </StatusBadge>{" "}
      <span className="cmp-company-count">{score}</span>
    </span>
  );
}
export function ExternalCompanyLink({
  url,
  children,
}: {
  url: string;
  children: React.ReactNode;
}) {
  return (
    <a
      className="adm-text-link cmp-external"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
    >
      {children}
      <ExternalIcon size="sm" />
      <span className="adm-sr-only"> (opens in a new tab)</span>
    </a>
  );
}
export function CompanyStats({
  summary,
  loading,
  addedTitle,
}: {
  summary?: CompanySummary;
  loading: boolean;
  /** "Added this week": shows the companies added in the chosen period. */
  addedTitle?: string;
}) {
  return (
    <div className="adm-stats-grid">
      {(
        [
          ["Total companies", "total"],
          ["Active companies", "active"],
          ["Inactive companies", "inactive"],
          ["With career pages", "with_careers"],
          ...(addedTitle ? ([[addedTitle, "added_in_period"]] as const) : []),
        ] as const
      ).map(([title, key]) => (
        <StatCard
          key={key}
          title={title}
          value={summary?.[key] ?? null}
          loading={loading}
          supporting={
            summary
              ? "Across your company registry"
              : "Company counts unavailable"
          }
        />
      ))}
    </div>
  );
}
export function CompanyRowActions({
  company,
  onStatus,
  onSyncNow,
  syncBusy = false,
}: {
  company: Company;
  onStatus: (company: Company) => void;
  onSyncNow?: (company: Company) => void;
  syncBusy?: boolean;
}) {
  const isActive = company.status === "active";
  return (
    <RowActions
      run={
        onSyncNow
          ? {
              onClick: () => onSyncNow(company),
              label: `Start sync for ${company.name}`,
              title: "Queue a sync for this company",
              disabled: !isActive,
              loading: syncBusy,
            }
          : undefined
      }
      view={{
        to: `/admin/companies/${company.id}`,
        label: `View ${company.name}`,
        title: "View company",
      }}
      edit={{
        to: `/admin/companies/${company.id}/edit`,
        label: `Edit ${company.name}`,
        title: "Edit company",
      }}
      remove={{
        onClick: () => onStatus(company),
        isInactive: !isActive,
        label: `${isActive ? "Deactivate" : "Activate"} ${company.name}`,
        title: isActive ? "Deactivate company" : "Activate company",
      }}
      more={{
        label: `Actions for ${company.name}`,
        children: (
          <>
            <DropdownMenuItem asChild>
              <Link
                className="adm-menu-item"
                to={`/admin/companies/${company.id}?tab=sync`}
              >
                Synchronization schedule
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a
                className="adm-menu-item"
                href={company.website_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit official website <ExternalIcon />
              </a>
            </DropdownMenuItem>
            {company.careers_url && (
              <DropdownMenuItem asChild>
                <a
                  className="adm-menu-item"
                  href={company.careers_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Visit career page <ExternalIcon />
                </a>
              </DropdownMenuItem>
            )}
          </>
        ),
      }}
    />
  );
}
export function CompanyStatusDialog({
  company,
  onClose,
  onSaved,
}: {
  company: Company | null;
  onClose: () => void;
  onSaved: (company: Company) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const action = company?.status === "active" ? "Deactivate" : "Activate";
  async function confirm() {
    if (!company || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await saveCompany(
        {
          status: company.status === "active" ? "inactive" : "active",
          expected_version: company.version,
        },
        company,
      );
      onSaved(updated);
      onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog
      open={!!company}
      onOpenChange={(open) => {
        if (!open && !busy) {
          setError("");
          onClose();
        }
      }}
    >
      <AlertDialogContent
        overlayClassName="adm-theme cmp-dialog-overlay"
        className="adm-theme cmp-dialog"
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <AlertDialogTitle>{action} company?</AlertDialogTitle>
        <AlertDialogDescription>
          {company?.name}.{" "}
          {action === "Deactivate"
            ? "The record and its history will be preserved. Inactive companies will be ineligible for future discovery and automatic synchronization."
            : "This restores the existing company record to active status."}
        </AlertDialogDescription>
        {error && (
          <p className="cmp-field-error" role="alert">
            {error} Close this dialog and refresh the page to load any changes.
          </p>
        )}
        <div className="cmp-actions">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={busy}>
              Cancel
            </Button>
          </AlertDialogCancel>
          <Button disabled={busy} onClick={confirm}>
            {busy ? "Saving…" : `${action} company`}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
export function CompanyLoading() {
  return (
    <div role="status" aria-label="Loading companies">
      <span className="adm-sr-only">Loading companies…</span>
      <LoadingSkeleton className="adm-skeleton-panel" />
    </div>
  );
}
