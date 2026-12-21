import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The one Google button used for both sign-in and sign-up: white, outlined,
 * rounded, with the multicolor Google "G" (public/google-g.svg) centered
 * beside the label "Continue with Google".
 */
export function GoogleButton({
  loading = false,
  disabled,
  onClick,
  className,
  label = "Continue with Google",
}: {
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  /** Sign-up says "Sign up with Google" (21 Dec 2026). */
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn(
        "h-13 w-full gap-2.5 rounded-xl border-foreground/20 bg-card text-base font-semibold text-foreground shadow-none hover:bg-muted hover:text-foreground",
        className,
      )}
      loading={loading}
      disabled={disabled}
      onClick={onClick}
    >
      {!loading && (
        <img src="/google-g.svg" alt="" aria-hidden="true" className="size-5" />
      )}
      {label}
    </Button>
  );
}
