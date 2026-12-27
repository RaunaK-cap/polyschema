"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRightIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setPendingMessage } from "@/lib/pending-message";

const MAX_FILE_BYTES = 1_000_000;

export function HeroInput() {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState("");
  const formRef = React.useRef<HTMLFormElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  function open(message: string) {
    if (message.trim()) setPendingMessage(message.trim());
    // Next.js keeps this page around, so a sent schema would still be here on return.
    setText("");
    router.push("/canvas");
  }

  async function onAttach(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is over 1 MB. Attach only the schema.");
      return;
    }
    open([text, await file.text()].filter(Boolean).join("\n\n"));
  }

  return (
    <form
      ref={formRef}
      data-particle-box
      onSubmit={(event) => {
        event.preventDefault();
        open(text);
      }}
      className="w-full max-w-2xl rounded-xl border border-foreground/12 bg-white/35 text-left shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_40px_-16px_rgb(0_0_0/0.18)] backdrop-blur-md transition-colors focus-within:border-foreground/30"
    >
      <input
        ref={fileRef}
        type="file"
        accept=".prisma,.sql,.txt"
        className="sr-only"
        tabIndex={-1}
        aria-label="Schema file"
        onChange={onAttach}
      />
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
        rows={1}
        aria-label="Your schema"
        placeholder="Paste your schema here..."
        className="block field-sizing-content max-h-48 min-h-12 w-full scrollbar-none resize-none bg-transparent px-4 pt-3.5 text-[1.0625rem] outline-none placeholder:text-foreground/45"
      />
      <div className="flex items-center gap-3 px-3 pb-3">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Attach a schema file"
          onClick={() => fileRef.current?.click()}
        >
          <PlusIcon />
        </Button>
        {error && (
          <p role="alert" className="text-base text-destructive">
            {error}
          </p>
        )}
        <div className="ml-auto flex items-center gap-4 font-mono text-sm text-foreground/50 max-sm:hidden">
          <span>↵ open</span>
          <span>⇧↵ newline</span>
        </div>
        <Button
          type="submit"
          size="icon-sm"
          aria-label="Open in canvas"
          className="max-sm:ml-auto"
        >
          <ArrowUpRightIcon />
        </Button>
      </div>
    </form>
  );
}
