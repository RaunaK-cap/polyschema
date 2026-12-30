import type { Note, Schema } from "./types";

/** Problems in the schema itself, whichever ORM it moves to. */
export function schemaNotes(schema: Schema): Note[] {
  const notes: Note[] = [];
  const names = new Set(schema.tables.map((table) => table.name));
  for (const table of schema.tables) {
    if (table.primaryKey.length === 0)
      notes.push({
        level: "manual",
        table: table.name,
        title: `${table.name} has no primary key`,
        detail: "Most ORMs need one to find a row again. Add an id first.",
      });
    for (const column of table.columns) {
      if (!column.references) continue;
      if (!names.has(column.references.table))
        notes.push({
          level: "manual",
          table: table.name,
          title: `${column.references.table} is missing`,
          detail: `${table.name}.${column.name} points to it, but it isn't in what you pasted.`,
        });
      const indexed =
        column.unique ||
        table.primaryKey[0] === column.name ||
        table.indexes.some((index) => index.columns[0] === column.name);
      if (!indexed)
        notes.push({
          level: "warning",
          table: table.name,
          title: `No index on ${table.name}.${column.name}`,
          detail: "Postgres doesn't index foreign keys for you, so joins and deletes slow down as it grows.",
        });
    }
  }
  return notes;
}

/** Compares the AI's schema with the one read by fixed rules, in case it lost something. */
export function missingFrom(schema: Schema, original: Schema): Note[] {
  const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const tables = new Map(
    schema.tables.map((table) => [
      key(table.name),
      new Set(table.columns.map((column) => key(column.name))),
    ])
  );
  const missing = original.tables.flatMap((table) => {
    const columns = tables.get(key(table.name));
    if (!columns) return [table.name];
    return table.columns
      .filter((column) => !columns.has(key(column.name)))
      .map((column) => `${table.name}.${column.name}`);
  });
  if (!missing.length) return [];
  const names = missing.slice(0, 8).join(", ");
  return [
    {
      level: "manual",
      title: "Compare this with what you pasted",
      detail: `These aren't in the AI's version: ${names}${missing.length > 8 ? ` and ${missing.length - 8} more` : ""}.`,
    },
  ];
}
