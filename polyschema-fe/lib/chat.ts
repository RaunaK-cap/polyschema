import {
  createUIMessageStream,
  type ChatTransport,
  type UIMessage,
} from "ai";
import { answerAbout, type Reference } from "./schema/answer";
import { convert, detectFormat, TARGETS } from "./schema/convert";
import type { Conversion } from "./schema/types";

export type ChatData = {
  /** One line of progress, shown above the reply. */
  step: { label: string; detail?: string; status: "done" | "error" };
  /** Everything the canvas needs to draw. */
  conversion: Conversion;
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
export function latestConversion(messages: ChatMessage[]) {
  for (const message of messages.toReversed())
    for (const part of message.parts)
      if (part.type === "data-conversion") return { id: message.id, data: part.data };
}

/** A pasted schema replaces the canvas, so it is never a question about it. */
export const hasSchema = (text: string) => detectFormat(text) !== null;

/** Prints the SQL behind a schema that can't be read yet. The rest use `pg_dump`. */
const SQL_COMMANDS: Record<string, string> = {
  drizzle: "drizzle-kit export",
  sqlalchemy: "alembic upgrade head --sql",
  typeorm: "typeorm schema:log",
};

/**
 * Stands in for the backend: it converts the schema in the browser with fixed
 * rules, and no AI. To use FastAPI, replace this with
 * `new DefaultChatTransport({ api: "<backend>/chat" })` and stream the same
 * `data-step` and `data-conversion` parts. User messages can carry a
 * `data-reference` part, which says what the question is about.
 */
export const chatTransport: ChatTransport<ChatMessage> = {
  async sendMessages({ messages }) {
    const message = messages[messages.length - 1];
    const text = messageText(message);
    const current = latestConversion(messages)?.data;

    return createUIMessageStream<ChatMessage>({
      onError: () => "I couldn't read that schema. Check it for a missing bracket.",
      execute({ writer }) {
        const reply = (delta: string) => {
          writer.write({ type: "text-start", id: "reply" });
          writer.write({ type: "text-delta", id: "reply", delta });
          writer.write({ type: "text-end", id: "reply" });
        };
        const step = (id: string, data: ChatData["step"]) =>
          writer.write({ type: "data-step", id, data });

        const format = detectFormat(text);
        if (!format && current) {
          const reference = messageReference(message) ?? {
            kind: "schema",
            label: "Your schema",
          };
          reply(answerAbout(reference, text, current));
          return;
        }
        if (!format) {
          reply(
            "I need a schema to work from. Paste a Prisma schema or Postgres CREATE TABLE statements. You can describe your project in the same message."
          );
          return;
        }
        if (format !== "prisma" && format !== "sql") {
          const label = TARGETS.find((item) => item.target === format)?.label;
          reply(
            `That's a ${label} schema. I can write ${label}, but I can't read it yet. For now, ${
              format === "convex"
                ? "paste a Prisma schema or Postgres SQL instead."
                : `paste the SQL it creates: \`${SQL_COMMANDS[format] ?? "pg_dump --schema-only"}\` prints it.`
            }`
          );
          return;
        }

        const conversion = convert(text, format);
        const { schema, notes, outputs } = conversion;
        if (schema.tables.length === 0) {
          reply("I found no complete tables in that. Check it for a missing bracket.");
          return;
        }

        const columns = schema.tables.flatMap((table) => table.columns);
        const relations = columns.filter((column) => column.references);
        step("read", {
          label: `Read ${format === "prisma" ? "Prisma schema" : "Postgres SQL"}`,
          detail: count(schema.tables.length, "table"),
          status: "done",
        });
        step("relations", {
          label: "Mapped relations",
          detail: String(relations.length),
          status: "done",
        });
        step("write", {
          label: `Wrote ${count(outputs.length, "version")}`,
          detail: `${new Set(outputs.map((output) => output.group)).size} languages`,
          status: "done",
        });
        writer.write({ type: "data-conversion", id: "conversion", data: conversion });

        const manual = notes.filter((note) => note.level === "manual").length;
        const warnings = notes.filter((note) => note.level === "warning").length;
        const issues = [
          manual && `${count(manual, "item")} to fix by hand`,
          warnings && count(warnings, "warning"),
        ].filter(Boolean);
        reply(
          `Your ${count(schema.tables.length, "table")} and ${count(columns.length, "column")} are on the canvas, with each version below them. ${
            issues.length
              ? `The schema has ${issues.join(" and ")}, listed beside your tables.`
              : "I found no problems in the schema itself."
          }`
        );
      },
    });
  },
  async reconnectToStream() {
    return null;
  },
};
