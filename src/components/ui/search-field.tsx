// Design-system justification: bracket variants hide WebKit native search decoration and cancel icons
// so all browsers share the Design System clear button and input height/padding consistently.
// Search boxes use a light grey fill (--background) and the standard grey border
// (--border, same as the Filters and account boxes); `!` beats the global
// field-surface rule in theme.css, which sets every input background with !important.
import * as React from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type SearchFieldProps = {
  value: string;
  onValueChange?: (next: string) => void;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  placeholder?: string;
  label?: string;
  "aria-label"?: string;
  "aria-controls"?: string;
  "aria-expanded"?: boolean;
  "aria-autocomplete"?: "none" | "inline" | "list" | "both";
  id?: string;
  name?: string;
  size?: "default" | "sm";
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
};

/**
 * Standardized SearchField combining Design System Input, Search icon,
 * and accessible clear control so all search boxes share exact surface,
 * border, radius, height, and focus styling across Customer and Admin views.
 */
export function SearchField({
  value,
  onValueChange,
  onChange,
  placeholder = "Search…",
  label,
  "aria-label": ariaLabel,
  "aria-controls": ariaControls,
  "aria-expanded": ariaExpanded,
  "aria-autocomplete": ariaAutocomplete,
  id,
  name,
  size = "default",
  disabled = false,
  className,
  inputClassName,
}: SearchFieldProps) {
  const resolvedLabel = ariaLabel ?? label ?? "Search";

  return (
    <div
      data-slot="search-field"
      className={cn("relative flex items-center", className)}
    >
      <Search
        className={cn(
          "pointer-events-none absolute left-3 text-muted-foreground",
          size === "sm" ? "size-3.5" : "size-4",
        )}
        aria-hidden="true"
      />
      <Input
        id={id}
        name={name}
        type="search"
        size={size}
        aria-label={resolvedLabel}
        aria-controls={ariaControls}
        aria-expanded={ariaExpanded}
        aria-autocomplete={ariaAutocomplete}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange?.(event);
          onValueChange?.(event.target.value);
        }}
        placeholder={placeholder}
        className={cn(
          "border-border! bg-background! pr-9 pl-9 shadow-none focus-visible:border-ring! [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
          inputClassName,
        )}
      />
      {value && !disabled && (
        <Button
          variant="ghost"
          size={size === "sm" ? "icon-xs" : "icon-sm"}
          type="button"
          aria-label={`Clear ${resolvedLabel.toLowerCase()}`}
          onClick={() => onValueChange?.("")}
          className="absolute right-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
