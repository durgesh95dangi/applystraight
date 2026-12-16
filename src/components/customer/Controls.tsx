import { LIVE_SEARCH_DELAY_MS, useLiveSearch } from "@/lib/live-search";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  label,
  id,
  disabled = false,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  label: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <SearchField
      id={id}
      label={label}
      value={value}
      onValueChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      className={className}
    />
  );
}

/**
 * Coordinates a controlled search draft with URL search params so debounced
 * commits never overwrite newer typing while external navigation still syncs.
 * Uses the shared live search rules (300 ms pause, 2+ characters).
 */
export function useUrlSyncedQuery(
  urlQuery: string,
  onCommit: (normalizedQuery: string) => void,
  debounceMs = LIVE_SEARCH_DELAY_MS,
) {
  const { draft, setDraft, markCommitted } = useLiveSearch(urlQuery, onCommit, {
    delayMs: debounceMs,
  });
  return { draftQ: draft, setDraftQ: setDraft, markCommitted };
}

export function FilterChip({
  label,
  selected = false,
  onClick,
  onRemove,
  disabled = false,
}: {
  label: string;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  if (onRemove) {
    return (
      <span className="inline-flex h-7 items-center gap-1 rounded-full border border-primary/30 bg-accent py-0 pr-1 pl-2.5 text-xs font-medium text-accent-foreground">
        <span>{label}</span>
        <Button
          variant="ghost"
          size="icon-xs"
          type="button"
          disabled={disabled}
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className="size-5 rounded-full hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <X className="size-3" aria-hidden="true" />
        </Button>
      </span>
    );
  }

  return (
    <Button
      type="button"
      variant={selected ? "default" : "outline"}
      size="sm"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className="min-h-10 rounded-full px-3.5"
    >
      {selected && <Check className="size-3.5" aria-hidden="true" />}
      <span>{label}</span>
    </Button>
  );
}
