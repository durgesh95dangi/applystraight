import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const inputVariants = cva(
  "w-full min-w-0 rounded-lg border border-input bg-popover px-3 py-1 text-base transition-colors file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed aria-invalid:border-destructive md:text-sm",
  {
    variants: {
      size: {
        default: "h-11",
        sm: "h-9 text-sm",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

function Input({
  className,
  type,
  size = "default",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> &
  VariantProps<typeof inputVariants> & {
    htmlSize?: number;
  }) {
  const { htmlSize, ...rest } = props;
  return (
    <input
      type={type}
      size={htmlSize}
      data-slot="input"
      data-ds-control="input"
      data-size={size}
      className={cn(inputVariants({ size }), className)}
      {...rest}
    />
  );
}

export { Input, inputVariants };
