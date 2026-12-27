"use client";

import Link from "next/link";
import { useOpenCanvas } from "./use-open-canvas";

export function CanvasLink({ className }: { className?: string }) {
  const { openCanvas, preload } = useOpenCanvas();
  return (
    <Link
      href="/canvas"
      className={className}
      onPointerEnter={preload}
      // Runs only for a normal click, so opening a new tab still works.
      onNavigate={(event) => {
        event.preventDefault();
        void openCanvas();
      }}
    >
      Open canvas
    </Link>
  );
}
