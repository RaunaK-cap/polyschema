import type { Column, Note, Schema, Table, TargetId } from "./types";

type Match = { table: Table; column: Column };

const list = (matches: Match[]) => {
  const names = matches.map(({ table, column }) => `${table.name}.${column.name}`);
  return names.length > 3
    ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
    : names.join(", ");
};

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
        detail: "SQLAlchemy can't map it, and Prisma needs a unique column. Add an id first.",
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

const OVERVIEW: Record<TargetId, [string, string][]> = {
  prisma: [
    ["Generated, fully typed client", "Queries are checked against this file, and nested reads are simple."],
  ],
  drizzle: [
    ["No generate step", "The schema is TypeScript, and queries stay close to the SQL you'd write."],
  ],
  sqlalchemy: [
    ["Fits FastAPI well", "It supports async sessions, and Alembic can write migrations from these models."],
  ],
};

const DRAWBACK: Record<TargetId, [string, string]> = {
  prisma: [
    "Baseline an existing database",
    "On Prisma 7, mark a first migration as applied with `prisma migrate resolve`, or it will try to create these tables again.",
  ],
  drizzle: [
    "Pull before you push",
    "On an existing database, run `drizzle-kit pull` first and compare it with this file.",
  ],
  sqlalchemy: [
    "Migrations are separate",
    "Set up Alembic, then run `alembic stamp head` on an existing database so it isn't recreated.",
  ],
};

/** What to expect from one ORM, worked out from what the schema uses. */
export function targetNotes(schema: Schema, target: TargetId): Note[] {
  const all = schema.tables.flatMap((table) =>
    table.columns.map((column) => ({ table, column }))
  );
  const notes: Note[] = OVERVIEW[target].map(([title, detail]) => ({
    level: "good",
    title,
    detail,
  }));
  const add = (
    level: Note["level"],
    title: string,
    matches: Match[],
    detail: (names: string) => string
  ) => {
    if (matches.length) notes.push({ level, title, detail: detail(list(matches)) });
  };

  const unknown = all.filter(({ column }) => column.type.kind === "unknown");
  const updated = all.filter(({ column }) => column.updatedAt);
  const cuid = all.filter(({ column }) => column.default?.kind === "app-cuid");
  const bigint = all.filter(({ column }) => column.type.kind === "bigint");

  if (target === "prisma") {
    notes.push({
      level: "warning",
      title: "Written for Prisma 7",
      detail: "On Prisma 8, load this file with `prisma7Schema()` in prisma.config.ts, or move it to a contract.prisma file.",
    });
    add("manual", "Unsupported column types", unknown, (names) =>
      `${names} can only be read and written with raw SQL.`);
    add("warning", "BigInt breaks JSON", bigint, (names) =>
      `${names} become JavaScript BigInt, which JSON.stringify can't handle.`);
  }
  if (target === "drizzle") {
    add("warning", "Custom column types", unknown, (names) =>
      `${names} use customType. Check the TypeScript type of each.`);
    add("warning", "updatedAt lives in your app", updated, (names) =>
      `${names} change only on updates made through Drizzle, not raw SQL.`);
    add("warning", "Needs a cuid package", cuid, (names) =>
      `Install @paralleldrive/cuid2 for ${names}. It makes cuid2 ids, which look different from Prisma's cuid().`);
    add("warning", "BigInt breaks JSON", bigint, (names) =>
      `${names} become JavaScript BigInt, which JSON.stringify can't handle.`);
    if (all.some(({ column }) => column.references))
      notes.push({
        level: "warning",
        title: "Relations aren't included",
        detail: "Foreign keys are here. To use `db.query` with nested data, also define relations.",
      });
  }
  if (target === "sqlalchemy") {
    add("manual", "Column types to replace", unknown, (names) =>
      `${names} were written as Text so the file still loads.`);
    add("manual", "cuid() has no Python version built in", cuid, (names) =>
      `${names} have no default now. Set the id yourself or add a cuid library.`);
    add("warning", "updatedAt lives in your app", updated, (names) =>
      `${names} change only on updates made through SQLAlchemy, not raw SQL.`);
    if (all.some(({ column }) => column.references))
      notes.push({
        level: "warning",
        title: "relationship() isn't included",
        detail: "Foreign keys are here. Add relationship() where you want to load linked rows.",
      });
  }
  const [title, detail] = DRAWBACK[target];
  notes.push({ level: "warning", title, detail });
  const order = { good: 0, manual: 1, warning: 2 };
  return notes.sort((a, b) => order[a.level] - order[b.level]);
}
