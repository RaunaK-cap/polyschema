import type { Column, Conversion, Note, Table, TargetId } from "./types";

/** The part of the canvas a message is about. */
export type Reference =
  | { kind: "schema"; label: string }
  | { kind: "output"; target: TargetId; label: string }
  | { kind: "table"; table: string; label: string };

export const sameReference = (a?: Reference | null, b?: Reference | null) =>
  a?.kind === b?.kind && a?.label === b?.label;

export function typeLabel({ type }: Column) {
  const name = type.kind === "enum" || type.kind === "unknown" ? type.name : type.kind;
  const args = type.args.length ? `(${type.args.join(",")})` : "";
  return `${name}${args}${type.array ? "[]" : ""}`;
}

/** A short form of what the column gets when nothing is given. */
export function defaultLabel({ default: value, updatedAt }: Column) {
  if (updatedAt) return "auto-updated";
  if (!value) return "";
  switch (value.kind) {
    case "now":
      return "= now";
    case "autoincrement":
      return "auto";
    case "db-uuid":
    case "app-uuid":
      return "= uuid";
    case "app-cuid":
      return "= cuid";
    default:
      return `= ${value.value}`;
  }
}

const bullets = (lines: string[]) => lines.map((line) => `• ${line}`).join("\n");
const noteLines = (notes: Note[]) =>
  bullets(notes.map((note) => `${note.title}. ${note.detail}`));

function describeTable(table: Table, { schema, notes }: Conversion) {
  const columns = table.columns.map((column) => {
    const facts = [
      table.primaryKey.includes(column.name) && "primary key",
      column.unique && "unique",
      column.nullable && "optional",
      column.references && `links to ${column.references.table}`,
    ].filter(Boolean);
    return `\`${column.name}\` ${typeLabel(column)}${facts.length ? `, ${facts.join(", ")}` : ""}`;
  });
  const usedBy = schema.tables
    .filter((other) => other.columns.some((column) => column.references?.table === table.name))
    .map((other) => other.name);
  const problems = notes.filter((note) => note.table === table.name);
  return [
    `${table.name} has ${table.columns.length} ${table.columns.length === 1 ? "column" : "columns"}:\n${bullets(columns)}`,
    usedBy.length && `Linked from: ${usedBy.join(", ")}.`,
    problems.length && `To check:\n${noteLines(problems)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function describeRelations(tables: Table[]) {
  const lines = tables.flatMap((table) =>
    table.columns.flatMap(({ name, references }) =>
      references
        ? [
            `\`${table.name}.${name}\` → \`${references.table}.${references.column}\`, on delete: ${references.onDelete}`,
          ]
        : []
    )
  );
  return lines.length ? bullets(lines) : "";
}

const mentions = (question: string, name: string) =>
  new RegExp(`(^|\\W)${name.replace(/\W/g, "\\$&")}s?($|\\W)`, "i").test(question);

/**
 * Answers from what the converter already knows, with fixed rules and no AI.
 * Anything else gets a plain "I can't yet". The backend should replace this.
 */
export function answerAbout(
  reference: Reference,
  question: string,
  conversion: Conversion
): string {
  const { schema } = conversion;
  const output =
    reference.kind === "output"
      ? conversion.outputs.find((item) => item.target === reference.target)
      : undefined;
  const table =
    reference.kind === "table"
      ? schema.tables.find((item) => item.name === reference.table)
      : undefined;
  const notes = output
    ? output.notes
    : table
      ? conversion.notes.filter((note) => note.table === table.name)
      : conversion.notes;
  const { label } = reference;

  const isQuestion = /^\s*(what|which|why|how|when|where|who|is|are|does|do|show|list|tell|explain)\b/i;
  const isEdit =
    /\b(add|change|remove|rename|delete|drop|replace|convert|update|make|create|modify|fix)\b/i;
  if (isEdit.test(question) && !isQuestion.test(question))
    return `I can't change ${label} yet. That needs the AI, which isn't connected. For now, edit the schema you pasted and send it again.`;

  if (/\b(relations?|relationships?|foreign|links?|linked|connect\w*|joins?)\b/i.test(question)) {
    const incoming = table
      ? schema.tables
          .filter((other) => other !== table)
          .map((other) => ({
            ...other,
            columns: other.columns.filter((column) => column.references?.table === table.name),
          }))
      : [];
    const lines = describeRelations(table ? [table, ...incoming] : schema.tables);
    return lines ? `Relations in ${label}:\n${lines}` : `${label} has no relations.`;
  }

  const issues = notes.filter((note) => note.level !== "good");
  if (/\b(problems?|issues?|warnings?|wrong|errors?|risks?|cons|disadvantages?|downsides?|drawbacks?|bad|check|migrat\w*)\b/i.test(question))
    return issues.length
      ? `Things to check in ${label}:\n${noteLines(issues)}`
      : `I found nothing to fix in ${label}.`;

  if (/\b(pros|advantages?|benefits?|good|better|strengths?)\b/i.test(question)) {
    const good = notes.filter((note) => note.level === "good");
    if (good.length) return `Good things about ${label}:\n${noteLines(good)}`;
    if (!output)
      return issues.length
        ? `${label} has ${issues.length} ${issues.length === 1 ? "thing" : "things"} to check. Ask about problems to see ${issues.length === 1 ? "it" : "them"}.`
        : `I found nothing to fix in ${label}.`;
  }

  const named = schema.tables.find((item) => mentions(question, item.name));
  if (named) return describeTable(named, conversion);

  if (/\b(tables?|models?|columns?|fields?|types?|keys?|structure|overview|summar\w*|explain|describe|about)\b/i.test(question)) {
    if (table) return describeTable(table, conversion);
    return `${label} has ${schema.tables.length} ${schema.tables.length === 1 ? "table" : "tables"}:\n${bullets(
      schema.tables.map((item) => `${item.name}, ${item.columns.length} ${item.columns.length === 1 ? "column" : "columns"}`)
    )}\n\nName one to see its columns.`;
  }

  return `I can't answer that about ${label} yet. That needs the AI, which isn't connected. For now, ask me about its tables, relations, problems${output ? " or advantages" : ""}.`;
}
