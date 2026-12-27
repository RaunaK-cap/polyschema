"use client";

import { useChat } from "@ai-sdk/react";
import { SchemaCanvas } from "@/components/canvas/schema-canvas";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { DitherButton } from "@/components/dither-button";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { chatTransport, type ChatMessage } from "@/lib/chat";
import { EXAMPLE_SCHEMA } from "@/lib/example-schema";
import { DotPanelIcon } from "./dot-panel-icon";
import { ExportMenu } from "./export-menu";

/** The newest reply that carries a schema decides what the canvas shows. */
function latestConversion(messages: ChatMessage[]) {
  for (const message of messages.toReversed())
    for (const part of message.parts)
      if (part.type === "data-conversion") return { id: message.id, data: part.data };
}

export function Workspace() {
  const { messages, sendMessage, setMessages, status, error, clearError } =
    useChat<ChatMessage>({ id: "workspace", transport: chatTransport });
  const busy = status === "submitted" || status === "streaming";
  const conversion = latestConversion(messages);
  const send = (text: string) => void sendMessage({ text });

  return (
    <SidebarProvider
      className="h-svh"
      style={{ "--sidebar-width": "19rem" } as React.CSSProperties}
    >
      <ChatSidebar
        messages={messages}
        busy={busy}
        error={error?.message}
        onSend={send}
      />
      <SidebarInset className="min-w-0 overflow-hidden border">
        {/* These float over the canvas, so it can use the full height. */}
        <SidebarTrigger className="absolute top-2.5 left-2.5 z-10 bg-background">
          <DotPanelIcon />
        </SidebarTrigger>
        {conversion && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2">
            <DitherButton
              quiet
              arrow={false}
              disabled={busy}
              onClick={() => {
                setMessages([]);
                clearError();
              }}
            >
              Start over
            </DitherButton>
            <ExportMenu outputs={conversion.data.outputs} />
          </div>
        )}
        <main className="min-h-0 flex-1">
          {/* A new schema remounts the canvas, so it lays out and fits again. */}
          <SchemaCanvas
            key={conversion?.id ?? "empty"}
            conversion={conversion?.data}
            onTryExample={() => send(EXAMPLE_SCHEMA)}
          />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
