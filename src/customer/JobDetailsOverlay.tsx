import { ArrowUpRight, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { JobDetailsContext } from "@/components/customer/JobDetailsContext";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { JobDetailContent } from "./JobDetailPage";

export function JobDetailsOverlay({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  const [selection, setSelection] = useState<{
    slug: string;
    title: string;
    routeKey: string;
  } | null>(null);
  const [visible, setVisible] = useState(false);
  const originalTrigger = useRef<HTMLElement>(null);
  const currentSelection = selection?.routeKey === key ? selection : null;
  const open = visible && !!currentSelection;
  const close = () => setVisible(false);

  return (
    <JobDetailsContext.Provider
      value={(slug, title, trigger) => {
        if (!open) originalTrigger.current = trigger;
        setSelection({ slug, title, routeKey: key });
        setVisible(true);
      }}
    >
      {children}
      {currentSelection && (
        <Sheet open={open} onOpenChange={setVisible}>
          <SheetContent
            showCloseButton={false}
            aria-describedby={undefined}
            className="w-full max-w-none gap-0 border-l-0 sm:w-11/12 sm:max-w-4xl sm:border-l lg:w-3/4 xl:max-w-5xl"
            onCloseAutoFocus={(event) => {
              if (
                selection?.routeKey !== key ||
                !originalTrigger.current?.isConnected
              )
                return;
              event.preventDefault();
              originalTrigger.current.focus({ preventScroll: true });
            }}
          >
            <SheetHeader className="flex-row items-center gap-3 border-b border-border bg-card p-3 sm:px-5">
              <SheetClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="min-h-11 min-w-11 shrink-0"
                  aria-label="Close job details"
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </SheetClose>
              <SheetTitle className="min-w-0 flex-1 truncate text-sm sm:text-base">
                {currentSelection.title}
              </SheetTitle>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="min-h-11 shrink-0"
                aria-label="Open full job page"
              >
                <Link to={`/jobs/${currentSelection.slug}`} onClick={close}>
                  <span className="hidden sm:inline">Full page</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </SheetHeader>
            <div
              key={currentSelection.slug}
              className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
            >
              <JobDetailContent slug={currentSelection.slug} onBack={close} />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </JobDetailsContext.Provider>
  );
}
