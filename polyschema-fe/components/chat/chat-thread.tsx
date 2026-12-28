"use client";

import "@/components/dither-surface.css";
import * as React from "react";
import { CircleAlertIcon, CircleCheckIcon, MessageCircleDashedIcon } from "lucide-react";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller";
import {
  Trace,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { messageReference, messageText, type ChatMessage } from "@/lib/chat";
import { ReferenceTag } from "./reference";

export function ChatThread({
  messages,
  busy,
  error,
}: {
  messages: ChatMessage[];
  busy: boolean;
  error?: string;
}) {
  if (messages.length === 0) {
    return (
      <Empty className="h-full p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageCircleDashedIcon />
          </EmptyMedia>
          <EmptyTitle className="text-base">What are you building?</EmptyTitle>
          <EmptyDescription className="text-sm">
            Paste a Prisma schema or Postgres SQL to see it in ten ORMs and databases.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <FollowSentMessages messages={messages} />
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent aria-busy={busy} className="justify-end gap-5 px-3 py-3">
            {messages.map((message) => (
              <MessageScrollerItem key={message.id} messageId={message.id}>
                {message.role === "user" ? (
                  <UserMessage message={message} />
                ) : (
                  <AssistantMessage message={message} />
                )}
              </MessageScrollerItem>
            ))}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

/** Sending jumps to the newest message, even if the reader had scrolled up. */
function FollowSentMessages({ messages }: { messages: ChatMessage[] }) {
  const { scrollToEnd } = useMessageScroller();
  const sentId = messages.findLast((message) => message.role === "user")?.id;
  React.useEffect(() => {
    if (sentId) scrollToEnd();
  }, [sentId, scrollToEnd]);
  return null;
}

function UserMessage({ message }: { message: ChatMessage }) {
  const reference = messageReference(message);
  return (
    <Message align="end">
      <MessageContent className="gap-1.5">
        {reference && <ReferenceTag reference={reference} className="self-end" />}
        <Bubble align="end" className="max-w-full">
          <BubbleContent className="dither-surface text-sm whitespace-pre-wrap">
            {messageText(message)}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  const steps = message.parts.filter((part) => part.type === "data-step");
  const reply = messageText(message);

  return (
    <Message>
      <MessageContent className="gap-3">
        {steps.length > 0 && (
          <Trace className="gap-1.5">
            {steps.map((step) => (
              <TraceLine
                key={step.id}
                status={step.data.status === "error" ? "error" : undefined}
              >
                <TraceIcon className="[&_svg]:size-3.5!">
                  {step.data.status === "error" ? <CircleAlertIcon /> : <CircleCheckIcon />}
                </TraceIcon>
                <TraceTitle>{step.data.label}</TraceTitle>
                {step.data.detail && (
                  <TraceDescription>{step.data.detail}</TraceDescription>
                )}
              </TraceLine>
            ))}
          </Trace>
        )}
        {reply && (
          <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
            <InlineCode text={reply} />
          </p>
        )}
      </MessageContent>
    </Message>
  );
}

/** Renders `backticks` as code. */
export function InlineCode({ text }: { text: string }) {
  return text.split("`").map((part, index) =>
    index % 2 ? (
      <code key={index} className="rounded bg-muted px-1 font-mono text-[0.92em]">
        {part}
      </code>
    ) : (
      part
    )
  );
}
