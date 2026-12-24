// Design-system justification: the bottom sheet reads the phone's safe-area inset.
import * as React from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/**
 * The one Filters control for every list, customer and admin.
 *
 * A button shows how many filters are on. It opens a panel: from the right on
 * a computer, up from the bottom on a phone. Choices inside are a draft. The
 * list changes only on the apply button; closing any other way drops them.
 * Each applied filter then shows above the list as an AppliedFilter.
 */
export function FilterPanel({
  title = "Filters",
  description,
  count,
  open,
  onOpenChange,
  onApply,
  onClear,
  clearDisabled,
  clearLabel = "Clear all",
  applyLabel = "Apply filters",
  className,
  children,
}: {
  title?: string;
  description?: string;
  /** How many filters are applied to the list now. */
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets the panel's named fields; panels that keep their own draft ignore it. */
  onApply: (data: FormData) => void;
  onClear: () => void;
  clearDisabled?: boolean;
  clearLabel?: string;
  applyLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const isMobile = useIsMobile();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={count ? `Filters, ${count} applied` : "Filters"}
        >
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {count > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-sm border border-line bg-action px-1 text-xs text-action-foreground! tabular-nums">
              {count}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        data-filter-panel=""
        side={isMobile ? "bottom" : "right"}
        // Without a description line, this tells Radix there isn't one.
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "gap-0",
          isMobile
            ? "max-h-[85dvh] pb-[env(safe-area-inset-bottom)]"
            : "w-full sm:max-w-md",
          className,
        )}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            // The panel is drawn elsewhere on the page, but React would still
            // pass this submit to a form around the button.
            event.stopPropagation();
            onApply(new FormData(event.currentTarget));
            onOpenChange(false);
          }}
        >
          <SheetHeader className="border-b border-line px-5 py-4 pr-16">
            <SheetTitle className="text-xl leading-tight">{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-5 py-6">
            {children}
          </div>
          <SheetFooter className="flex-row gap-3 border-t border-line px-5 py-4">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={clearDisabled}
              onClick={onClear}
            >
              {clearLabel}
            </Button>
            <Button type="submit" className="flex-1">
              {applyLabel}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/** One applied filter above a list. The whole chip removes just that filter. */
export function AppliedFilter({
  removeLabel,
  onRemove,
  disabled,
  children,
}: {
  removeLabel: string;
  onRemove: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="choice"
      size="sm"
      disabled={disabled}
      aria-label={removeLabel}
      onClick={onRemove}
      className="max-w-full border-line bg-accent"
    >
      <span className="truncate">{children}</span>
      <X aria-hidden="true" />
    </Button>
  );
}
