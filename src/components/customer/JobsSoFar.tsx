import { useEffect, useMemo, useState } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { fetchMatchCounts } from "@/lib/customer/weekly-jobs";
import type { JobAnswers } from "@/shared/job-preferences";
import { useCountUp } from "./QuizMotion";

/**
 * The small win under each sign-up question: what is answered, ticked off,
 * and how many open jobs fit so far. The number is the real total of the jobs
 * list for these answers; without one, nothing is shown.
 */
export function JobsSoFar({
  answers,
  done,
}: {
  answers: JobAnswers;
  /** Short words for the answers given: "Frontend Developer", "Remote". */
  done: string[];
}) {
  const key = JSON.stringify(answers);
  const stable = useMemo(() => JSON.parse(key) as JobAnswers, [key]);
  const [total, setTotal] = useState<number | null>(null);
  const ready = answers.roles.length > 0;
  useEffect(() => {
    if (!ready) return setTotal(null);
    const controller = new AbortController();
    // Several quick taps ask once.
    const timer = window.setTimeout(() => {
      fetchMatchCounts(stable, 1, controller.signal)
        .then((counts) => setTotal(counts.total))
        .catch(() => !controller.signal.aborted && setTotal(null));
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [stable, ready]);
  const shown = useCountUp(total, total !== null, 500);
  if (!ready) return null;
  return (
    <div className="space-y-2 rounded-md bg-muted px-4 py-3 text-sm">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1"
        aria-label="Your answers so far"
      >
        {done.map((answer) => (
          <li key={answer} className="flex min-w-0 items-center gap-1.5">
            <CheckIcon size="sm" className="shrink-0 text-primary" />
            {answer}
          </li>
        ))}
      </ul>
      {total !== null && (
        <p className="font-medium">
          <span aria-hidden="true">
            <span className="tabular-nums">{shown.toLocaleString()}</span> open{" "}
            {total === 1 ? "job fits" : "jobs fit"} so far
          </span>
          <span className="sr-only" role="status">
            {total.toLocaleString()} open{" "}
            {total === 1 ? "job fits" : "jobs fit"} so far
          </span>
        </p>
      )}
    </div>
  );
}
