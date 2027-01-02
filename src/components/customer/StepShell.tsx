import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { OnboardingProgress } from "./OnboardingControls";
import { CustomerPageContainer } from "./PageHeader";

/** The sign-up questions: role, work type, place, experience. */
const TOTAL_QUESTIONS = 4;

/**
 * The main button of a sign-up screen. On a phone it stays at the bottom of
 * the screen (Durga, 26 Dec 2026), above the keyboard when that is open; on
 * wider screens it sits where it is written. Look: `phone-action` in
 * public-pages.css. A parent must not keep a transform, or the bar sticks to
 * that parent instead of the screen.
 */
export function PhoneAction({ className, ...props }: ComponentProps<"div">) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    // The keyboard covers the bottom of the page without making it smaller.
    const update = () => {
      const covered =
        view.scale > 1 ? 0 : window.innerHeight - view.height - view.offsetTop;
      bar.current?.style.setProperty(
        "--keyboard",
        `${Math.max(0, Math.round(covered))}px`,
      );
    };
    update();
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, []);
  return (
    <div ref={bar} data-slot="phone-action" className={className} {...props} />
  );
}

/** A new question slides in inside the card; the card itself stays put. */
const SLIDE_IN =
  "animate-in duration-500 ease-out fill-mode-both fade-in slide-in-from-right-6";

/** The one card of the sign-up journey: the questions and the matches. */
export function StepShell({
  answered,
  title,
  titleId,
  hint,
  action,
  children,
  back,
  footer,
  error,
}: {
  /** Questions answered so far, 0 to 4, for the circle. None without it. */
  answered?: number;
  title: ReactNode;
  titleId?: string;
  hint?: string;
  /** A small button at the top right, where the questions show progress. */
  action?: ReactNode;
  children?: ReactNode;
  /** The Back link or button, at the top of the card. */
  back?: ReactNode;
  /** The main button; left out when picking an answer moves on by itself. */
  footer?: ReactNode;
  error?: string;
}) {
  // Each question starts at its top, also after a long one on a phone.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const corner =
    action ??
    (answered !== undefined && (
      <OnboardingProgress answered={answered} total={TOTAL_QUESTIONS} />
    ));
  const alert = error && (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );
  return (
    // Clipped, or a phone page is wider than its screen during the slide.
    <CustomerPageContainer className="max-w-lg overflow-x-clip">
      <Card padding="none">
        <CardHeader divided data-step-header className="gap-3 px-5 pb-5">
          {back && (
            <div className="flex items-center justify-between gap-3">
              {back}
              {corner}
            </div>
          )}
          <div className={cn("flex items-start gap-3", SLIDE_IN)}>
            <div className="min-w-0 flex-1">
              <h1 id={titleId}>{title}</h1>
              {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
            </div>
            {!back && corner}
          </div>
        </CardHeader>
        {(children || (alert && !footer)) && (
          <CardContent className={cn("space-y-6 px-5 py-6", SLIDE_IN)}>
            {children}
            {!footer && alert}
          </CardContent>
        )}
        {footer && (
          <PhoneAction>
            <CardFooter className="flex flex-col items-stretch gap-3 border-t border-line px-5 py-4">
              {alert}
              {footer}
            </CardFooter>
          </PhoneAction>
        )}
      </Card>
    </CustomerPageContainer>
  );
}
