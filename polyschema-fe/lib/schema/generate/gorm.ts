import { isOnlyKey, parentOf, sqlString } from "../facts";
import { defaultIndexName, pascal, uniqueNames, words } from "../naming";
import type { Column, Schema, Table } from "../types";
import { sqlDefault, sqlType } from "./sql";

/** Go writes these in capitals. */
const INITIALS = new Set("api html http id ip json sku sql url uuid".split(" "));

const goName = (name: string) =>
  pascal(
    words(name)
      .map((word) => (INITIALS.has(word.toLowerCase()) ? word.toLowerCase() : word))
      .join("_")
  ).replace(/[A-Z][a-z]+/g, (word) => (INITIALS.has(word.toLowerCase()) ? word.toUpperCase() : word));

/** Pads the columns the way gofmt does. */
function align(rows: string[][]) {
  const widths = rows[0].map((_, at) => Math.max(...rows.map((row) => row[at].length)));
  return rows
    .map((row) => `\t${row.map((cell, at) => cell.padEnd(widths[at])).join(" ").trimEnd()}`)
    .join("\n");
}

export function generateGorm(schema: Schema) {
  const imports = new Set<string>();
  const need = (path: string, name: string) => {
    imports.add(path);
    return name;
  };
  const nextType = uniqueNames();
  const structs = new Map(
    schema.tables.map((table) => [table.name, nextType(goName(table.name))])
  );
  const enums = new Map(schema.enums.map((item) => [item.name, nextType(goName(item.name))]));
  const fields = new Map(
    schema.tables.map((table) => {
      const next = uniqueNames(["TableName"]);
      const names = new Map(table.columns.map((column) => [column.name, next(goName(column.name))]));
      return [table.name, { names, next }];
    })
  );

  function goType(column: Column) {
    const { kind, name, array } = column.type;
    if (array) {
      const list = /^(smallint|integer|bigint)$/.test(kind)
        ? "Int64Array"
        : kind === "boolean"
          ? "BoolArray"
          : /^(real|double)$/.test(kind)
            ? "Float64Array"
            : "StringArray";
      return need("github.com/lib/pq", `pq.${list}`);
    }
    // These two can already hold nothing, so they need no pointer.
    if (kind === "bytes") return "[]byte";
    if (/^jsonb?$/.test(kind)) return need("gorm.io/datatypes", "datatypes.JSON");
    const base =
      kind === "uuid"
        ? need("github.com/google/uuid", "uuid.UUID")
        : kind === "smallint"
          ? "int16"
          : kind === "integer"
            ? "int32"
            : kind === "bigint"
              ? "int64"
              : kind === "real"
                ? "float32"
                : kind === "double"
                  ? "float64"
                  : kind === "decimal"
                    ? need("github.com/shopspring/decimal", "decimal.Decimal")
                    : kind === "boolean"
                      ? "bool"
                      : /^timestamp|^date$/.test(kind)
                        ? need("time", "time.Time")
                        : kind === "enum"
                          ? (enums.get(name ?? "") ?? "string")
                          : "string";
    return column.nullable ? `*${base}` : base;
  }

  /** GORM splits a tag on semicolons, and Go reads it as a quoted string. */
  const escape = (value: string) =>
    value.replace(/;/g, "\\;").replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  function defaultOf(column: Column) {
    const value = column.default;
    if (value?.kind === "app-uuid") return "gen_random_uuid()";
    if (value?.kind === "string") {
      const isText = /^(text|varchar|char|enum|unknown|time)$/.test(column.type.kind);
      // GORM trims quote marks from the ends, unless it sees brackets.
      if (/^['"]|['"]$/.test(value.value)) return `(${sqlString(value.value)})`;
      // It quotes plain text itself.
      return isText && !column.type.array && value.value && !/[()]/.test(value.value)
        ? value.value
        : sqlString(value.value);
    }
    return sqlDefault(column);
  }

  function rows(table: Table) {
    const { names, next } = fields.get(table.name)!;
    const nextIndex = table.indexes.map((index) => index.name ?? defaultIndexName(table.name, index));
    const plain = table.columns.map((column) => {
      const isKey = table.primaryKey.includes(column.name);
      const auto = column.default?.kind === "autoincrement";
      const fallback = defaultOf(column);
      const tag = [
        `column:${column.name}`,
        `type:${sqlType(column)}`,
        isKey && "primaryKey",
        // GORM would otherwise make any whole-number key count up.
        auto
          ? "autoIncrement"
          : isKey && /^(smallint|integer|bigint)$/.test(column.type.kind) && "autoIncrement:false",
        !isKey && !column.nullable && "not null",
        column.unique && !isOnlyKey(table, column) && "unique",
        fallback && !fallback.includes("`") && `default:${fallback}`,
        column.updatedAt && "autoUpdateTime",
        ...table.indexes.flatMap((index, at) => {
          const place = index.columns.indexOf(column.name);
          return place < 0
            ? []
            : [`${index.unique ? "uniqueIndex" : "index"}:${nextIndex[at]},priority:${place + 1}`];
        }),
      ].filter((part): part is string => Boolean(part));
      return [
        names.get(column.name)!,
        goType(column),
        `\`gorm:"${tag.map(escape).join(";")}"\``,
      ];
    });
    const links = table.columns.flatMap((column) => {
      const { references } = column;
      const parent = parentOf(schema, column);
      if (!references || !parent) return [];
      const field = names.get(column.name)!;
      const base = field.replace(/ID$/, "");
      const rules = [
        references.onDelete !== "no action" && `OnDelete:${references.onDelete.toUpperCase()}`,
        references.onUpdate !== "no action" && `OnUpdate:${references.onUpdate.toUpperCase()}`,
      ].filter(Boolean);
      const target = fields.get(parent.name)!.names.get(references.column);
      return [
        [
          next(!base || base === field ? `${field}Ref` : base),
          `*${structs.get(parent.name)}`,
          `\`gorm:"foreignKey:${field};references:${target ?? goName(references.column)}${rules.length ? `;constraint:${rules.join(",")}` : ""}"\``,
        ],
      ];
    });
    return [align(plain), ...(links.length ? [align(links)] : [])].join("\n\n");
  }

  const enumBlocks = schema.enums.map((item) => {
    const type = enums.get(item.name)!;
    const lines = item.values.map((value) => [
      nextType(`${type}${goName(value.toLowerCase())}`),
      type,
      `= ${JSON.stringify(value)}`,
    ]);
    return `type ${type} string\n\nconst (\n${align(lines)}\n)`;
  });
  const blocks = schema.tables.map((table) => {
    const name = structs.get(table.name)!;
    return `type ${name} struct {\n${rows(table)}\n}\n\nfunc (${name}) TableName() string { return ${JSON.stringify(table.name)} }`;
  });

  const paths = [...imports].sort();
  const groups = [paths.filter((path) => !path.includes(".")), paths.filter((path) => path.includes("."))]
    .filter((group) => group.length)
    .map((group) => group.map((path) => `\t${JSON.stringify(path)}`).join("\n"));
  return `${[
    "package models",
    groups.length && `import (\n${groups.join("\n\n")}\n)`,
    ...enumBlocks,
    ...blocks,
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
}
