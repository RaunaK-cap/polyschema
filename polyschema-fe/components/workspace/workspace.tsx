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
  latestConversion,
  type ChatMessage,
} from "@/lib/chat";
import { EXAMPLE_SCHEMA } from "@/lib/example-schema";
import type { Reference } from "@/lib/schema/answer";
import { takePendingMessage } from "@/lib/pending-message";
import { DotPanelIcon } from "./dot-panel-icon";
import { ExportMenu } from "./export-menu";

export function Workspace() {
  const { messages, sendMessage, setMessages, status, error, clearError } =
    useChat<ChatMessage>({ id: "workspace", transport: chatTransport });
  const busy = status === "submitted" || status === "streaming";
  const conversion = latestConversion(messages);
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

  // Sends what was typed on the landing page.
  const sendPending = React.useEffectEvent(() => {
    const pending = takePendingMessage();
    if (pending) send(pending);
  });
  React.useEffect(() => {
    // useChat cancels its request if React remounts the page, which happens in
    // development. Waiting a tick means only the mount that stays sends it.
    const timer = setTimeout(() => sendPending());
    return () => clearTimeout(timer);
  }, []);

  return (
    <SidebarProvider
      // The page transition waits for this before it draws the page.
      data-workspace={busy ? "busy" : `${messages.length} messages`}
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
                  setReference(null);
                  clearError();
                }}
              >
                Start over
              </DitherButton>
              <ExportMenu outputs={conversion.data.outputs} />
            </>
          )}
        </div>
        <main className="min-h-0 flex-1">
          {/* A new schema remounts the canvas, so it lays out and fits again. */}
          <ReferenceProvider value={references}>
            <SchemaCanvas
              key={conversion?.id ?? "empty"}
              conversion={conversion?.data}
              onTryExample={() => send(EXAMPLE_SCHEMA)}
            />
          </ReferenceProvider>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
