import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AppliedFilter, FilterPanel } from "@/components/ui/filter-panel";

export type FilterChip = { key: string; label: string; value: string };

export function ActiveFilters({
  items,
  onRemove,
  onClear,
}: {
  items: FilterChip[];
  onRemove: (key: string) => void;
  onClear: () => void;
}) {
  if (!items.length) return null;
  return (
    <div className="adm-filter-chips" aria-label="Applied filters">
      {items.map((item) => (
        <AppliedFilter
          key={item.key}
          removeLabel={"Remove " + item.label + " filter"}
          onRemove={() => onRemove(item.key)}
        >
          {item.label}: <strong>{item.value}</strong>
        </AppliedFilter>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={onClear}>
        Clear all filters
      </Button>
    </div>
  );
}

/** The shared FilterPanel for admin lists, whose fields are read by name. */
export function FilterDrawer({
  title,
  description = "Choose your filters, then apply them to the list.",
  params,
  count,
  onApply,
  children,
}: {
  title: string;
  description?: string;
  params: URLSearchParams;
  count: number;
  onApply: (data: FormData) => void;
  children: (values: URLSearchParams) => ReactNode;
}) {
  const [open, setOpen] = useState(false),
    [cleared, setCleared] = useState(false),
    [revision, setRevision] = useState(0);
  return (
    <FilterPanel
      className="adm-theme"
      title={title}
      description={description}
      count={count}
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          setCleared(false);
          setRevision((n) => n + 1);
        }
      }}
      onApply={onApply}
      onClear={() => {
        setCleared(true);
        setRevision((n) => n + 1);
      }}
    >
      <div key={revision} className="adm-filter-fields">
        {children(cleared ? new URLSearchParams() : params)}
      </div>
    </FilterPanel>
  );
}
