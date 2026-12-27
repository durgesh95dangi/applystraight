import type { ComponentProps } from "react";

/** The arrow of the ApplyStraight logo. A logo, not an icon of the icon set. */
export function BrandMark({
  strokeWidth = 2,
  ...props
}: Omit<ComponentProps<"svg">, "children">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M13 5h6v6M19 5 5 19" />
    </svg>
  );
}
