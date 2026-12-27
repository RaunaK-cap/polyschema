"use client";

import * as React from "react";

/** Loads three.js after the page shows, so it never delays the first paint. */
export function HeroBackground() {
  const hostRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const host = hostRef.current;
    const root = host?.closest<HTMLElement>("[data-hero]");
    if (!host || !root) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const show = () => root.setAttribute("data-built", "");

    async function start(root: HTMLElement, host: HTMLElement) {
      const [{ startHeroScene }] = await Promise.all([
        import("./scene/hero-scene"),
        // The specks copy the headline, so its font has to be ready.
        document.fonts.ready,
      ]);
      if (cancelled) return;
      stop = startHeroScene({
        root,
        host,
        still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        onBuilt: show,
      });
    }
    // Without WebGL the page still works, only without the butterflies.
    start(root, host).catch(show);

    return () => {
      cancelled = true;
      stop?.();
      root.removeAttribute("data-built");
    };
  }, []);

  return <div ref={hostRef} aria-hidden="true" className="absolute inset-0 [&>canvas]:block" />;
}
