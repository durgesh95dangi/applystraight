// Design-system justification: bracket variants select Radix/Base UI states, child slots,
// intrinsic grid tracks or provider-reported geometry; they are structural, not palette/spacing overrides.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";
import { LoaderCircle } from "lucide-react";

// States, the same for every variant: rest, hover (mouse only), pressed,
// keyboard focus (theme.css), open or chosen (aria), loading, off.
const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent text-sm font-semibold whitespace-nowrap transition-colors select-none aria-disabled:pointer-events-none aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-line bg-action text-action-foreground hover:bg-action-hover active:bg-action-press aria-disabled:not-aria-busy:border-border aria-disabled:not-aria-busy:bg-muted aria-disabled:not-aria-busy:text-muted-foreground",
        destructive:
          "border-destructive bg-destructive text-destructive-foreground hover:border-destructive-hover hover:bg-destructive-hover active:bg-destructive-press aria-disabled:not-aria-busy:opacity-50",
        outline:
          "border-line bg-popover text-foreground hover:bg-line hover:text-background hover:**:text-inherit active:border-primary-hover active:bg-primary-hover active:text-primary-foreground active:**:text-inherit aria-disabled:not-aria-busy:border-border aria-disabled:not-aria-busy:text-muted-foreground data-[state=open]:bg-line data-[state=open]:text-background data-[state=open]:**:text-inherit",
        secondary:
          "border-border bg-secondary text-secondary-foreground hover:border-line hover:bg-accent active:bg-press aria-disabled:not-aria-busy:opacity-50 data-[state=open]:border-line data-[state=open]:bg-accent",
        ghost:
          "text-foreground hover:bg-accent hover:text-accent-foreground active:bg-press aria-disabled:not-aria-busy:opacity-50 data-[state=open]:bg-accent",
        link: "text-primary underline underline-offset-4 hover:text-primary-hover hover:decoration-2 active:text-foreground aria-disabled:not-aria-busy:opacity-50",
        // An answer or filter choice. Chosen (aria-pressed or aria-checked) is
        // light green with an ink line.
        choice:
          "rounded-md border-input bg-popover font-medium text-foreground hover:border-line hover:bg-muted active:bg-press aria-checked:border-line aria-checked:bg-accent aria-checked:active:bg-press aria-disabled:not-aria-busy:opacity-50 aria-pressed:border-line aria-pressed:bg-accent aria-pressed:active:bg-press",
      },
      // On touch screens every size grows to a 44px target.
      size: {
        default: "h-11 px-4 py-2 has-[>svg]:px-3.5",
        xs: "h-7 gap-1 px-2 text-xs has-[>svg]:px-1.5 pointer-coarse:min-h-11 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3 has-[>svg]:px-2.5 pointer-coarse:min-h-11",
        lg: "h-12 px-6 text-base has-[>svg]:px-5",
        icon: "size-11",
        "icon-xs":
          "size-6 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  children,
  disabled,
  onClick,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";
  const blocked = disabled || loading;
  const content =
    asChild &&
    loading &&
    React.isValidElement<{ children?: React.ReactNode }>(children)
      ? React.cloneElement(children, {
          children: (
            <>
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
              {children.props.children}
            </>
          ),
        })
      : children;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      disabled={disabled || loading}
      aria-disabled={blocked || undefined}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
      onClick={(event) => {
        if (blocked) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {asChild ? (
        content
      ) : (
        <>
          {loading && (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          )}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
