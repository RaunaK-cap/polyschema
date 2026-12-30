import { generateConvex } from "./generate/convex";
import { generateDiesel } from "./generate/diesel";
import { generateDjango } from "./generate/django";
import { generateDrizzle } from "./generate/drizzle";
import { generateGorm } from "./generate/gorm";
import { generatePrisma } from "./generate/prisma";
import { generateSeaOrm } from "./generate/seaorm";
import { generateSql } from "./generate/sql";
import { generateSqlAlchemy } from "./generate/sqlalchemy";
import { generateTypeOrm } from "./generate/typeorm";
import { schemaNotes } from "./notes";
import { parsePrisma } from "./parse/prisma";
import { parseSql } from "./parse/sql";
import { targetNotes } from "./target-notes";
import type { Conversion, Output, ParseResult, Schema, TargetId } from "./types";

type Target = Omit<Output, "code" | "notes"> & {
  generate: (schema: Schema) => string;
};

/** In the order the canvas shows them. Targets of one group stay together. */
export const TARGETS: Target[] = [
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
    target: "typeorm",
    label: "TypeORM",
    group: "TypeScript",
    filename: "entities.ts",
    language: "typescript",
    generate: generateTypeOrm,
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
    target: "django",
    label: "Django",
    group: "Python",
    filename: "models.py",
    language: "python",
    generate: generateDjango,
  },
  {
    target: "diesel",
    label: "Diesel",
    group: "Rust",
    filename: "schema.rs",
    language: "rust",
    generate: generateDiesel,
  },
  {
    target: "seaorm",
    label: "SeaORM",
    group: "Rust",
    filename: "entities.rs",
    language: "rust",
    generate: generateSeaOrm,
  },
  {
    target: "gorm",
    label: "GORM",
    group: "Go",
    filename: "models.go",
    language: "go",
    generate: generateGorm,
  },
  {
    target: "postgres",
    label: "Postgres SQL",
    group: "SQL",
    filename: "schema.sql",
    language: "sql",
    generate: generateSql,
  },
];

type Unread = Exclude<TargetId, "prisma" | "postgres">;

/** How to spot the formats that only the AI can read. */
const UNREAD: [Unread, RegExp][] = [
  ["drizzle", /\b(pg|mysql|sqlite)Table\s*\(/],
  ["typeorm", /\bfrom\s+["']typeorm["']|@PrimaryGeneratedColumn\s*\(/],
  ["convex", /\bdefineTable\s*\(/],
  ["sqlalchemy", /__tablename__|\bmapped_column\s*\(|\bdb\.Column\s*\(/],
  ["django", /\(\s*models\.Model\s*\)/],
  ["diesel", /\btable!\s*\{/],
  ["seaorm", /\bDeriveEntityModel\b/],
  ["gorm", /`[^`\n]*\bgorm:"|\bgorm\.Model\b/],
];

export type Detected = "prisma" | "sql" | Unread | null;

export function detectFormat(text: string): Detected {
  const unread = UNREAD.find(([, pattern]) => pattern.test(text));
  if (unread) return unread[0];
  if (/^\s*model\s+\w+\s*\{/m.test(text)) return "prisma";
  if (/\bcreate\s+(unlogged\s+)?table\s+[^;(]+\(/i.test(text)) return "sql";
  return null;
}

/** Reads a schema with fixed rules, and no AI. */
export const readSchema = (text: string, format: "prisma" | "sql") =>
  format === "prisma" ? parsePrisma(text) : parseSql(text);

/** Everything the canvas shows for one schema. */
export const convert = ({ schema, notes }: ParseResult): Conversion => ({
  schema,
  notes: [...notes, ...schemaNotes(schema)],
  outputs: TARGETS.map(({ generate, ...target }) => ({
    ...target,
    code: generate(schema),
    notes: targetNotes(schema, target.target),
  })),
});
