import * as React from "react";
import { getUsage } from "@/lib/api";

/** How many AI messages this visitor has today. It checks again after each reply. */
export function useAiMessagesLeft(busy: boolean) {
  const [left, setLeft] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (busy) return;
    let current = true;
    void getUsage().then((usage) => {
      if (current) setLeft(usage?.left ?? null);
    });
    return () => {
      current = false;
    };
  }, [busy]);
  return left;
}
