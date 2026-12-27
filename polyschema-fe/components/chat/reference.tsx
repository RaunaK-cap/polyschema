"use client";

import * as React from "react";
import {
  DatabaseIcon,
  FileCodeIcon,
  MessageCircleIcon,
  Table2Icon,
  XIcon,
} from "lucide-react";
import { DitherButton } from "@/components/dither-button";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { sameReference, type Reference } from "@/lib/schema/answer";
import { cn } from "@/lib/utils";

const ReferenceContext = React.createContext<{
  reference: Reference | null;
  setReference: (reference: Reference | null) => void;
}>({ reference: null, setReference: () => {} });

export const ReferenceProvider = ReferenceContext.Provider;

/** Outlines the card that the chat is about. */
export function useReferenceRing(target: Reference) {
  const { reference } = React.useContext(ReferenceContext);
  return sameReference(reference, target) ? "ring-2 ring-primary" : "";
}

/** Points the chat at one part of the canvas. */
export function ChatAbout({ target, compact }: { target: Reference; compact?: boolean }) {
  const { setReference } = React.useContext(ReferenceContext);
  const { isMobile, open, setOpen, setOpenMobile } = useSidebar();

  function onClick() {
    // A copy, so choosing the same card again still focuses the input.
    setReference({ ...target });
    if (isMobile) setOpenMobile(true);
    else if (!open) setOpen(true);
  }

  const label = `Chat about ${target.label}`;
  if (compact)
    return (
      <Button
        variant="ghost"
        size="icon-xs"
        className="nodrag nopan size-5 text-muted-foreground"
        aria-label={label}
        onClick={onClick}
      >
        <MessageCircleIcon />
      </Button>
    );
  return (
    <span className="text-xs">
      <DitherButton quiet arrow={false} className="nodrag nopan" aria-label={label} onClick={onClick}>
        Chat
      </DitherButton>
    </span>
  );
}

const ICONS = { schema: DatabaseIcon, output: FileCodeIcon, table: Table2Icon };

export function ReferenceTag({
  reference,
  onRemove,
  className,
}: {
  reference: Reference;
  onRemove?: () => void;
  className?: string;
}) {
  const Icon = ICONS[reference.kind];
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border bg-background px-2 text-xs",
        onRemove && "pr-0.5",
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3 shrink-0 text-primary" />
      <span className="truncate font-medium">{reference.label}</span>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-5"
          aria-label={`Stop chatting about ${reference.label}`}
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      )}
    </span>
  );
}
