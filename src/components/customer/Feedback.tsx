import type { LucideIcon } from "lucide-react";
import { AlertCircle, CheckCircle2, CircleDashed, Clock3 } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import {
  Avatar as UiAvatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  icon: Icon = CircleDashed,
  action,
  className,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Empty
      className={cn(
        "rounded-xl border border-dashed border-border bg-card p-6 sm:p-10",
        className,
      )}
    >
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  onRetry,
  action,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
  action?: ReactNode;
}) {
  return (
    <Alert variant="destructive" className="my-2">
      <AlertCircle aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>{description}</p>
        {(onRetry || action) && (
          <div className="flex flex-wrap gap-2">
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )}
            {action}
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

export function LoadingSkeleton({
  rows = 3,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("space-y-3", className)}
      aria-busy="true"
      aria-label="Loading content"
    >
      {Array.from({ length: rows }, (_, idx) => (
        <Card key={idx} padding="compact" className="gap-3 p-5">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = "default",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "default" | "lg";
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";
  return (
    <UiAvatar size={size}>
      {src && <AvatarImage src={src} alt={name} />}
      <AvatarFallback className="bg-accent font-semibold text-accent-foreground">
        {initials}
      </AvatarFallback>
    </UiAvatar>
  );
}

export function StatusIndicator({
  tone = "neutral",
  label,
}: {
  tone?: "success" | "warning" | "destructive" | "info" | "neutral";
  label: string;
}) {
  const Icon =
    tone === "success"
      ? CheckCircle2
      : tone === "warning"
        ? Clock3
        : tone === "destructive"
          ? AlertCircle
          : CircleDashed;
  const variant = tone === "neutral" ? "outline" : tone;
  return (
    <Badge variant={variant} className="gap-1.5">
      <Icon className="size-3" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}
