"use client";

import * as React from "react";
import { ArrowUpIcon, FileCodeIcon, PlusIcon, SquareIcon, XIcon } from "lucide-react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import type { Reference } from "@/lib/schema/answer";
import { ReferenceTag } from "./reference";

type SchemaFile = { name: string; text: string };

const MAX_FILE_BYTES = 1_000_000;

export function PromptInput({
  busy,
  reference,
  onRemoveReference,
  onSend,
  onStop,
}: {
  busy: boolean;
  reference: Reference | null;
  onRemoveReference: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = React.useState("");
  const [file, setFile] = React.useState<SchemaFile | null>(null);
  const [error, setError] = React.useState("");
  const formRef = React.useRef<HTMLFormElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const textRef = React.useRef<HTMLTextAreaElement>(null);

  // Choosing a card on the canvas puts the cursor here, ready to type.
  React.useEffect(() => {
    if (reference) textRef.current?.focus();
  }, [reference]);

  const canSend = !busy && (text.trim().length > 0 || file !== null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    onSend([text.trim(), file?.text].filter(Boolean).join("\n\n"));
    setText("");
    setFile(null);
    setError("");
  }

  async function onAttach(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      setError("That file is over 1 MB. Attach only the schema.");
      return;
    }
    setError("");
    setFile({ name: selected.name, text: await selected.text() });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit}>
      <input
        ref={fileRef}
        type="file"
        accept=".prisma,.sql,.txt,.ts,.js,.py,.rs,.go"
        className="sr-only"
        tabIndex={-1}
        aria-label="Schema file"
        onChange={onAttach}
      />
      {reference && (
        <ReferenceTag
          reference={reference}
          onRemove={onRemoveReference}
          className="mb-1.5"
        />
      )}
      {file && (
        <Attachment size="sm" className="mb-1.5">
          <AttachmentMedia>
            <FileCodeIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{file.name}</AttachmentTitle>
          </AttachmentContent>
          <AttachmentActions>
            <AttachmentAction
              aria-label={`Remove ${file.name}`}
              onClick={() => setFile(null)}
            >
              <XIcon />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
      )}
      {/* Send is disabled while empty, which would otherwise dim the whole field. */}
      <InputGroup className="items-end bg-background! opacity-100!">
        <InputGroupAddon align="inline-start" className="pb-2">
          <InputGroupButton
            size="icon-xs"
            variant="outline"
            className="rounded-full"
            aria-label="Attach a schema file"
            onClick={() => fileRef.current?.click()}
          >
            <PlusIcon />
          </InputGroupButton>
        </InputGroupAddon>
        <InputGroupTextarea
          ref={textRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          rows={1}
          placeholder={
            reference ? `Ask about ${reference.label}` : "Describe your app or paste a schema"
          }
          aria-label="Message"
          className="max-h-40 min-h-0 scrollbar-none px-2 py-2.75 text-sm placeholder:text-muted-foreground/60 md:text-sm"
        />
        <InputGroupAddon align="inline-end" className="pb-2">
          {busy ? (
            <InputGroupButton
              key="stop"
              size="icon-xs"
              variant="default"
              className="rounded-full"
              aria-label="Stop"
              onClick={onStop}
            >
              <SquareIcon className="size-2.5! fill-current" />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              key="send"
              type="submit"
              size="icon-xs"
              variant="default"
              className="rounded-full"
              aria-label="Send"
              disabled={!canSend}
            >
              <ArrowUpIcon />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
      {error && (
        <p role="alert" className="mt-1.5 px-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
