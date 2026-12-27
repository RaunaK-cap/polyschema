import { generateDrizzle } from "./generate/drizzle";
import { generatePrisma } from "./generate/prisma";
import { generateSqlAlchemy } from "./generate/sqlalchemy";
import { schemaNotes, targetNotes } from "./notes";
import { parsePrisma } from "./parse/prisma";
import { parseSql } from "./parse/sql";
import type { Conversion, Output, Schema, TargetId } from "./types";

type Target = Omit<Output, "code" | "notes"> & {
  generate: (schema: Schema) => string;
};

export const TARGETS: Target[] = [
  {
    target: "prisma",
    label: "Prisma",
    filename: "schema.prisma",
    language: "prisma",
    generate: generatePrisma,
  },
  {
    target: "drizzle",
    label: "Drizzle",
    filename: "schema.ts",
    language: "typescript",
    generate: generateDrizzle,
  },
  {
    target: "sqlalchemy",
    label: "SQLAlchemy",
    filename: "models.py",
    language: "python",
    generate: generateSqlAlchemy,
  },
];

export type Detected = "prisma" | "sql" | "drizzle" | "sqlalchemy" | null;

export function detectFormat(text: string): Detected {
  if (/\bpgTable\s*\(|\b(mysql|sqlite)Table\s*\(/.test(text)) return "drizzle";
  if (/__tablename__|\bmapped_column\s*\(|\bdb\.Column\s*\(/.test(text)) return "sqlalchemy";
  if (/^\s*model\s+\w+\s*\{/m.test(text)) return "prisma";
  if (/\bcreate\s+(unlogged\s+)?table\s+[^;(]+\(/i.test(text)) return "sql";
  return null;
}

export function convert(text: string, format: "prisma" | "sql"): Conversion {
  const { schema, notes } = format === "prisma" ? parsePrisma(text) : parseSql(text);
  return {
    schema,
    notes: [...notes, ...schemaNotes(schema)],
    outputs: TARGETS.map(({ generate, ...target }) => ({
      ...target,
      code: generate(schema),
      notes: targetNotes(schema, target.target as TargetId),
    })),
  };
}
