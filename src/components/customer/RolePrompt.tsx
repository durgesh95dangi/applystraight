import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCustomerSession } from "@/lib/customer/session";
import { readOnboardingDraft } from "@/lib/customer/onboarding-draft";
import { capture } from "@/lib/analytics";

const DISMISSED = "applystraight.role-prompt-dismissed";

/**
 * The home page's "Find jobs" buttons open /explore?pick=role. A visitor
 * who has not picked a role yet is asked for one first, so the job list can
 * be made theirs; "Just browse" closes it for this visit.
 */
export function RolePrompt() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { status } = useCustomerSession();
  const asked = params.get("pick") === "role";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!asked || status === "loading") return;
    const hasRole =
      status === "authenticated" ||
      (readOnboardingDraft()?.roles?.length ?? 0) > 0;
    if (hasRole || sessionStorage.getItem(DISMISSED)) {
      dropParam();
      return;
    }
    // A moment later, so the jobs are visible behind the prompt.
    const timer = window.setTimeout(() => {
      setOpen(true);
      capture("role_prompt_shown");
    }, 600);
    return () => window.clearTimeout(timer);
  }, [asked, status]);

  function dropParam() {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("pick");
    setParams(nextParams, { replace: true });
  }

  function close() {
    sessionStorage.setItem(DISMISSED, "1");
    capture("role_prompt_dismissed");
    setOpen(false);
    dropParam();
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !value && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>What job are you looking for?</DialogTitle>
          <DialogDescription>
            Pick your role and we'll show the newest jobs for it first, made
            for you. It takes 20 seconds.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" className="min-h-11" onClick={close}>
            Just browse
          </Button>
          <Button
            className="min-h-11"
            onClick={() => {
              capture("role_prompt_accepted");
              setOpen(false);
              navigate("/onboarding/role");
            }}
          >
            Choose my role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
