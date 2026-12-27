"use client";

import Link from "next/link";
import { Logo } from "@/components/workspace/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import type { ChatMessage } from "@/lib/chat";
import type { Reference } from "@/lib/schema/answer";
import { ChatThread } from "./chat-thread";
import { PromptInput } from "./prompt-input";

export function ChatSidebar({
  messages,
  busy,
  error,
  reference,
  onRemoveReference,
  onSend,
}: {
  messages: ChatMessage[];
  busy: boolean;
  error?: string;
  reference: Reference | null;
  onRemoveReference: () => void;
  onSend: (text: string) => void;
}) {
  return (
    <Sidebar variant="inset">
      <SidebarHeader className="px-2 py-1.5">
        <Link
          href="/"
          aria-label="Polyschema home"
          className="flex items-center gap-2 self-start rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo />
          <span className="leading-tight">
            <span className="block text-sm font-medium">Polyschema</span>
            <span className="block text-xs text-muted-foreground">One schema, every ORM</span>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="overflow-hidden">
        <ChatThread messages={messages} busy={busy} error={error} />
      </SidebarContent>
      <SidebarFooter className="gap-1.5 p-1">
        <PromptInput
          busy={busy}
          reference={reference}
          onRemoveReference={onRemoveReference}
          onSend={onSend}
        />
        <p className="px-1 text-xs text-muted-foreground/70">
          Converted in your browser. AI isn&apos;t connected yet.
        </p>
      </SidebarFooter>
    </Sidebar>
  );
}
