import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import "./dither-button.css";

type DitherButtonProps = ComponentProps<"button"> & {
  /** The raised white version. Set its colour with --dh-dbutton-colour. */
  quiet?: boolean;
  arrow?: boolean;
};

export function DitherButton({
  children,
  className,
  quiet = false,
  arrow = true,
  ...props
}: DitherButtonProps) {
  return (
    <button
      className={cn("dh-dbutton", className)}
      type="button"
      data-quiet={quiet ? "" : undefined}
      {...props}
    >
      {children}
      {arrow && (
        <svg
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 8h9.500M8.500 4l4 4-4 4" />
        </svg>
      )}
    </button>
  );
}
