import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useState, type ReactNode } from "react";

import { SlidersHorizontal, X } from "lucide-react";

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
        <Button
          variant="ghost"
          key={item.key}
          type="button"
          className="adm-filter-chip"
          aria-label={"Remove " + item.label + " filter"}
          onClick={() => onRemove(item.key)}
        >
          <span>
            {item.label}: <strong>{item.value}</strong>
          </span>
          <X size={13} aria-hidden="true" />
        </Button>
      ))}
      <Button type="button" variant="ghost" onClick={onClear}>
        Clear all filters
      </Button>
    </div>
  );
}

export function FilterDrawer({
  title,
  description,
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
    <Sheet
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          setCleared(false);
          setRevision((n) => n + 1);
        }
      }}
    >
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="adm-filter-trigger"
          aria-label={"Filters, " + count + " applied"}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          Filters
          {count > 0 && (
            <span className="adm-filter-count" aria-hidden="true">
              {count}
            </span>
          )}
          <span className="adm-sr-only">, {count} applied</span>
        </Button>
      </SheetTrigger>

      <SheetContent
        showCloseButton={false}
        overlayClassName="adm-theme adm-panel-overlay"
        className="adm-theme adm-filter-drawer"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onApply(new FormData(event.currentTarget));
            setOpen(false);
          }}
        >
          <header className="adm-panel-header">
            <div>
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription>
                {description ??
                  "Choose your filters, then apply them to the list."}
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <Button
                variant="ghost"
                type="button"
                className="adm-icon-button"
                aria-label="Close filters"
              >
                <X size={20} aria-hidden="true" />
              </Button>
            </SheetClose>
          </header>
          <div className="adm-panel-body">
            <div key={revision} className="adm-filter-fields">
              {children(cleared ? new URLSearchParams() : params)}
            </div>
          </div>
          <footer className="adm-panel-footer">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCleared(true);
                setRevision((n) => n + 1);
              }}
            >
              Clear all
            </Button>
            <Button type="submit">Apply filters</Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
