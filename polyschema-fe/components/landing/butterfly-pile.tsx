"use client";

import * as React from "react";

/** Fills the bottom of its parent with butterflies. The parent must be positioned. */
export function ButterflyPile() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    if (!canvas || !root) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    import("./scene/pile-scene")
      .then(({ startPileScene }) => {
        if (cancelled) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        stop = startPileScene(root, canvas, still);
      })
      // The footer works without the butterflies.
      .catch(console.error);
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      // Lets the page transition break the pile into specks too.
      data-snapshot
      className="pointer-events-none absolute inset-0 size-full mask-t-from-85%"
    />
  );
}
