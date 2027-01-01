import { generateConvex } from "./generate/convex";
import { generateDiesel } from "./generate/diesel";
import { generateDrizzle } from "./generate/drizzle";
import { generatePrisma } from "./generate/prisma";
import { generateQueries } from "./generate/queries";
import { generateSql } from "./generate/sql";
import { generateSqlAlchemy } from "./generate/sqlalchemy";
import { schemaNotes } from "./notes";
import { parsePrisma } from "./parse/prisma";
import { parseSql } from "./parse/sql";
import { targetNotes } from "./target-notes";
import type { Conversion, Output, ParseResult, Schema } from "./types";

type Target = Omit<Output, "code" | "notes" | "writing"> & {
  /** Used for the example, and when the AI couldn't write the file. */
  generate: (schema: Schema) => string;
};

/** In the order the canvas shows them. Targets of one group stay together. */
export const TARGETS: Target[] = [
  {
    target: "postgres",
    label: "Raw SQL",
    group: "Postgres",
    filename: "schema.sql",
    language: "sql",
    generate: generateSql,
  },
  {
    target: "queries",
    label: "SQL queries",
    group: "Postgres",
    filename: "queries.sql",
    language: "sql",
    generate: generateQueries,
  },
  {
    target: "prisma",
    label: "Prisma",
    group: "TypeScript",
    filename: "schema.prisma",
    language: "prisma",
    generate: generatePrisma,
  },
  {
    target: "drizzle",
    label: "Drizzle",
    group: "TypeScript",
    filename: "schema.ts",
    language: "typescript",
    generate: generateDrizzle,
  },
  {
    target: "convex",
    label: "Convex",
    group: "TypeScript",
    filename: "convex/schema.ts",
    language: "typescript",
    generate: generateConvex,
  },
  {
    target: "sqlalchemy",
    label: "SQLAlchemy",
    group: "Python",
    filename: "models.py",
    language: "python",
    generate: generateSqlAlchemy,
  },
  {
    target: "diesel",
    label: "Diesel",
    group: "Rust",
    filename: "schema.rs",
    language: "rust",
    generate: generateDiesel,
  },
];

/** How to spot the formats that only the AI can read. It can read more than we write. */
const AI_ONLY = [
  /\b(pg|mysql|sqlite)Table\s*\(/, // Drizzle
  /\bfrom\s+["']typeorm["']|@PrimaryGeneratedColumn\s*\(/,
  /\bdefineTable\s*\(/, // Convex
  /__tablename__|\bmapped_column\s*\(|\bdb\.Column\s*\(/, // SQLAlchemy
  /\(\s*models\.Model\s*\)/, // Django
  /\btable!\s*\{/, // Diesel
  /\bDeriveEntityModel\b/, // SeaORM
  /`[^`\n]*\bgorm:"|\bgorm\.Model\b/,
];

export function detectFormat(text: string): "prisma" | "sql" | "other" | null {
  if (AI_ONLY.some((pattern) => pattern.test(text))) return "other";
  if (/^\s*model\s+\w+\s*\{/m.test(text)) return "prisma";
  if (/\bcreate\s+(unlogged\s+)?table\s+[^;(]+\(/i.test(text)) return "sql";
  return null;
}

/** Reads a schema with fixed rules, and no AI. */
export const readSchema = (text: string, format: "prisma" | "sql") =>
  format === "prisma" ? parsePrisma(text) : parseSql(text);

/** Everything the canvas shows for one schema. Files the AI wrote come first. */
export const convert = (
  { schema, notes, files }: ParseResult,
  writing = false
): Conversion => ({
  schema,
  notes: [...notes, ...schemaNotes(schema)],
  outputs: TARGETS.map(({ generate, ...target }) => {
    const file = files?.find((item) => item.target === target.target);
    return {
      ...target,
      code: file?.code ?? generate(schema),
      notes: file?.notes ?? targetNotes(schema, target.target),
      writing: writing && !!files && !file,
    };
  }),
});
