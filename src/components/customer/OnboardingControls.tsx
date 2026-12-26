import { Check, Plus } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { FilterChip, SearchInput } from "./Controls";

/** How far along the questions are: a small circle with the percentage. */
export function OnboardingProgress({
  currentStep,
  totalSteps,
}: {
  currentStep: number;
  totalSteps: number;
}) {
  const percent = Math.round((currentStep / totalSteps) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`Step ${currentStep} of ${totalSteps}`}
      aria-label="Sign-up progress"
      className="relative flex size-12 shrink-0 items-center justify-center"
    >
      <svg
        viewBox="0 0 48 48"
        className="absolute inset-0 size-full -rotate-90"
        fill="none"
        strokeWidth="4"
        aria-hidden="true"
      >
        <circle cx="24" cy="24" r="21" className="stroke-popover" />
        <circle
          cx="24"
          cy="24"
          r="21"
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          className="stroke-primary"
        />
      </svg>
      <span className="font-semibold tabular-nums" aria-hidden="true">
        {percent}%
      </span>
    </div>
  );
}

export type ComboboxOption = {
  key: string;
  label: string;
  meta?: string;
};

/**
 * A search box with its list always below it: a click outside must not hide
 * what can be picked (Durga, 23 Dec 2026).
 */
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
   * search (and its results) on phones, e.g. an "any role" checkbox. */
  aside?: ReactNode;
}) {
  const inputId = useId();
  const trimmed = query.trim();
  const hasExactMatch =
    trimmed.length > 0 &&
    options.some((opt) => opt.label.toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-3">
          <SearchInput
            id={inputId}
            label={label}
            value={query}
            onChange={onQueryChange}
            placeholder={placeholder}
            disabled={disabled}
          />

          {trimmed &&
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

          <div
            className="max-h-72 overflow-y-auto rounded-md border border-input bg-popover"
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
                          "flex h-auto min-h-11 w-full items-center justify-between gap-3 rounded-none px-3.5 py-2.5 text-left text-sm font-normal whitespace-normal",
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
        <p className="rounded-md border border-dashed border-input bg-muted px-3.5 py-3 text-sm text-muted-foreground">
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
