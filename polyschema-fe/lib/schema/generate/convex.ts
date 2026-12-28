import { isOnlyKey, parentOf } from "../facts";
import { camel, uniqueNames } from "../naming";
import type { Column, Schema, Table } from "../types";

const quote = (value: string) => JSON.stringify(value);

/** Convex gives every document an `_id`, so a generated key isn't needed. */
export const isReplacedKey = (table: Table, column: Column) =>
  isOnlyKey(table, column) &&
  !column.references &&
  (column.name.toLowerCase() === "id" ||
    /^(autoincrement|db-uuid|app-uuid|app-cuid)$/.test(column.default?.kind ?? ""));

export function generateConvex(schema: Schema) {
  const nextTable = uniqueNames();
  const tables = new Map(
    schema.tables.map((table) => [table.name, nextTable(camel(table.name).replace(/^_+/, "t"))])
  );
  const nextEnum = uniqueNames(["v", "default", "defineSchema", "defineTable"]);
  const enums = new Map(
    schema.enums.map((item) => [item.name, nextEnum(camel(`${item.name}_value`))])
  );

  function typeOf(column: Column) {
    const parent = parentOf(schema, column);
    const target = parent?.columns.find((item) => item.name === column.references?.column);
    const { kind, name, array } = column.type;
    if (parent && target && isReplacedKey(parent, target))
      return `v.id(${quote(tables.get(parent.name)!)})`;
    const base =
      kind === "enum" && enums.has(name ?? "")
        ? enums.get(name ?? "")!
        : /^(smallint|integer|real|double|timestamp|timestamptz)$/.test(kind)
          ? "v.number()"
          : kind === "bigint"
            ? "v.int64()"
            : kind === "boolean"
              ? "v.boolean()"
              : kind === "bytes"
                ? "v.bytes()"
                : /^(json|jsonb|unknown)$/.test(kind)
                  ? "v.any()"
                  : "v.string()";
    return array ? `v.array(${base})` : base;
  }

  const blocks = schema.tables.map((table) => {
    const next = uniqueNames();
    const fields = new Map(
      table.columns
        .filter((column) => !isReplacedKey(table, column))
        .map((column) => [column.name, next(camel(column.name).replace(/^_+/, "f"))])
    );
    const lines = table.columns.flatMap((column) => {
      const field = fields.get(column.name);
      if (!field) return [];
      const type = typeOf(column);
      return [`    ${field}: ${column.nullable ? `v.optional(${type})` : type},`];
    });

    // Convex only searches fast through an index, so keys and links each get one.
    const wanted = [
      ...table.indexes.map((index) => index.columns),
      ...(table.primaryKey.length > 1 ? [table.primaryKey] : []),
      ...table.columns
        .filter((column) => column.unique || column.references || isOnlyKey(table, column))
        .map((column) => [column.name]),
    ].filter((columns) => columns.every((column) => fields.has(column)));
    const nextIndex = uniqueNames(["by_id", "by_creation_time"]);
    const indexes = wanted
      .filter(
        (columns, position) =>
          // An index also covers searches on its first fields alone.
          !wanted.some(
            (other, place) =>
              place !== position &&
              columns.every((column, at) => other[at] === column) &&
              (other.length > columns.length || place < position)
          )
      )
      .map((columns) => {
        const names = columns.map((column) => fields.get(column)!);
        return `    .index(${quote(nextIndex(`by_${names.join("_and_")}`.slice(0, 60)))}, [${names.map(quote).join(", ")}])`;
      });
    return `  ${tables.get(table.name)}: defineTable({\n${lines.join("\n")}\n  })${indexes.length ? `\n${indexes.join("\n")}` : ""},`;
  });

  const enumLines = schema.enums.map((item) => {
    const values = item.values.map((value) => `v.literal(${quote(value)})`);
    return `const ${enums.get(item.name)} = ${values.length === 1 ? values[0] : `v.union(\n${values.map((value) => `  ${value},`).join("\n")}\n)`};`;
  });
  return `${[
    `import { defineSchema, defineTable } from "convex/server";\nimport { v } from "convex/values";`,
    ...enumLines,
    `export default defineSchema({\n${blocks.join("\n\n")}\n});`,
  ].join("\n\n")}\n`;
}
