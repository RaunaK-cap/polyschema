import { createUIMessageStream, type ChatTransport, type UIMessage } from "ai";
import {
  askAI,
  MAX_HISTORY,
  MAX_HISTORY_TEXT,
  MAX_MESSAGE,
  type ChatRequest,
} from "./api";
import { ApiError } from "./api-error";
import { EXAMPLE_SCHEMA } from "./example-schema";
import type { Reference } from "./schema/answer";
import { detectFormat, readSchema, TARGETS } from "./schema/convert";
import { missingFrom } from "./schema/notes";
import type { CodeFile, ParseResult } from "./schema/types";

export type ChatData = {
  /** One line of progress, shown above the reply. */
  step: { label: string; detail?: string; status: "running" | "done" | "error" };
  /** The schema for the canvas, and the files the AI wrote from it. */
  schema: ParseResult;
  /** On a user message: the part of the canvas it is about. */
  reference: Reference;
};

export type ChatMessage = UIMessage<never, ChatData>;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export const messageText = (message: ChatMessage) =>
  message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");

export const messageReference = (message: ChatMessage) =>
  message.parts.find((part) => part.type === "data-reference")?.data;

/** The newest reply that carries a schema decides what the canvas shows. */
export function latestSchema(messages: ChatMessage[]) {
  for (const message of messages.toReversed())
    for (const part of message.parts)
      if (part.type === "data-schema") return { id: message.id, data: part.data };
}

/** A pasted schema replaces the canvas, so it is never a question about it. */
export const hasSchema = (text: string) => detectFormat(text) !== null;

function requestFor(messages: ChatMessage[]): ChatRequest {
  const message = messages[messages.length - 1];
  const reference = messageReference(message);
  return {
    message: messageText(message),
    history: messages
      .slice(0, -1)
      .map((past) => ({
        role: past.role === "user" ? ("user" as const) : ("assistant" as const),
        text: messageText(past).slice(0, MAX_HISTORY_TEXT),
      }))
      .filter((past) => past.text)
      .slice(-MAX_HISTORY),
    currentSchema: latestSchema(messages)?.data.schema,
    selected:
      reference?.kind === "table"
        ? `the table ${reference.table}`
        : reference?.kind === "output"
          ? `the ${reference.label} code`
          : reference?.label,
  };
}

/** Prisma and Postgres SQL can be read here too, so they still work without AI. */
function readHere(text: string): ParseResult | null {
  const format = detectFormat(text);
  if (format !== "prisma" && format !== "sql") return null;
  try {
    const result = readSchema(text, format);
    return result.schema.tables.length ? result : null;
  } catch {
    return null;
  }
}

/** Sends each message to the backend, and turns its answer into parts of a reply. */
export const chatTransport: ChatTransport<ChatMessage> = {
  async sendMessages({ messages, abortSignal }) {
    const text = messageText(messages[messages.length - 1]);

    return createUIMessageStream<ChatMessage>({
      onError: () => "Something went wrong. Try again.",
      async execute({ writer }) {
        const reply = (delta: string) => {
          writer.write({ type: "text-start", id: "reply" });
          writer.write({ type: "text-delta", id: "reply", delta });
          writer.write({ type: "text-end", id: "reply" });
        };
        const step = (id: string, data: ChatData["step"]) =>
          writer.write({ type: "data-step", id, data });
        const show = (result: ParseResult) => {
          const { tables } = result.schema;
          const links = tables.flatMap((table) => table.columns).filter((column) => column.references);
          step("read", {
            label: `Drew ${count(tables.length, "table")}`,
            detail: count(links.length, "relation"),
            status: "done",
          });
          draw(result);
        };
        const draw = (result: ParseResult) =>
          writer.write({ type: "data-schema", id: "schema", data: result });
        /** Adds each file to the canvas when the AI has finished it. */
        const write = async (result: ParseResult, arriving: AsyncIterable<CodeFile>) => {
          const files: CodeFile[] = [];
          const total = TARGETS.length;
          const progress = () =>
            step("write", {
              label: "Writing the code",
              detail: `${files.length} of ${total}`,
              status: "running",
            });
          progress();
          try {
            for await (const file of arriving) {
              files.push(file);
              draw({ ...result, files: [...files] });
              progress();
            }
          } catch {
            // The connection broke. Keep the files that arrived.
            if (abortSignal?.aborted) return;
          }
          step("write", {
            label: `Wrote ${count(files.length, "file")}`,
            detail: files.length < total ? "basic versions for the rest" : undefined,
            status: "done",
          });
        };

        const local = readHere(text);
        // The example never changes, so it doesn't need to use up an AI message.
        if (local && text === EXAMPLE_SCHEMA) {
          show(local);
          step("write", { label: `Wrote ${count(TARGETS.length, "file")}`, status: "done" });
          reply("Here's an example: a small task app. Ask me to change it, or paste your own schema.");
          return;
        }

        try {
          if (text.length > MAX_MESSAGE)
            throw new ApiError(
              `That message is too long for the AI. The limit is ${MAX_MESSAGE.toLocaleString("en")} characters.`
            );
          step("ask", { label: "Thinking", status: "running" });
          const { answer, files } = await askAI(requestFor(messages), abortSignal);
          step("ask", { label: "Asked the AI", status: "done" });
          if (!answer.schema) {
            reply(answer.reply);
            return;
          }
          const result = {
            schema: answer.schema,
            notes: [...(local ? missingFrom(answer.schema, local.schema) : []), ...answer.notes],
            files: [],
          };
          show(result);
          reply(answer.reply);
          await write(result, files);
        } catch (error) {
          // Nothing can be added to a reply after the user stops it.
          if (abortSignal?.aborted) return;
          if (!(error instanceof ApiError)) throw error;
          step("ask", { label: "The AI didn't answer", status: "error" });
          if (local) show(local);
          reply(
            local
              ? `${error.message}\n\nI read this schema without AI instead, so there are fewer notes.`
              : error.message
          );
        }
      },
    });
  },
  async reconnectToStream() {
    return null;
  },
};
