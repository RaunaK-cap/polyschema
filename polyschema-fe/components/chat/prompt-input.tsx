"use client";

import * as React from "react";
import { ArrowUpIcon, FileCodeIcon, PlusIcon, XIcon } from "lucide-react";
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

type SchemaFile = { name: string; text: string };

const MAX_FILE_BYTES = 1_000_000;

export function PromptInput({
  busy,
  onSend,
}: {
  busy: boolean;
  onSend: (text: string) => void;
}) {
  const [text, setText] = React.useState("");
  const [file, setFile] = React.useState<SchemaFile | null>(null);
  const [error, setError] = React.useState("");
  const formRef = React.useRef<HTMLFormElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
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
        accept=".prisma,.sql,.txt"
        className="sr-only"
        tabIndex={-1}
        aria-label="Schema file"
        onChange={onAttach}
      />
      {/* Send is disabled while empty, which would otherwise dim the whole field. */}
      <InputGroup className="bg-background! opacity-100!">
        {file && (
          <InputGroupAddon align="block-start">
            <Attachment size="sm">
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
          </InputGroupAddon>
        )}
        <InputGroupTextarea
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
          placeholder="Describe your project and paste its schema"
          aria-label="Message"
          className="max-h-48 min-h-14 px-3 text-sm md:text-sm"
        />
        <InputGroupAddon align="block-end">
          <InputGroupButton
            size="icon-xs"
            variant="outline"
            className="rounded-full"
            aria-label="Attach a schema file"
            onClick={() => fileRef.current?.click()}
          >
            <PlusIcon />
          </InputGroupButton>
          <InputGroupButton
            type="submit"
            size="icon-xs"
            variant="default"
            className="ml-auto rounded-full"
            aria-label="Send"
            disabled={!canSend}
          >
            <ArrowUpIcon />
          </InputGroupButton>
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
