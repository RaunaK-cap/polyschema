import { camel, defaultIndexName, pascal, uniqueNames } from "../naming";
import type { Column, ReferentialAction, Schema, Table } from "../types";

const ACTIONS: Record<ReferentialAction, string> = {
  cascade: "Cascade",
  restrict: "Restrict",
  "set null": "SetNull",
  "set default": "SetDefault",
  "no action": "NoAction",
};

const quote = (value: string) => JSON.stringify(value);

function typeOf(column: Column, enums: Map<string, string>): [string, string?] {
  const { kind, args, name } = column.type;
  const sized = (native: string) =>
    args.length ? `@db.${native}(${args.join(", ")})` : `@db.${native}`;
  switch (kind) {
    case "text":
      return ["String"];
    case "varchar":
      return ["String", sized("VarChar")];
    case "char":
      return ["String", sized("Char")];
    case "uuid":
      return ["String", "@db.Uuid"];
    case "smallint":
      return ["Int", "@db.SmallInt"];
    case "integer":
      return ["Int"];
    case "bigint":
      return ["BigInt"];
    case "real":
      return ["Float", "@db.Real"];
    case "double":
      return ["Float"];
    case "decimal":
      return ["Decimal", args.join() === "65,30" ? undefined : sized("Decimal")];
    case "boolean":
      return ["Boolean"];
    case "timestamp":
      return ["DateTime", args[0] === 3 ? undefined : `@db.Timestamp(${args[0] ?? 6})`];
    case "timestamptz":
      return ["DateTime", `@db.Timestamptz(${args[0] ?? 6})`];
    case "date":
      return ["DateTime", "@db.Date"];
    case "time":
      return ["DateTime", `@db.Time(${args[0] ?? 6})`];
    case "json":
      return ["Json", "@db.Json"];
    case "jsonb":
      return ["Json"];
    case "bytes":
      return ["Bytes"];
    case "enum":
      return [enums.get(name ?? "") ?? "String"];
    case "unknown":
      return [`Unsupported(${quote(name ?? "unknown")})`];
  }
}

function defaultOf(column: Column) {
  const value = column.default;
  if (!value) return undefined;
  const generated = (expression: string) =>
    `@default(dbgenerated(${quote(expression)}))`;
  switch (value.kind) {
    case "now":
      return "@default(now())";
    case "autoincrement":
      return "@default(autoincrement())";
    case "app-uuid":
      return "@default(uuid())";
    case "app-cuid":
      return "@default(cuid())";
    case "db-uuid":
      return generated("gen_random_uuid()");
    case "expression":
      return generated(value.value);
    case "string":
      if (column.type.array) return generated(`'${value.value}'`);
      return column.type.kind === "enum"
        ? `@default(${enumValue(value.value)})`
        : `@default(${quote(value.value)})`;
    default:
      return `@default(${value.value})`;
  }
}

/** Prisma enum values must be identifiers, so others are mapped. */
const enumValue = (value: string) =>
  /^[A-Za-z]\w*$/.test(value) ? value : value.replace(/\W+/g, "_").replace(/^(?=[^A-Za-z])/, "V");

export function generatePrisma(schema: Schema) {
  const typeName = uniqueNames();
  const models = new Map(
    schema.tables.map((table) => [table.name, typeName(pascal(table.name))])
  );
  const enums = new Map(
    schema.enums.map((item) => [item.name, typeName(pascal(item.name))])
  );

  const scopes = new Map(
    schema.tables.map((table) => {
      const next = uniqueNames();
      const fields = new Map(
        table.columns.map((column) => [column.name, next(camel(column.name))])
      );
      return [table.name, { next, fields }];
    })
  );
  const relations = new Map<string, string[]>(
    schema.tables.map((table) => [table.name, []])
  );

  // Every foreign key needs a relation field on both models.
  for (const table of schema.tables) {
    for (const column of table.columns) {
      const reference = column.references;
      const parent = reference && scopes.get(reference.table);
      const child = scopes.get(table.name)!;
      if (!reference || !parent) continue;
      const repeated =
        reference.table === table.name ||
        table.columns.some(
          (item) => item !== column && item.references?.table === reference.table
        ) ||
        schema.tables
          .find((item) => item.name === reference.table)!
          .columns.some((item) => item.references?.table === table.name);
      const model = models.get(table.name)!;
      const target = models.get(reference.table)!;
      const field = child.fields.get(column.name)!;
      const name = repeated ? `${quote(`${model}_${field}`)}, ` : "";
      const base = field.replace(/Id$/, "");
      const forward = child.next(base === field ? `${field}Ref` : base);
      const single =
        column.unique ||
        table.primaryKey.join() === column.name ||
        table.indexes.some((index) => index.unique && index.columns.join() === column.name);
      const back = parent.next(
        repeated ? `${camel(table.name)}As${pascal(base)}` : camel(table.name)
      );
      const actions = [
        `onDelete: ${ACTIONS[reference.onDelete]}`,
        `onUpdate: ${ACTIONS[reference.onUpdate]}`,
      ].join(", ");
      relations
        .get(table.name)!
        .push(
          `${forward} ${target}${column.nullable ? "?" : ""} @relation(${name}fields: [${field}], references: [${parent.fields.get(reference.column) ?? camel(reference.column)}], ${actions})`
        );
      relations
        .get(reference.table)!
        .push(
          `${back} ${model}${single ? "?" : "[]"}${repeated ? ` @relation(${quote(`${model}_${field}`)})` : ""}`
        );
    }
  }

  const blocks = [
    `generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}`,
    `datasource db {
  provider = "postgresql"
}`,
  ];

  for (const item of schema.enums) {
    const name = enums.get(item.name)!;
    const lines = item.values.map((value) => {
      const field = enumValue(value);
      return field === value ? `  ${value}` : `  ${field} @map(${quote(value)})`;
    });
    if (name !== item.name) lines.push("", `  @@map(${quote(item.name)})`);
    blocks.push(`enum ${name} {\n${lines.join("\n")}\n}`);
  }

  for (const table of schema.tables)
    blocks.push(model(table, models.get(table.name)!));

  function model(table: Table, name: string) {
    const { fields } = scopes.get(table.name)!;
    const list = (columns: string[]) =>
      columns.map((column) => fields.get(column) ?? camel(column)).join(", ");
    const rows = table.columns.map((column) => {
      const field = fields.get(column.name)!;
      const [type, native] = typeOf(column, enums);
      return [
        field,
        `${type}${column.type.array ? "[]" : column.nullable ? "?" : ""}`,
        [
          table.primaryKey.join() === column.name && "@id",
          column.unique && "@unique",
          defaultOf(column),
          column.updatedAt && "@updatedAt",
          field !== column.name && `@map(${quote(column.name)})`,
          native,
        ]
          .filter(Boolean)
          .join(" "),
      ];
    });
    const width = (index: number) =>
      Math.max(...rows.map((row) => row[index].length));
    const lines = rows.map(([field, type, attributes]) =>
      `  ${field.padEnd(width(0))} ${type.padEnd(width(1))} ${attributes}`.trimEnd()
    );
    const related = relations.get(table.name)!;
    if (related.length) lines.push("", ...related.map((line) => `  ${line}`));

    const attributes: string[] = [];
    if (table.primaryKey.length > 1)
      attributes.push(`@@id([${list(table.primaryKey)}])`);
    for (const index of table.indexes) {
      const mapped =
        index.name && index.name !== defaultIndexName(table.name, index)
          ? `, map: ${quote(index.name)}`
          : "";
      attributes.push(
        `@@${index.unique ? "unique" : "index"}([${list(index.columns)}]${mapped})`
      );
    }
    if (name !== table.name) attributes.push(`@@map(${quote(table.name)})`);
    if (attributes.length)
      lines.push("", ...attributes.map((line) => `  ${line}`));
    return `model ${name} {\n${lines.join("\n")}\n}`;
  }

  return `${blocks.join("\n\n")}\n`;
}
