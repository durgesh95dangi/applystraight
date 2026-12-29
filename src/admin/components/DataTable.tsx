import * as React from "react";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, LoadingSkeleton } from "./Page";
import "./data-table.css";

/*
 * The one table for the whole admin (29 Dec 2026, Durga: "For the first
 * column keep auto width, so whatever is left the first column takes. For the
 * other columns, fix the width. Also give the first column a minimum width
 * ... Define the table as a component and then implement it everywhere").
 *
 * - table-layout: fixed with a <colgroup> built from the column definitions.
 * - Exactly one column is "auto" (the first unless another says so). It takes
 *   all the spare width and never gets narrower than its minWidth (240 px).
 * - Every other column has a fixed width, from its own width or the default
 *   for its kind (status 140, number 110, date 180, ...; actions = 42 px per
 *   button + 26). Values never break mid-word: they stay on one line and end
 *   in "…" with the full value on hover; long text (kind "longText") wraps.
 * - The table is at least as wide as all fixed widths plus the auto column's
 *   minimum, so a narrow screen scrolls sideways instead of squeezing.
 * - Resizing lives here: drag a header edge, or focus it and press Left /
 *   Right (16 px), Enter or double-click restores the default width. Widths
 *   are saved in this browser per page and table; "Reset columns" clears them.
 * - Optional selection checkboxes, empty, loading and error states.
 * Admin code uses this instead of the raw Table parts (scripts/check-admin-ui.mjs).
 */
export type ColumnKind =
  | "text"
  | "longText"
  | "identifier"
  | "status"
  | "number"
  | "date"
  | "provider"
  | "sparkline"
  | "actions";
export type DataColumn<T> = {
  id: string;
  header: React.ReactNode;
  /** Header text for screen readers and the phone layout when header isn't a string. */
  label?: string;
  /** Sorting state of this column (the header holds the sort button). */
  sort?: "ascending" | "descending";
  /** Tooltip on the header. */
  headerTitle?: string;
  cell: (row: T, index: number) => React.ReactNode;
  /** Full value on hover when it is cut with "…" (defaults to string cells). */
  title?: (row: T) => string | undefined;
  kind?: ColumnKind;
  /** Pixels, or "auto" for the one column that takes the spare width. */
  width?: number | "auto";
  /** Smallest width (auto column: default 240). */
  minWidth?: number;
  align?: "left" | "right" | "center";
  /** How text fits: one line with "…" (default), wrapping, or one line uncut. */
  wrap?: "ellipsis" | "wrap" | "nowrap";
  /** Number of buttons, for kind "actions". */
  actions?: number;
  resizable?: boolean;
  /** Cells of this column are row headers (th scope="row"). */
  rowHeader?: boolean;
  className?: string;
};
const kindWidth: Record<ColumnKind, number> = {
  text: 180,
  longText: 280,
  identifier: 220,
  status: 140,
  number: 110,
  date: 180,
  provider: 160,
  sparkline: 120,
  actions: 112,
};
const autoMinimum = 240;
const selectWidth = 44;
const smallest = 56;
const step = 16;
// v2: widths keyed by column id. Values saved by the earlier resize code
// (keyed by column position) are dropped once, so they cannot override the
// column definitions.
const storagePrefix = "directapply.admin.columns.v2:";
const oldPrefix = "directapply.admin.columns:";
function dropOldWidths() {
  try {
    for (const name of Object.keys(localStorage))
      if (name.startsWith(oldPrefix)) localStorage.removeItem(name);
  } catch {
    /* Optional preference storage may be unavailable. */
  }
}

function baseWidth<T>(column: DataColumn<T>): number | "auto" {
  if (column.width !== undefined) return column.width;
  const kind = column.kind ?? "text";
  if (kind === "actions") return (column.actions ?? 2) * 42 + 26;
  return kindWidth[kind];
}
function readWidths(key: string): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
function saveWidths(key: string, widths: Record<string, number>) {
  try {
    if (Object.keys(widths).length)
      localStorage.setItem(key, JSON.stringify(widths));
    else localStorage.removeItem(key);
  } catch {
    /* Optional preference storage may be unavailable. */
  }
}
const textOf = (node: React.ReactNode): string | undefined =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : undefined;

export type DataTableProps<T> = {
  columns: DataColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  /** Names the scroll region and the saved widths ("Company records"). */
  label: string;
  caption?: string;
  /** Extra attributes for a row (state, class). */
  rowProps?: (row: T) => React.ComponentProps<"tr"> & {
    [data: `data-${string}`]: string | undefined;
  };
  selection?: {
    selected: readonly string[];
    onChange: (id: string, checked: boolean) => void;
    /** Accessible name of a row's checkbox. */
    label: (row: T) => string;
    /** A row whose box cannot be ticked now (a limit is reached). */
    disabled?: (row: T) => boolean;
    /** Header content, such as a "select page" checkbox. */
    header?: React.ReactNode;
  };
  loading?: boolean;
  error?: { message: string; onRetry?: () => void } | null;
  /** Shown instead of the table when there are no rows. */
  empty?: React.ReactNode;
  className?: string;
  resizable?: boolean;
  /** A full-width row under a row (details), or null. */
  expanded?: (row: T) => React.ReactNode;
  /** Below the table, inside the same scroll box (pagination). */
  footer?: React.ReactNode;
};

export function DataTable<T>({
  columns: given,
  rows,
  rowKey,
  label,
  caption,
  rowProps,
  selection,
  loading = false,
  error,
  empty,
  className,
  resizable = true,
  footer,
  expanded,
}: DataTableProps<T>) {
  // One auto column: the one that asks for it, else the first. (A side by
  // side comparison may mark two, which then share the spare width.)
  const asked = given.flatMap((column, index) =>
    column.width === "auto" ? [index] : [],
  );
  const autos = new Set(asked.length ? asked : [0]);
  const columns = given.map((column, index) => ({
    ...column,
    width: autos.has(index) ? ("auto" as const) : baseWidth(column),
  }));
  const key =
    storagePrefix +
    (typeof window === "undefined" ? "" : window.location.pathname) +
    ":" +
    label;
  const [widths, setWidths] = React.useState<Record<string, number>>(() =>
    typeof window === "undefined" ? {} : readWidths(key),
  );
  const widthsRef = React.useRef(widths);
  widthsRef.current = widths;
  React.useEffect(() => {
    dropOldWidths();
    const saved = readWidths(key);
    widthsRef.current = saved;
    setWidths(saved);
  }, [key]);
  const update = React.useCallback(
    (next: Record<string, number>, save = true) => {
      widthsRef.current = next;
      setWidths(next);
      if (save) saveWidths(key, next);
    },
    [key],
  );
  const widthOf = (column: (typeof columns)[number]) =>
    column.width === "auto" ? undefined : (widths[column.id] ?? column.width);
  const autoMinOf = (column: (typeof columns)[number]) =>
    column.minWidth ?? autoMinimum;
  const minWidth =
    columns.reduce(
      (sum, column) =>
        sum +
        (column.width === "auto" ? autoMinOf(column) : (widthOf(column) ?? 0)),
      0,
    ) + (selection ? selectWidth : 0);

  // Widths are data, set on the DOM (inline style attributes are not allowed
  // in JSX here): each <col> gets its data-width, the table its minimum.
  const tableRef = React.useRef<HTMLTableElement>(null);
  React.useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    table.style.minWidth = minWidth + "px";
    for (const col of table.querySelectorAll<HTMLTableColElement>(
      "colgroup > col",
    ))
      col.style.width = col.dataset.width ? col.dataset.width + "px" : "";
  });

  function begin(id: string, start: number, event: React.PointerEvent) {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget as HTMLElement;
    const startX = event.clientX;
    handle.setPointerCapture?.(event.pointerId);
    document.body.dataset.columnResizing = "true";
    const minimum =
      columns.find((column) => column.id === id)?.minWidth ?? smallest;
    const move = (moveEvent: PointerEvent) =>
      update(
        {
          ...widthsRef.current,
          [id]: Math.max(
            minimum,
            Math.round(start + moveEvent.clientX - startX),
          ),
        },
        false,
      );
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      delete document.body.dataset.columnResizing;
      update({ ...widthsRef.current });
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
  function restore(id: string) {
    const next = { ...widthsRef.current };
    delete next[id];
    update(next);
  }

  if (loading && !rows.length)
    return <LoadingSkeleton className="adm-skeleton-panel" />;
  if (error)
    return <ErrorState description={error.message} onRetry={error.onRetry} />;
  if (!rows.length && empty !== undefined) return <>{empty}</>;
  if (!rows.length)
    return <EmptyState compact title="Nothing to show yet" description="" />;

  const headLabel = (column: (typeof columns)[number]) =>
    column.label ?? textOf(column.header) ?? column.id;
  return (
    <div
      className={cn("cmp-table-scroll dt-scroll", className)}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <Table
        ref={tableRef}
        containerClassName="contents"
        className="cmp-table dt"
        data-datatable=""
      >
        {caption && (
          <TableCaption className="adm-sr-only">{caption}</TableCaption>
        )}
        <colgroup>
          {selection && <col data-width={selectWidth} />}
          {columns.map((column) => (
            <col
              key={column.id}
              data-column={column.id}
              data-width={column.width === "auto" ? undefined : widthOf(column)}
            />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            {selection && (
              <TableHead className="dt-select">
                {selection.header ?? (
                  <span className="adm-sr-only">Select</span>
                )}
              </TableHead>
            )}
            {columns.map((column, index) => {
              const last = index === columns.length - 1;
              const canResize =
                resizable &&
                column.resizable !== false &&
                !last &&
                column.width !== "auto";
              const name = headLabel(column);
              return (
                <TableHead
                  key={column.id}
                  scope="col"
                  title={column.headerTitle}
                  aria-sort={column.sort}
                  data-align={
                    column.align ??
                    (column.kind === "actions" || column.kind === "number"
                      ? "right"
                      : undefined)
                  }
                  data-resized={widths[column.id] ? "true" : undefined}
                  className={cn("dt-head", column.className)}
                >
                  <span className="dt-head-label">{column.header}</span>
                  {canResize && (
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize the ${name} column. Left and Right arrows change the width; Enter restores it.`}
                      tabIndex={0}
                      data-slot="table-column-resize"
                      title="Drag to resize. Double-click to restore."
                      onPointerDown={(event) =>
                        begin(
                          column.id,
                          (
                            event.currentTarget.parentElement as HTMLElement
                          ).getBoundingClientRect().width,
                          event,
                        )
                      }
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        restore(column.id);
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key === "ArrowLeft" ||
                          event.key === "ArrowRight"
                        ) {
                          event.preventDefault();
                          const current =
                            widthOf(column) ??
                            Math.round(
                              (
                                event.currentTarget.parentElement as HTMLElement
                              ).getBoundingClientRect().width,
                            );
                          update({
                            ...widthsRef.current,
                            [column.id]: Math.max(
                              column.minWidth ?? smallest,
                              current +
                                (event.key === "ArrowLeft" ? -step : step),
                            ),
                          });
                        } else if (event.key === "Enter") {
                          event.preventDefault();
                          restore(column.id);
                        }
                      }}
                    />
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, rowIndex) => {
            const id = rowKey(row, rowIndex);
            const chosen = selection?.selected.includes(id) ?? false;
            const extra = rowProps?.(row) ?? {};
            const more = expanded?.(row);
            return (
              <React.Fragment key={id}>
                <TableRow
                  data-state={chosen ? "selected" : undefined}
                  {...extra}
                >
                  {selection && (
                    <TableCell className="dt-select">
                      <Checkbox
                        aria-label={selection.label(row)}
                        checked={chosen}
                        disabled={selection.disabled?.(row)}
                        onCheckedChange={(checked) =>
                          selection.onChange(id, checked === true)
                        }
                      />
                    </TableCell>
                  )}
                  {columns.map((column, index) => {
                    const content = column.cell(row, rowIndex);
                    const wrap =
                      column.wrap ??
                      (autos.has(index) || column.kind === "longText"
                        ? "wrap"
                        : column.kind === "actions" ||
                            column.kind === "sparkline"
                          ? "nowrap"
                          : "ellipsis");
                    const Cell = column.rowHeader ? TableHead : TableCell;
                    return (
                      <Cell
                        key={column.id}
                        scope={column.rowHeader ? "row" : undefined}
                        data-label={headLabel(column)}
                        data-align={
                          column.align ??
                          (column.kind === "actions" || column.kind === "number"
                            ? "right"
                            : undefined)
                        }
                        data-wrap={wrap}
                        data-kind={column.kind ?? "text"}
                        title={
                          wrap === "ellipsis"
                            ? (column.title?.(row) ?? textOf(content))
                            : column.title?.(row)
                        }
                        className={column.className}
                      >
                        {wrap === "ellipsis" ? (
                          <div className="dt-fit">{content}</div>
                        ) : (
                          content
                        )}
                      </Cell>
                    );
                  })}
                </TableRow>
                {more != null && more !== false && (
                  <TableRow className="dt-expanded">
                    <TableCell colSpan={columns.length + (selection ? 1 : 0)}>
                      {more}
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>
      {resizable && Object.keys(widths).length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          data-slot="table-column-reset"
          className="dt-reset"
          onClick={() => update({})}
        >
          Reset columns
        </Button>
      )}
      {footer}
    </div>
  );
}
