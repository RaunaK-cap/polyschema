"use client";

import * as React from "react";
import { useChat } from "@ai-sdk/react";
import { SchemaCanvas } from "@/components/canvas/schema-canvas";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ReferenceProvider } from "@/components/chat/reference";
import { DitherButton } from "@/components/dither-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import {
  chatTransport,
  hasSchema,
  latestSchema,
  type ChatMessage,
} from "@/lib/chat";
import { loadChat, saveChat } from "@/lib/saved-chat";
import { convert } from "@/lib/schema/convert";
import { EXAMPLE_SCHEMA } from "@/lib/example-schema";
import type { Reference } from "@/lib/schema/answer";
import { takePendingMessage } from "@/lib/pending-message";
import { DotPanelIcon } from "./dot-panel-icon";
import { ExportMenu } from "./export-menu";

export function Workspace() {
  const { messages, sendMessage, setMessages, status, stop, error, clearError } =
    useChat<ChatMessage>({ id: "workspace", transport: chatTransport });
  const busy = status === "submitted" || status === "streaming";
  const latest = latestSchema(messages);
  const source = latest?.data;
  const writing = busy && latest?.id === messages.at(-1)?.id;
  const conversion = React.useMemo(
    () => (source ? convert(source, writing) : undefined),
    [source, writing]
  );
  const [reference, setReference] = React.useState<Reference | null>(null);
  const references = React.useMemo(() => ({ reference, setReference }), [reference]);

  function send(text: string) {
    // A new schema replaces the cards, so the old choice no longer applies.
    const about = hasSchema(text) ? null : reference;
    if (!about) setReference(null);
    void sendMessage({
      parts: [
        ...(about ? [{ type: "data-reference" as const, data: about }] : []),
        { type: "text", text },
      ],
    });
  }

  // A message from the landing page starts a new chat. A refresh opens the last one.
  const start = React.useEffectEvent(() => {
    const pending = takePendingMessage();
    if (pending) {
      send(pending);
      return;
    }
    const saved = loadChat();
    if (saved.length) setMessages(saved);
  });
  React.useEffect(() => {
    // useChat cancels its request if React remounts the page, which happens in
    // development. Waiting a tick means only the mount that stays sends it.
    const timer = setTimeout(() => start());
    return () => clearTimeout(timer);
  }, []);
  React.useEffect(() => {
    // An empty list may only mean that the last chat hasn't been opened yet.
    if (!busy && messages.length) saveChat(messages);
  }, [busy, messages]);

  return (
    <SidebarProvider
      // The page transition waits for this to stop changing. It never waits for the AI.
      data-workspace={`${messages.length} messages`}
      className="h-svh"
      style={{ "--sidebar-width": "19rem" } as React.CSSProperties}
    >
      <ChatSidebar
        messages={messages}
        busy={busy}
        error={error?.message}
        reference={reference}
        onRemoveReference={() => setReference(null)}
        onSend={send}
        onStop={() => void stop()}
      />
      <SidebarInset className="min-w-0 overflow-hidden border">
        {/* These float over the canvas, so it can use the full height. */}
        <SidebarTrigger className="absolute top-2.5 left-2.5 z-10 bg-background">
          <DotPanelIcon />
        </SidebarTrigger>
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2">
          <ThemeToggle className="bg-background" />
          {conversion && (
            <>
              <DitherButton
                quiet
                arrow={false}
                disabled={busy}
                onClick={() => {
                  setMessages([]);
                  saveChat([]);
                  setReference(null);
                  clearError();
                }}
              >
                Start over
              </DitherButton>
              <ExportMenu outputs={conversion.outputs} />
            </>
          )}
        </div>
        <main className="min-h-0 flex-1">
          {/* A new schema remounts the canvas, so it lays out and fits again. */}
          <ReferenceProvider value={references}>
            <SchemaCanvas
              key={latest?.id ?? "empty"}
              conversion={conversion}
              busy={busy}
              onTryExample={() => send(EXAMPLE_SCHEMA)}
            />
          </ReferenceProvider>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
