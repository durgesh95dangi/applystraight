import { Check, Plus } from "lucide-react";
import type { ReactNode } from "react";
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
        className="grid grid-cols-6 gap-1.5"
      >
        {Array.from({ length: totalSteps }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-2 rounded-full transition-colors",
              index < safeStep ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </div>
    </div>
  );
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
}) {
  const trimmed = query.trim();
  const hasExactMatch =
    trimmed.length > 0 &&
    options.some((opt) => opt.label.toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="combobox-search">{label}</Label>
        <SearchInput
          id="combobox-search"
          label={label}
          value={query}
          onChange={onQueryChange}
          placeholder={placeholder}
          disabled={disabled}
        />
      </div>

      {trimmed && onAddCustom && allowCustomLabel && !hasExactMatch && (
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
    </div>
  );
}

export function MultiSelect({
  selectedItems,
  onRemove,
  emptyMessage,
  maxItems,
}: {
  selectedItems: { key: string; label: string }[];
  onRemove: (key: string) => void;
  emptyMessage: string;
  maxItems?: number;
}) {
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
              onRemove={() => onRemove(item.key)}
            />
          ))}
        </div>
      )}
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
