import * as React from "react";
import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChoiceCardProps = {
  type?: "checkbox" | "radio";
  checked: boolean;
  onCheckedChange: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
};

/**
 * Canonical card-style Checkbox or Radio selection control governed by Design System tokens.
 * Reuses the exact checked/unchecked indicator CSS markers as Checkbox and RadioGroupItem.
 */
export function ChoiceCard({
  type = "checkbox",
  checked,
  onCheckedChange,
  title,
  description,
  disabled = false,
  className,
}: ChoiceCardProps) {
  const isRadio = type === "radio";
  return (
    <button
      type="button"
      role={type}
      aria-checked={checked}
      disabled={disabled}
      onClick={onCheckedChange}
      className={cn(
        "flex h-auto min-h-14 w-full cursor-pointer items-start justify-between gap-3 rounded-xl border p-4 text-left font-normal whitespace-normal transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        checked
          ? "border-primary bg-accent text-accent-foreground"
          : "border-border bg-card text-foreground hover:border-ring/50",
        className,
      )}
    >
      <span className="min-w-0 space-y-1">
        <span className="block text-sm font-semibold">{title}</span>
        {description && (
          <span className="block text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      <span
        data-ds-control={isRadio ? "radio" : "checkbox"}
        data-state={checked ? "checked" : "unchecked"}
        aria-hidden="true"
        className={cn(
          "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center border transition-colors",
          isRadio ? "rounded-full text-primary" : "rounded-sm",
        )}
      >
        {checked &&
          (isRadio ? (
            <Circle className="size-2.5 fill-current" />
          ) : (
            <Check className="size-3.5" />
          ))}
      </span>
    </button>
  );
}

/**
 * Consistent two-column grid container for groups of ChoiceCards.
 */
export function ChoiceCardGroup({
  legend,
  children,
  className,
}: {
  legend?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <fieldset className={cn("space-y-3 border-0 p-0", className)}>
      {legend && <legend className="sr-only">{legend}</legend>}
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/**
 * Soft muted surface row for standalone checkbox toggles (e.g. "Open to any role").
 */
export function ChoicePanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
