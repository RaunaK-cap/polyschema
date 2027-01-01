import { isSingle } from "./facts";
import { isReplacedKey } from "./generate/convex";
import { PRIVATE } from "./generate/queries";
import type { Column, Note, Schema, Table, TargetId } from "./types";

type Match = { table: Table; column: Column };

const short = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
    : names.join(", ");
const list = (matches: Match[]) =>
  short(matches.map(({ table, column }) => `${table.name}.${column.name}`));

type Entry = [title: string, detail: string];

const OVERVIEW: Record<TargetId, Entry> = {
  prisma: ["Generated, fully typed client", "Queries are checked against this file, and nested reads are simple."],
  drizzle: ["No generate step", "The schema is TypeScript, and queries stay close to the SQL you'd write."],
  convex: ["Live by default", "Screens update when the data changes, and your backend is TypeScript functions."],
  sqlalchemy: ["Fits FastAPI well", "It supports async sessions, and Alembic can write migrations from these models."],
  diesel: ["Checked when you compile", "A wrong column or type stops the build, so it never reaches your users."],
  postgres: ["Nothing to install", "Plain SQL that works from any language. Use it as your first migration."],
  queries: ["Ready for your code", "Read, add, change and delete for every table, in plain SQL."],
};

const DRAWBACK: Record<TargetId, Entry> = {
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
  convex: [
    "Your data has to move",
    "Convex is its own database, not a layer on Postgres. You'd import your rows and rewrite your queries.",
  ],
  diesel: [
    "Rules live in your migrations",
    "Diesel doesn't keep defaults, indexes or unique rules here. The Raw SQL card has them.",
  ],
  postgres: [
    "For an empty database",
    "It stops at the first table that already exists.",
  ],
  queries: [
    "Fill in $1, $2 and so on",
    "Pass the values separately through your database driver. Never join user input into the SQL, or people can run their own commands.",
  ],
};

/** What to expect from one ORM, worked out from what the schema uses. */
export function targetNotes(schema: Schema, target: TargetId): Note[] {
  const all = schema.tables.flatMap((table) =>
    table.columns.map((column) => ({ table, column }))
  );
  const notes: Note[] = [];
  const note = (level: Note["level"], [title, detail]: Entry) =>
    notes.push({ level, title, detail });
  note("good", OVERVIEW[target]);
  const add = (
    level: Note["level"],
    title: string,
    matches: Match[],
    detail: (names: string) => string
  ) => {
    if (matches.length) note(level, [title, detail(list(matches))]);
  };

  const unknown = all.filter(({ column }) => column.type.kind === "unknown");
  const updated = all.filter(({ column }) => column.updatedAt);
  const cuid = all.filter(({ column }) => column.default?.kind === "app-cuid");
  const bigint = all.filter(({ column }) => column.type.kind === "bigint");

  const enums = all.filter(({ column }) => column.type.kind === "enum");
  const appUuid = all.filter(({ column }) => column.default?.kind === "app-uuid");
  const uses = (kind: RegExp) => all.some(({ column }) => kind.test(column.type.kind));

  if (target === "prisma") {
    note("warning", [
        "Written for Prisma 7",
        "On Prisma 8, load this file with `prisma7Schema()` in prisma.config.ts, or move it to a contract.prisma file.",
      ]);
    add("manual", "Unsupported column types", unknown, (names) =>
      `Read and write these with raw SQL: ${names}.`);
    add("warning", "BigInt breaks JSON", bigint, (names) =>
      `JSON.stringify can't handle the BigInt values in ${names}.`);
  }
  if (target === "drizzle") {
    add("warning", "Custom column types", unknown, (names) =>
      `Check the TypeScript type set for ${names}.`);
    add("warning", "updatedAt lives in your app", updated, (names) =>
      `Updates made through Drizzle change ${names}. Raw SQL doesn't.`);
    add("warning", "Needs a cuid package", cuid, (names) =>
      `Install @paralleldrive/cuid2 for ${names}. It makes cuid2 ids, which look different from Prisma's cuid().`);
    add("warning", "BigInt breaks JSON", bigint, (names) =>
      `JSON.stringify can't handle the BigInt values in ${names}.`);
    if (all.some(({ column }) => column.references))
      note("warning", [
        "Relations aren't included",
        "Foreign keys are here. To use `db.query` with nested data, also define relations.",
      ]);
  }
  if (target === "sqlalchemy") {
    add("manual", "Column types to replace", unknown, (names) =>
      `Written as Text so the file still loads: ${names}.`);
    add("manual", "cuid() has no Python version built in", cuid, (names) =>
      `Nothing sets ${names} now. Set the id yourself or add a cuid library.`);
    add("warning", "updatedAt lives in your app", updated, (names) =>
      `Updates made through SQLAlchemy change ${names}. Raw SQL doesn't.`);
    if (all.some(({ column }) => column.references))
      note("warning", [
        "relationship() isn't included",
        "Foreign keys are here. Add relationship() where you want to load linked rows.",
      ]);
  }
  if (target === "convex") {
    const kept = all.filter(({ table, column }) => !isReplacedKey(table, column));
    add("manual", "Nothing stops duplicates", kept.filter(({ table, column }) => isSingle(table, column)), (names) =>
      `Convex has no unique rule. Look for an existing row in the same mutation before you save ${names}.`);
    const grouped = schema.tables.filter(
      (table) =>
        table.primaryKey.length > 1 ||
        table.indexes.some((index) => index.unique && index.columns.length > 1)
    );
    if (grouped.length)
      note("manual", [
        "Unique pairs need a check too",
        `These tables had a rule across several columns: ${short(grouped.map((table) => table.name))}.`,
      ]);
    add("manual", "Defaults are gone", kept.filter(({ column }) => column.default), (names) =>
      `Set these when you insert: ${names}.`);
    add("manual", "Deletes don't spread", all.filter(({ column }) => /cascade|set/.test(column.references?.onDelete ?? "")), (names) =>
      `Deleting a row leaves the rows that point to it. Clean up ${names} yourself.`);
    add("warning", "Leave empty fields out", kept.filter(({ column }) => column.nullable), (names) =>
      `These are optional, so leave them out instead of saving null: ${names}.`);
    add("warning", "Times are numbers", all.filter(({ column }) => /^timestamp/.test(column.type.kind)), (names) =>
      `Save milliseconds, as in \`Date.now()\`: ${names}.`);
    add("warning", "Big numbers are BigInt", kept.filter(({ column }) => column.type.kind === "bigint" && !column.references), (names) =>
      `Write them like \`9n\` in ${names}. JSON.stringify can't handle them.`);
    add("warning", "Decimals and dates are text", all.filter(({ column }) => /^(decimal|date|time)$/.test(column.type.kind)), (names) =>
      `Convex has no exact type for ${names}.`);
    add("warning", "No type checks here", unknown, (names) =>
      `Convex accepts any value in ${names}.`);
  }
  if (target === "diesel") {
    add("manual", "Ids to set yourself", [...cuid, ...appUuid], (names) =>
      `Your old ORM made these, and nothing does now: ${names}.`);
    add("manual", "updatedAt won't change by itself", updated, (names) =>
      `Set ${names} on each update, or use a database trigger.`);
    add("manual", "Enums need a Rust type", enums, (names) =>
      `Write one with \`FromSql\` and \`ToSql\`, or use the diesel-derive-enum crate: ${names}.`);
    add("manual", "Custom column types", unknown, (names) =>
      `Check that Diesel has a Rust type for ${names}.`);
    const loose = schema.tables.filter((table) => !table.primaryKey.length);
    if (loose.length)
      note("manual", [
        "Stand-in primary key",
        `The first column is marked as the key in ${short(loose.map((table) => table.name))}. Rows that share a value will be mixed up.`,
      ]);
    const wide = Math.max(0, ...schema.tables.map((table) => table.columns.length));
    const features = [
      uses(/^(timestamp|timestamptz|date|time)$/) && "chrono",
      uses(/^uuid$/) && "uuid",
      uses(/^jsonb?$/) && "serde_json",
      uses(/^decimal$/) && "numeric",
      wide > 32 && `${wide > 64 ? 128 : 64}-column-tables`,
    ].filter(Boolean);
    if (features.length)
      note("warning", ["Turn on Diesel features", `Add these in Cargo.toml: ${features.map((name) => `\`${name}\``).join(", ")}.`]);
  }
  if (target === "postgres") {
    add("manual", "Ids to set yourself", [...cuid, ...appUuid], (names) =>
      `Your ORM makes these, so the database has no default for ${names}.`);
    add("manual", "updatedAt won't change by itself", updated, (names) =>
      `Set ${names} on each update, or add a trigger.`);
  }

  if (target === "queries") {
    add("warning", "Returns private columns", all.filter(({ column }) => PRIVATE.test(column.name)), (names) =>
      `\`SELECT *\` and \`RETURNING *\` include ${names}. Name only the columns you need before you send rows to a browser.`);
  }

  note("warning", DRAWBACK[target]);
  const order = { good: 0, manual: 1, warning: 2 };
  return notes.sort((a, b) => order[a.level] - order[b.level]);
}
