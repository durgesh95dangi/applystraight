import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
export function FeedbackNotice({
  children,
  onDismiss,
  className = "cmp-notice",
  role = "status",
}: {
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
  role?: "status" | "alert";
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(false), [children]);
  if (hidden) return null;
  return (
    <Alert
      variant="info"
      role={role}
      className={"relative block pr-14 " + className}
    >
      {children}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-1 right-1"
        aria-label="Dismiss notification"
        onClick={() => {
          setHidden(true);
          onDismiss?.();
        }}
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </Alert>
  );
}
