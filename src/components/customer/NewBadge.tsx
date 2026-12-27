import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { newJobMsLeft } from "../../shared/new-job";

/** "New" for 24 hours after we first found the job; then it goes by itself. */
export function NewBadge({ foundAt }: { foundAt: string | null | undefined }) {
  const [, redraw] = useState(0);
  const left = newJobMsLeft(foundAt);
  useEffect(() => {
    if (!left) return;
    const timer = window.setTimeout(() => redraw((n) => n + 1), left);
    return () => window.clearTimeout(timer);
  }, [left]);
  return left ? <Badge variant="new">New</Badge> : null;
}
