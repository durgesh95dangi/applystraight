import { InfoIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function InfoTip({
  title,
  children,
}: {
  title: string;
  children: string;
}) {
  return (
    <TooltipProvider delay={150}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="adm-info-trigger"
              aria-label={"About " + title}
            >
              <InfoIcon className="adm-info-icon" />
            </Button>
          }
        />
        <TooltipContent
          className="adm-theme adm-info-tooltip"
          side="top"
          sideOffset={8}
          collisionPadding={16}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
