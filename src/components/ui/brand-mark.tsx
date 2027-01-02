import type { ComponentProps } from "react";

/**
 * The ApplyStraight logo mark, "The Skip". A logo, not an icon of the icon set.
 * Takes the text color: dark green on light backgrounds, lime on dark ones.
 */
export function BrandMark(props: Omit<ComponentProps<"svg">, "children">) {
  return (
    <svg viewBox="6 6 88 88" fill="currentColor" aria-hidden="true" {...props}>
      <circle cx="18" cy="74" r="10" />
      <rect x="72" y="64" width="20" height="20" rx="3" />
      <path
        d="M18 58V52A32 32 0 0 1 82 52V48"
        fill="none"
        stroke="currentColor"
        strokeWidth="9"
      />
      <path d="M73 48L91 48L82 58Z" />
    </svg>
  );
}
