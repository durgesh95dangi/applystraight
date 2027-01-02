import { LIVE_SEARCH_DELAY_MS, useLiveSearch } from "@/lib/live-search";
import { AppliedFilter } from "@/components/ui/filter-panel";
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
  onRemove,
  disabled = false,
}: {
  label: string;
  onRemove: () => void;
  disabled?: boolean;
}) {
  return (
    <AppliedFilter
      removeLabel={`Remove ${label}`}
      onRemove={onRemove}
      disabled={disabled}
    >
      {label}
    </AppliedFilter>
  );
}
