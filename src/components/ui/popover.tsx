// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import * as React from "react";
import { Popover as Primitive } from "radix-ui";
import { cn } from "@/lib/utils";
export function Popover(props: React.ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root {...props} />;
}
export function PopoverTrigger({
  asChild,
  ...props
}: React.ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      data-slot={asChild ? undefined : "popover-trigger"}
      asChild={asChild}
      {...props}
    />
  );
}
export function PopoverAnchor(
  props: React.ComponentProps<typeof Primitive.Anchor>,
) {
  return <Primitive.Anchor data-slot="popover-anchor" {...props} />;
}
export function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-popover w-72 rounded-md border border-line bg-popover p-4 text-popover-foreground outline-none data-[state=closed]:animate-out data-[state=open]:animate-in",
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}
