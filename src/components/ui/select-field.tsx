// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "./checkbox";
import { Label } from "./label";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { SearchField } from "./search-field";
import {
  Select,
  SelectContent,
  SelectFieldButton,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";

const emptyValue = "__directapply_empty_option__";
const encode = (value: string) => (value === "" ? emptyValue : value);
function optionText(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : "",
    )
    .join("")
    .trim();
}
type OptionProps = {
  value?: string | number;
  children: React.ReactNode;
  disabled?: boolean;
};

export function SelectOption({ value, children, ...props }: OptionProps) {
  const actualValue = String(value ?? optionText(children));
  return (
    <SelectItem data-value={actualValue} value={encode(actualValue)} {...props}>
      {children}
    </SelectItem>
  );
}
function firstOption(children: React.ReactNode): string | undefined {
  for (const child of React.Children.toArray(children)) {
    if (!React.isValidElement<OptionProps>(child)) continue;
    if (child.type === SelectOption && !child.props.disabled)
      return String(child.props.value ?? optionText(child.props.children));
    const value = firstOption(child.props.children);
    if (value !== undefined) return value;
  }
}
type SelectFieldProps = Omit<
  React.ComponentProps<typeof SelectTrigger>,
  "value" | "defaultValue" | "onChange" | "children" | "type"
> & {
  value?: string | number;
  defaultValue?: string | number;
  onValueChange?: (value: string) => void;
  name?: string;
  required?: boolean;
  children: React.ReactNode;
};

// A form-friendly composition of the official shadcn Select. Empty "All" and
// "Not specified" choices remain empty strings in URLs and submitted FormData.
export function SelectField({
  value: controlledValue,
  defaultValue,
  onValueChange,
  name,
  required,
  disabled,
  children,
  className,
  ...props
}: SelectFieldProps) {
  const initial = String(defaultValue ?? firstOption(children) ?? "");
  const [localValue, setLocalValue] = React.useState(initial);
  const [invalid, setInvalid] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const value =
    controlledValue === undefined ? localValue : String(controlledValue);
  React.useEffect(() => {
    const form = trigger.current?.closest("form");
    const reset = () => {
      setLocalValue(initial);
      setInvalid(false);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initial]);
  return (
    <Select
      value={encode(value)}
      disabled={disabled}
      onValueChange={(next) => {
        const decoded = next === emptyValue ? "" : next;
        setLocalValue(decoded);
        setInvalid(false);
        onValueChange?.(decoded);
      }}
    >
      <SelectTrigger
        ref={trigger}
        className={cn("w-full", className)}
        data-value={value}
        aria-required={required || undefined}
        {...props}
        aria-invalid={invalid || props["aria-invalid"]}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="adm-theme z-popover" position="popper">
        {children}
      </SelectContent>
      {(name || required) && (
        <input
          type={required ? "text" : "hidden"}
          className="pointer-events-none sr-only"
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          value={value}
          disabled={disabled}
          required={required}
          onChange={() => {}}
          onInvalid={(event) => {
            event.preventDefault();
            setInvalid(true);
            trigger.current?.focus();
          }}
        />
      )}
    </Select>
  );
}

export type MultiSelectOption = {
  value: string;
  label: string;
  count?: number;
  disabled?: boolean;
};

/**
 * Multi-choice dropdown built with Design System SelectFieldButton, Popover,
 * and Checkbox so multi-select filter bars share exact trigger styling with SelectField.
 */
export function MultiSelectField({
  allLabel = "All options",
  summaryLabel,
  options,
  selected,
  onToggle,
  onClear,
  size = "default",
  align = "start",
  disabled = false,
  className,
  contentClassName,
  searchable = false,
  searchPlaceholder = "Filter options…",
  closeOnSelect = false,
  label,
  "aria-label": ariaLabel,
}: {
  /** Optional name shown before the value in the button, e.g. "Location Anywhere". */
  label?: string;
  allLabel?: string;
  summaryLabel?: (count: number) => string;
  options: MultiSelectOption[];
  selected: string[];
  onToggle: (value: string) => void;
  onClear?: () => void;
  size?: "sm" | "default";
  align?: "start" | "center" | "end";
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Close the list after a pick (one choice at a time, e.g. a country). */
  closeOnSelect?: boolean;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const afterPick = () => {
    if (!closeOnSelect) return;
    setOpen(false);
    setSearch("");
  };
  const [search, setSearch] = React.useState("");

  const visibleOptions = searchable
    ? options.filter((option) =>
        option.label
          .toLocaleLowerCase()
          .includes(search.trim().toLocaleLowerCase()),
      )
    : options;

  const selectedLabel =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? (options.find((opt) => opt.value === selected[0])?.label ??
          selected[0])
        : (summaryLabel?.(selected.length) ?? `${selected.length} selected`);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <SelectFieldButton
          size={size}
          disabled={disabled}
          aria-label={ariaLabel}
          chevronRotated={open}
          className={cn("min-w-36", className)}
        >
          {label && (
            <span className="shrink-0 text-muted-foreground">{label}</span>
          )}
          <span className="truncate">{selectedLabel}</span>
        </SelectFieldButton>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn(
          "adm-theme z-popover max-h-80 w-auto min-w-[var(--radix-popper-anchor-width)] overflow-hidden p-2",
          contentClassName,
        )}
      >
        <div role="group" aria-label={ariaLabel ?? allLabel}>
          {searchable && (
            <div className="pb-2">
              <SearchField
                size="sm"
                aria-label={
                  ariaLabel ? `${ariaLabel} options` : "Filter options"
                }
                placeholder={searchPlaceholder}
                value={search}
                onValueChange={setSearch}
                className="w-full"
              />
            </div>
          )}
          <div className="max-h-64 space-y-0.5 overflow-x-hidden overflow-y-auto">
            {onClear && (
              <>
                <Label className="flex min-h-9 cursor-pointer flex-row items-center gap-2 rounded-md px-2 py-1.5 text-sm font-normal text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-press pointer-coarse:min-h-11">
                  <Checkbox
                    checked={selected.length === 0}
                    onCheckedChange={() => {
                      onClear();
                      afterPick();
                    }}
                  />
                  <span className="truncate">{allLabel}</span>
                </Label>
                <SelectSeparator />
              </>
            )}
            {visibleOptions.map((opt) => {
              const isChecked = selected.includes(opt.value);
              return (
                <Label
                  key={opt.value}
                  className="flex min-h-9 cursor-pointer flex-row items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm font-normal text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-press pointer-coarse:min-h-11"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Checkbox
                      disabled={opt.disabled}
                      checked={isChecked}
                      onCheckedChange={() => {
                        onToggle(opt.value);
                        afterPick();
                      }}
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.count !== undefined && (
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      ({opt.count.toLocaleString()})
                    </span>
                  )}
                </Label>
              );
            })}
            {visibleOptions.length === 0 && (
              <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                No matching options.
              </p>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
