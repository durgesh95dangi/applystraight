import { InfoTip } from "./InfoTip";
import type { ReactNode } from "react";
import {
  type Icon,
  NeutralIcon,
  NoAccessIcon,
  WarningIcon,
} from "@/components/ui/icons";
import { Link } from "react-router-dom";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty } from "@/components/ui/empty";
import type { AdminNavigationItem } from "../navigation";

export function AdminHeading({
  title,
  description,
  as = "h2",
}: {
  title: string;
  description?: string;
  as?: "h1" | "h2" | "h3";
}) {
  const Heading = as;
  return (
    <div className="adm-heading-info inline-flex max-w-full min-w-0 items-center gap-1.5">
      <Heading tabIndex={as === "h1" ? -1 : undefined} className="min-w-0">
        {title}
      </Heading>
      {description && <InfoTip title={title}>{description}</InfoTip>}
    </div>
  );
}

export function AdminPageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="adm-page-header">
      <div>
        <AdminHeading as="h1" title={title} description={description} />
      </div>
      {children}
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
  title,
}: {
  children: ReactNode;
  tone?: "neutral" | "success";
  /** Tooltip explaining the status. */
  title?: string;
}) {
  return (
    <Badge
      variant="outline"
      // A badge cut short in a narrow table cell shows its full text on hover.
      title={title ?? (typeof children === "string" ? children : undefined)}
      className={`adm-badge adm-badge-${tone} transition-none`}
    >
      {children}
    </Badge>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`adm-section ${className}`}>
      <div className="adm-section-heading">
        <div>
          <AdminHeading title={title} description={description} />
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon = NeutralIcon,
  children,
  compact = false,
}: {
  title: string;
  description: string;
  icon?: Icon;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <Empty className={`adm-empty ${compact ? "adm-empty-compact" : ""}`}>
      <span className="adm-empty-icon">
        <Icon size="lg" />
      </span>
      <AdminHeading as="h3" title={title} description={description} />
      {children}
    </Empty>
  );
}

export function ErrorState({
  title = "We couldn’t load this page",
  description = "Please check your connection and try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <Alert variant="destructive" className="adm-error">
      <WarningIcon />
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}

export function LoadingSkeleton({ className = "" }: { className?: string }) {
  return (
    <Skeleton className={`adm-skeleton ${className}`} aria-hidden="true" />
  );
}

export function PageLoading() {
  return (
    <div
      className="adm-page-loading"
      role="status"
      aria-label="Verifying administrator access"
    >
      <span className="adm-sr-only">Verifying administrator access…</span>
      <LoadingSkeleton className="adm-skeleton-title" />
      <LoadingSkeleton className="adm-skeleton-description" />
      <div className="adm-stats-grid">
        {[1, 2, 3, 4].map((key) => (
          <div className="adm-stat-skeleton" key={key}>
            <LoadingSkeleton />
            <LoadingSkeleton className="adm-skeleton-value" />
          </div>
        ))}
      </div>
      <div className="adm-dashboard-grid">
        <LoadingSkeleton className="adm-skeleton-panel" />
        <LoadingSkeleton className="adm-skeleton-panel" />
      </div>
    </div>
  );
}

export function AccessDenied() {
  return (
    <main className="admin-page adm-theme">
      <Card className="admin-panel">
        <h1 className="adm-sr-only">Access denied</h1>
        <EmptyState
          icon={NoAccessIcon}
          title="Administrator access required"
          description="This account does not have permission to access the admin application."
        >
          <Link className="adm-text-link" to="/admin/login">
            Return to admin login
          </Link>
        </EmptyState>
      </Card>
    </main>
  );
}

export function AdminPagePlaceholder({
  page,
  children,
}: {
  page: AdminNavigationItem;
  children?: ReactNode;
}) {
  return (
    <>
      <AdminPageHeader title={page.title} description={page.description} />
      <SectionCard
        title={`${page.title} workspace`}
        action={<StatusBadge>Planned module</StatusBadge>}
      >
        <EmptyState
          icon={page.icon}
          title="This workspace is coming next"
          description={
            page.title === "Audit Logs"
              ? "Security events are recorded by the backend. The activity viewer will be added in a later phase."
              : "This module is planned for a future phase. There is no operational data to display yet."
          }
        />
        <div className="adm-planned">
          <h3>What will be available</h3>
          <ul>
            {page.planned.map((item) => (
              <li key={item}>
                <NeutralIcon size="sm" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </SectionCard>
      {children}
    </>
  );
}
