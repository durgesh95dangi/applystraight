import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { CustomerPublicJob } from "../../shared/customer";
import { Button } from "../ui/button";
import { JobSummary } from "./JobCard";

/** Lets the front card follow the finger, without drawing the page again. */
function follow(stack: HTMLElement, px: number) {
  stack.style.setProperty("--drag", `${px}px`);
  stack.toggleAttribute("data-dragging", px !== 0);
}

/** How far a finger or mouse must drag the front card to change it. */
const SWIPE_PX = 40;

/**
 * A few jobs as a stack of cards: one in front, the others tilted behind it.
 * Swipe or click the stack, press a dot, or use the arrow keys on the dots.
 * It never moves by itself. Styles: `.job-stack` in public-pages.css.
 */
export function JobStack({
  jobs,
  labelledBy,
  label,
  home,
}: {
  jobs: CustomerPublicJob[];
  /** Id for the heading, so a section can point at it. */
  labelledBy: string;
  label: string;
  /** The reader's countries, for "Remote, India allowed". */
  home?: string[];
}) {
  const [front, setFront] = useState(0);
  const start = useRef<number | null>(null);
  const dots = useRef<HTMLDivElement>(null);
  const count = jobs.length;
  const move = (step: number) => {
    const next = (front + step + count) % count;
    setFront(next);
    return next;
  };

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = move(step);
    dots.current?.querySelectorAll("button")[next]?.focus();
  }

  function onPointerDown(event: PointerEvent<HTMLUListElement>) {
    if (count < 2 || event.button !== 0) return;
    start.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerUp(event: PointerEvent<HTMLUListElement>) {
    if (start.current === null) return;
    const moved = event.clientX - start.current;
    start.current = null;
    follow(event.currentTarget, 0);
    if (Math.abs(moved) >= SWIPE_PX) move(moved < 0 ? 1 : -1);
    // A plain click or tap shows the next one too.
    else if (Math.abs(moved) < 5) move(1);
  }

  return (
    <>
      <div className="-mt-3 flex min-h-11 items-center justify-between gap-3">
        <h2 id={labelledBy} className="text-sm font-medium text-foreground">
          {label}
        </h2>
        {count > 1 && (
          <div
            ref={dots}
            role="group"
            aria-label="Choose a job to look at"
            className="-mr-2 flex"
            onKeyDown={onKeyDown}
          >
            {jobs.map((job, index) => (
              <Button
                key={job.id}
                type="button"
                variant="ghost"
                size="icon"
                className="job-stack-dot"
                aria-label={`Job ${index + 1} of ${count}: ${job.title}`}
                aria-current={index === front ? "true" : undefined}
                onClick={() => setFront(index)}
              />
            ))}
          </div>
        )}
      </div>
      <ul
        className="job-stack"
        data-count={count}
        onPointerDown={onPointerDown}
        onPointerMove={(event) => {
          if (start.current !== null)
            follow(event.currentTarget, event.clientX - start.current);
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={(event) => {
          start.current = null;
          follow(event.currentTarget, 0);
        }}
      >
        {jobs.map((job, index) => {
          const place = (index - front + count) % count;
          return (
            <li key={job.id} data-place={place} aria-hidden={place > 0}>
              <JobSummary job={job} home={home} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
