import { parentOf } from "../facts";
import type { Schema, Table } from "../types";
import { quote, sqlDefault } from "./sql";

/** Columns that best describe a row, in the order we'd pick them. */
const NAMES = ["name", "title", "username", "email", "slug"];

/** Columns that shouldn't reach a browser. */
export const PRIVATE = /password|secret|token/i;

/** The columns that pick exactly one row. Empty when nothing does. */
function keyOf(table: Table) {
  if (table.primaryKey.length) return table.primaryKey;
  const single = table.columns.find((column) => column.unique && !column.nullable);
  return single ? [single.name] : [];
}

/** The column to show for a row, if it has a readable one. */
function labelOf(table: Table) {
  const names = table.columns
    .filter(({ name, type }) => /^(text|varchar)$/.test(type.kind) && !PRIVATE.test(name))
    .filter(({ name, references }) => !references && !table.primaryKey.includes(name))
    .map(({ name }) => name);
  return NAMES.find((name) => names.includes(name)) ?? names[0];
}

const where = (names: string[], first = 1) =>
  `WHERE ${names.map((name, index) => `${quote(name)} = $${first + index}`).join(" AND ")}`;

function list(table: Table) {
  const created = table.columns.find(
    (column) => column.default?.kind === "now" && !column.updatedAt
  );
  const order = created ? `${quote(created.name)} DESC` : keyOf(table).map(quote).join(", ");
  return [
    `-- ${created ? "Newest" : "First"} 20`,
    `SELECT * FROM ${quote(table.name)}${order && ` ORDER BY ${order}`} LIMIT 20;`,
  ].join("\n");
}

/** Each row with the name of the first row it points to. */
function join(schema: Schema, table: Table) {
  for (const column of table.columns) {
    const parent = parentOf(schema, column);
    const label = parent && labelOf(parent);
    if (!column.references || !label || parent === table) continue;
    const from = quote(table.name);
    const to = quote(parent.name);
    return [
      `-- With its row from ${parent.name}`,
      `SELECT ${from}.*, ${to}.${quote(label)} AS ${quote(`${parent.name}_${label}`)}`,
      `FROM ${from}`,
      `${column.nullable ? "LEFT JOIN" : "JOIN"} ${to} ON ${to}.${quote(column.references.column)} = ${from}.${quote(column.name)}`,
      "LIMIT 20;",
    ].join("\n");
  }
}

function insert(table: Table) {
  // The database fills in the rest.
  const columns = table.columns.filter(
    (column) => column.default?.kind !== "autoincrement" && !sqlDefault(column)
  );
  let count = 0;
  const values = columns.map((column) => (column.updatedAt ? "now()" : `$${++count}`));
  const rows = columns.length
    ? ` (${columns.map(({ name }) => quote(name)).join(", ")})\nVALUES (${values.join(", ")})`
    : " DEFAULT VALUES";
  return `-- Add one\nINSERT INTO ${quote(table.name)}${rows}\nRETURNING *;`;
}

function update(table: Table, key: string[]) {
  const columns = table.columns.filter(
    (column) =>
      !key.includes(column.name) &&
      column.default?.kind !== "autoincrement" &&
      (column.updatedAt || column.default?.kind !== "now")
  );
  // A table of only keys and dates has nothing to change.
  if (columns.every((column) => column.updatedAt)) return;
  let count = 0;
  const values = columns.map(
    (column) => `${quote(column.name)} = ${column.updatedAt ? "now()" : `$${++count}`}`
  );
  return [
    "-- Change one",
    `UPDATE ${quote(table.name)}`,
    `SET ${values.join(", ")}`,
    where(key, count + 1),
    "RETURNING *;",
  ].join("\n");
}

/** The commands an app runs every day: read, add, change and delete. */
export function generateQueries(schema: Schema) {
  const sections = schema.tables.map((table) => {
    const key = keyOf(table);
    const name = quote(table.name);
    return [
      `-- ===== ${table.name} =====`,
      list(table),
      key.length && `-- Find one\nSELECT * FROM ${name} ${where(key)};`,
      join(schema, table),
      insert(table),
      key.length && update(table, key),
      key.length
        ? `-- Delete one\nDELETE FROM ${name} ${where(key)};`
        : "-- Nothing identifies one row here, so there is no safe UPDATE or DELETE.",
    ]
      .filter(Boolean)
      .join("\n\n");
  });
  return `${sections.join("\n\n\n")}\n`;
}
