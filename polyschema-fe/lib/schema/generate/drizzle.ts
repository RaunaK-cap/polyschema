import { camel, defaultIndexName, uniqueNames } from "../naming";
import type { Column, Schema, Table } from "../types";

const quote = (value: string) => JSON.stringify(value);

/** Names the file imports or JavaScript reserves, so no table can take them. */
const RESERVED = (
  "sql createId pgTable pgEnum index uniqueIndex primaryKey text varchar char uuid smallint " +
  "integer bigint real doublePrecision numeric boolean timestamp date time json jsonb customType " +
  "smallserial serial bigserial crypto default class function new delete return case switch export " +
  "import package enum const let var this null true false void with yield static public private " +
  "interface extends super try catch throw typeof if else for while do in instanceof break continue"
).split(" ");

export function generateDrizzle(schema: Schema) {
  const imports = new Set(["pgTable"]);
  let usesSql = false;
  let usesCuid = false;
  const need = (name: string) => {
    imports.add(name);
    return name;
  };
  const sql = (value: string) => {
    usesSql = true;
    return `sql\`${value.replace(/[`\\]|\$\{/g, "\\$&")}\``;
  };

  const next = uniqueNames(RESERVED);
  const identifier = (name: string, suffix: string) => {
    const base = camel(name);
    return next(RESERVED.includes(base) ? base + suffix : base);
  };
  const tables = new Map(
    schema.tables.map((table) => [table.name, identifier(table.name, "Table")])
  );
  const enums = new Map(
    schema.enums.map((item) => [item.name, identifier(`${item.name}_enum`, "")])
  );
  const fieldsOf = (table: Table) => {
    const field = uniqueNames();
    return new Map(table.columns.map((item) => [item.name, field(camel(item.name))]));
  };
  const fields = new Map(schema.tables.map((table) => [table.name, fieldsOf(table)]));

  function typeOf(column: Column) {
    const { kind, args, name } = column.type;
    const call = (builder: string, options?: string) =>
      `${need(builder)}(${[quote(column.name), options].filter(Boolean).join(", ")})`;
    const serial = column.default?.kind === "autoincrement";
    switch (kind) {
      case "varchar":
      case "char":
        return call(kind, args.length ? `{ length: ${args[0]} }` : undefined);
      case "smallint":
        return call(serial ? "smallserial" : "smallint");
      case "integer":
        return call(serial ? "serial" : "integer");
      case "bigint":
        return call(serial ? "bigserial" : "bigint", `{ mode: "bigint" }`);
      case "double":
        return call("doublePrecision");
      case "decimal":
        return call(
          "numeric",
          args.length
            ? `{ precision: ${args[0]}${args[1] === undefined ? "" : `, scale: ${args[1]}`} }`
            : undefined
        );
      case "timestamp":
      case "timestamptz": {
        const options = [
          args.length && `precision: ${args[0]}`,
          kind === "timestamptz" && "withTimezone: true",
        ].filter(Boolean);
        return call("timestamp", options.length ? `{ ${options.join(", ")} }` : undefined);
      }
      case "time":
        return call("time", args.length ? `{ precision: ${args[0]} }` : undefined);
      case "bytes":
        return `${custom("bytea", "Uint8Array")}(${quote(column.name)})`;
      case "enum":
        return `${enums.get(name ?? "")}(${quote(column.name)})`;
      case "unknown":
        return `${custom(name ?? "unknown", "unknown")}(${quote(column.name)})`;
      default:
        return call(kind);
    }
  }

  // Drizzle has no builder for some types, so each gets a small custom one.
  const customs = new Map<string, { name: string; code: string }>();
  function custom(type: string, data: string) {
    const existing = customs.get(type);
    if (existing) return existing.name;
    need("customType");
    const name = next(`${camel(type)}Type`);
    customs.set(type, {
      name,
      code: `const ${name} = customType<{ data: ${data} }>({\n  dataType: () => ${quote(type)},\n});`,
    });
    return name;
  }

  function defaultOf(column: Column) {
    const value = column.default;
    if (!value || value.kind === "autoincrement") return "";
    switch (value.kind) {
      case "now":
        return /^timestamp|^date$|^time$/.test(column.type.kind)
          ? ".defaultNow()"
          : `.default(${sql("now()")})`;
      case "db-uuid":
        return column.type.kind === "uuid"
          ? ".defaultRandom()"
          : `.default(${sql("gen_random_uuid()")})`;
      case "app-uuid":
        return ".$defaultFn(() => crypto.randomUUID())";
      case "app-cuid":
        usesCuid = true;
        return ".$defaultFn(() => createId())";
      case "expression":
        return `.default(${sql(value.value)})`;
      case "string":
        return !column.type.array && /^(text|varchar|char|uuid|enum)$/.test(column.type.kind)
          ? `.default(${quote(value.value)})`
          : `.default(${sql(`'${value.value.replace(/'/g, "''")}'`)})`;
      case "number":
        if (column.type.kind === "decimal") return `.default(${quote(value.value)})`;
        return /^(smallint|integer|real|double)$/.test(column.type.kind)
          ? `.default(${value.value})`
          : `.default(${sql(value.value)})`;
      case "boolean":
        return `.default(${value.value})`;
    }
  }

  const seen = new Set<string>();
  const blocks = schema.tables.map((table) => {
    const own = fields.get(table.name)!;
    const lines = table.columns.map((column) => {
      const isKey = table.primaryKey.join() === column.name;
      let code = typeOf(column);
      if (column.type.array) code += ".array()";
      if (isKey) code += ".primaryKey()";
      else if (!column.nullable) code += ".notNull()";
      if (column.unique) code += ".unique()";
      code += defaultOf(column);
      if (column.updatedAt)
        code += /^timestamp/.test(column.type.kind) ? ".$onUpdate(() => new Date())" : "";
      const reference = column.references;
      const target = reference && tables.get(reference.table);
      if (reference && target) {
        // A table that isn't declared yet needs a return type, or inference loops.
        const annotated = !seen.has(reference.table);
        if (annotated) need("type AnyPgColumn");
        const actions = [
          reference.onDelete !== "no action" && `onDelete: ${quote(reference.onDelete)}`,
          reference.onUpdate !== "no action" && `onUpdate: ${quote(reference.onUpdate)}`,
        ].filter(Boolean);
        const field =
          fields.get(reference.table)!.get(reference.column) ?? camel(reference.column);
        code += `.references(()${annotated ? ": AnyPgColumn" : ""} => ${target}.${field}${actions.length ? `, { ${actions.join(", ")} }` : ""})`;
      }
      return `  ${own.get(column.name)}: ${code},`;
    });
    seen.add(table.name);

    const list = (columns: string[]) =>
      columns.map((column) => `t.${own.get(column) ?? camel(column)}`).join(", ");
    const extras = table.indexes.map(
      (index) =>
        `  ${need(index.unique ? "uniqueIndex" : "index")}(${quote(index.name ?? defaultIndexName(table.name, index))}).on(${list(index.columns)}),`
    );
    if (table.primaryKey.length > 1)
      extras.unshift(`  ${need("primaryKey")}({ columns: [${list(table.primaryKey)}] }),`);
    return `export const ${tables.get(table.name)} = pgTable(${quote(table.name)}, {\n${lines.join("\n")}\n}${extras.length ? `, (t) => [\n${extras.join("\n")}\n]` : ""});`;
  });

  const enumBlocks = schema.enums.map(
    (item) =>
      `export const ${enums.get(item.name)} = ${need("pgEnum")}(${quote(item.name)}, [${item.values.map(quote).join(", ")}]);`
  );
  const header = [
    usesCuid && `import { createId } from "@paralleldrive/cuid2";`,
    usesSql && `import { sql } from "drizzle-orm";`,
    `import {\n${[...imports].sort().map((name) => `  ${name},`).join("\n")}\n} from "drizzle-orm/pg-core";`,
  ]
    .filter(Boolean)
    .join("\n");

  return `${[header, ...[...customs.values()].map((item) => item.code), ...enumBlocks, ...blocks].join("\n\n")}\n`;
}
