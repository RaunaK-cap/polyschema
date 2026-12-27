"use client";

import { useRouter } from "next/navigation";

const loadTransition = () => import("./scene/page-transition");

/** Opens the canvas page, with this page's particles forming the next one. */
export function useOpenCanvas() {
  const router = useRouter();

  async function openCanvas(onLeave?: () => void) {
    const leave = () => {
      onLeave?.();
      router.push("/canvas");
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return leave();
    try {
      const { playTransition } = await loadTransition();
      playTransition(leave);
    } catch {
      // Without WebGL, open the page the plain way.
      leave();
    }
  }

  return { openCanvas, preload: () => void loadTransition().catch(() => {}) };
}
