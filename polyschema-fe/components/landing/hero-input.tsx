"use client";

import * as React from "react";
import { DitherButton } from "@/components/dither-button";
import { setPendingMessage } from "@/lib/pending-message";
import { useOpenCanvas } from "./use-open-canvas";

export function HeroInput() {
  const { openCanvas, preload } = useOpenCanvas();
  const [text, setText] = React.useState("");

  return (
    <form
      data-particle-box
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) setPendingMessage(text.trim());
        // Next.js keeps this page around, so a sent schema would still be here on return.
        void openCanvas(() => setText(""));
      }}
      className="flex w-full max-w-2xl items-end gap-2 rounded-xl border border-foreground/12 bg-card/75 p-2 text-left text-base shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_40px_-16px_rgb(0_0_0/0.18)] transition-colors focus-within:border-foreground/30"
    >
      <textarea
        value={text}
        onFocus={preload}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        rows={1}
        aria-label="Your schema"
        placeholder="Describe your app or paste a schema..."
        className="block field-sizing-content max-h-48 min-h-[4.5rem] min-w-0 flex-1 scrollbar-none resize-none bg-transparent px-2 py-1.5 leading-normal outline-none placeholder:text-foreground/45"
      />
      <DitherButton type="submit">Go</DitherButton>
    </form>
  );
}
