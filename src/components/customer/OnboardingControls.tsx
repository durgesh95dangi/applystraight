import { Check, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { FilterChip, SearchInput } from "./Controls";

export function OnboardingProgress({
  currentStep,
  totalSteps,
  stepTitle,
}: {
  currentStep: number;
  totalSteps: number;
  stepTitle: string;
}) {
  const safeStep = Math.max(1, Math.min(totalSteps, currentStep));
  return (
    <div className="space-y-2.5" aria-label="Onboarding progress">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>
          Step {safeStep} of {totalSteps}
        </span>
        <span className="truncate text-foreground">{stepTitle}</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-valuenow={safeStep}
        aria-label={`Onboarding step ${safeStep} of ${totalSteps}`}
        className="flex gap-1.5"
      >
        {Array.from({ length: totalSteps }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-2 flex-1 rounded-full transition-colors",
              index < safeStep ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Search-first pickers: options stay hidden until the person focuses or types
 * in the search box, and close on Escape, a click outside, or tabbing away.
 */
export function useSearchPanel<T extends HTMLElement = HTMLDivElement>(
  initialOpen = false,
) {
  const ref = useRef<T>(null);
  const [open, setOpen] = useState(initialOpen);
  // True while a mouse button or finger is down, so a blur caused by that
  // press waits for the click instead of closing the picker mid-tap.
  const pressing = useRef(false);
  useEffect(() => {
    if (!open) return;
    // Close on the click, not on pointerdown: closing shrinks the picker,
    // and if that happens between press and release the button that was
    // pressed (e.g. Continue below it) moves and the tap is lost.
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node))
        setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = () => {
      pressing.current = true;
    };
    const onPointerEnd = () => {
      // After this event's click has run.
      window.setTimeout(() => {
        pressing.current = false;
      });
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerEnd, true);
    document.addEventListener("pointercancel", onPointerEnd, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerEnd, true);
      document.removeEventListener("pointercancel", onPointerEnd, true);
    };
  }, [open]);
  // Keyboard focus moving out of the picker closes it. A click elsewhere
  // has no relatedTarget and is handled by the click listener above.
  const onBlur = useCallback((event: FocusEvent<T>) => {
    const next = event.relatedTarget as Node | null;
    if (pressing.current) return;
    if (next && ref.current && !ref.current.contains(next)) setOpen(false);
  }, []);
  return { ref, open, setOpen, onBlur };
}

export type ComboboxOption = {
  key: string;
  label: string;
  meta?: string;
};

export function SearchableCombobox({
  label,
  query,
  onQueryChange,
  placeholder,
  options,
  selectedKeys,
  onSelect,
  loading = false,
  emptyText = "No matching options found.",
  allowCustomLabel,
  onAddCustom,
  disabled = false,
  aside,
}: {
  label: string;
  query: string;
  onQueryChange: (q: string) => void;
  placeholder: string;
  options: ComboboxOption[];
  selectedKeys: Set<string>;
  onSelect: (option: ComboboxOption) => void;
  loading?: boolean;
  emptyText?: string;
  allowCustomLabel?: string;
  onAddCustom?: (value: string) => void;
  disabled?: boolean;
  /** A control shown next to the search box on wide screens and below the
   * search (and its results) on phones, e.g. an "any role" checkbox. It sits
   * outside the search panel, so using it does not open the results. */
  aside?: ReactNode;
}) {
  const inputId = useId();
  const panel = useSearchPanel();
  const trimmed = query.trim();
  const hasExactMatch =
    trimmed.length > 0 &&
    options.some((opt) => opt.label.toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          ref={panel.ref}
          className="min-w-0 flex-1 space-y-3"
          onFocus={() => panel.setOpen(true)}
          onBlur={panel.onBlur}
        >
          <SearchInput
            id={inputId}
            label={label}
            value={query}
            onChange={(value) => {
              onQueryChange(value);
              panel.setOpen(true);
            }}
            placeholder={placeholder}
            disabled={disabled}
          />

          {panel.open &&
            trimmed &&
            onAddCustom &&
            allowCustomLabel &&
            !loading &&
            options.length === 0 &&
            !hasExactMatch && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  onAddCustom(trimmed);
                  onQueryChange("");
                }}
                className="min-h-11 w-full justify-start gap-2"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>
                  {allowCustomLabel} “{trimmed}”
                </span>
              </Button>
            )}

          {panel.open && (
            <div
              className="max-h-72 overflow-y-auto rounded-lg border border-border bg-card"
              role="listbox"
              aria-label={label}
              aria-multiselectable="true"
            >
              {loading ? (
                <p className="p-4 text-sm text-muted-foreground">Searching…</p>
              ) : options.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">{emptyText}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {options.map((opt) => {
                    const isSelected = selectedKeys.has(opt.key);
                    return (
                      <li key={opt.key}>
                        <Button
                          variant="ghost"
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={disabled}
                          onClick={() => onSelect(opt)}
                          className={cn(
                            "flex h-auto min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm font-normal whitespace-normal transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                            isSelected && "bg-accent text-accent-foreground",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {opt.label}
                            </span>
                            {opt.meta && (
                              <span className="block truncate text-xs text-muted-foreground">
                                {opt.meta}
                              </span>
                            )}
                          </span>
                          <span
                            data-ds-control="checkbox"
                            data-state={isSelected ? "checked" : "unchecked"}
                            aria-hidden="true"
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm border transition-colors"
                          >
                            {isSelected && <Check className="size-3.5" />}
                          </span>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
    </div>
  );
}

export function MultiSelect({
  selectedItems,
  onRemove,
  emptyMessage,
  maxItems,
  minItems = 0,
  minItemsHint,
}: {
  selectedItems: { key: string; label: string }[];
  onRemove: (key: string) => void;
  emptyMessage: string;
  maxItems?: number;
  /** At or below this count the chips can't be removed (switch, not delete). */
  minItems?: number;
  /** Shown under the chips while removing is locked. */
  minItemsHint?: string;
}) {
  const locked = selectedItems.length > 0 && selectedItems.length <= minItems;
  return (
    <div className="space-y-2">
      {maxItems !== undefined && (
        <p className="text-caption">
          Selected {selectedItems.length} of {maxItems}
        </p>
      )}
      {selectedItems.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {selectedItems.map((item) => (
            <FilterChip
              key={item.key}
              label={item.label}
              disabled={locked}
              onRemove={() => {
                if (!locked) onRemove(item.key);
              }}
            />
          ))}
        </div>
      )}
      {locked && minItemsHint && <p className="text-caption">{minItemsHint}</p>}
    </div>
  );
}

export type PreferenceOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

export function PreferenceSelector<T extends string>({
  options,
  selected,
  onToggle,
  multiple = true,
  legend,
  children,
}: {
  options: PreferenceOption<T>[];
  selected: T[];
  onToggle: (value: T) => void;
  multiple?: boolean;
  legend: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <ChoiceCardGroup legend={legend}>
        {options.map((opt) => (
          <ChoiceCard
            key={opt.value}
            type={multiple ? "checkbox" : "radio"}
            checked={selected.includes(opt.value)}
            onCheckedChange={() => onToggle(opt.value)}
            title={opt.label}
            description={opt.description}
          />
        ))}
      </ChoiceCardGroup>
      {children}
    </div>
  );
}
