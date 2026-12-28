import { linksTo, withKeys } from "../facts";
import { pascal, snake, uniqueNames } from "../naming";
import type { Column, Schema } from "../types";

const quote = (value: string) => JSON.stringify(value);

/** Rust keywords, plus names that `table!` makes for itself. */
const RESERVED = (
  "abstract as async await become box break const continue crate do dyn else enum extern false final " +
  "fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static " +
  "struct super trait true try type typeof union unsafe unsized use virtual where while yield " +
  "all_columns columns dsl sql_types star table diesel"
).split(" ");

const TYPES = {
  text: "Text",
  varchar: "Varchar",
  char: "Bpchar",
  uuid: "Uuid",
  smallint: "Int2",
  integer: "Int4",
  bigint: "Int8",
  real: "Float4",
  double: "Float8",
  decimal: "Numeric",
  boolean: "Bool",
  timestamp: "Timestamp",
  timestamptz: "Timestamptz",
  date: "Date",
  time: "Time",
  json: "Json",
  jsonb: "Jsonb",
  bytes: "Bytea",
};
/** Postgres types that Diesel has its own name for. */
const EXTRA: Record<string, string> = {
  bit: "Bit",
  cidr: "Cidr",
  citext: "Citext",
  inet: "Inet",
  interval: "Interval",
  macaddr: "MacAddr",
  macaddr8: "MacAddr8",
  money: "Money",
  oid: "Oid",
};
const BUILT_IN = [
  ...Object.values(TYPES),
  ...Object.values(EXTRA),
  ..."Array Nullable Integer Double Float SmallInt BigInt Binary Record Range Multirange".split(" "),
];

export function generateDiesel(source: Schema) {
  const schema = withKeys(source);
  // Enums and types Diesel doesn't know each get a small marker type.
  const nextCustom = uniqueNames(BUILT_IN);
  const customs = new Map<string, string>();
  const custom = (name: string) => {
    if (!customs.has(name)) customs.set(name, nextCustom(pascal(name)));
    return customs.get(name)!;
  };
  const named = ({ kind, name = "text" }: Column["type"]) =>
    (kind === "unknown" && EXTRA[name]) || custom(name);
  schema.enums.forEach((item) => custom(item.name));

  const plain = (name: string) => {
    const base = snake(name);
    return RESERVED.includes(base) ? `${base}_` : base;
  };
  const nextTable = uniqueNames();
  const tables = new Map(schema.tables.map((table) => [table.name, nextTable(plain(table.name))]));
  const fields = new Map(
    schema.tables.map((table) => {
      // A column can't share its table's name.
      const next = uniqueNames([tables.get(table.name)!]);
      return [
        table.name,
        new Map(table.columns.map((column) => [column.name, next(plain(column.name))])),
      ];
    })
  );

  const typeOf = ({ type, nullable }: Column) => {
    const base =
      type.kind === "enum" || type.kind === "unknown" ? named(type) : TYPES[type.kind];
    // Postgres arrays can always hold nulls.
    const full = type.array ? `Array<Nullable<${base}>>` : base;
    return nullable ? `Nullable<${full}>` : full;
  };

  const blocks = schema.tables.map((table) => {
    const name = tables.get(table.name)!;
    const own = fields.get(table.name)!;
    const used = new Set(
      table.columns.flatMap(({ type }) => {
        if (type.kind !== "enum" && type.kind !== "unknown") return [];
        const base = named(type);
        return base === EXTRA[type.name ?? ""] ? [] : [base];
      })
    );
    const lines = table.columns.flatMap((column) => {
      const field = own.get(column.name)!;
      const sized = /^(var)?char$/.test(column.type.kind) && column.type.args.length;
      return [
        ...(sized ? [`#[max_length = ${column.type.args[0]}]`] : []),
        ...(field === column.name ? [] : [`#[sql_name = ${quote(column.name)}]`]),
        `${field} -> ${typeOf(column)},`,
      ];
    });
    return [
      "diesel::table! {",
      ...(used.size
        ? [
            "    use diesel::sql_types::*;",
            ...[...used].sort().map((item) => `    use super::sql_types::${item};`),
            "",
          ]
        : []),
      ...(name === table.name ? [] : [`    #[sql_name = ${quote(table.name)}]`]),
      `    ${name} (${table.primaryKey.map((column) => own.get(column) ?? plain(column)).join(", ")}) {`,
      ...lines.map((line) => `        ${line}`),
      "    }",
      "}",
    ].join("\n");
  });

  // Diesel joins two tables by itself only when there is one obvious way to do it.
  const joins = schema.tables.flatMap((table) =>
    table.columns.flatMap(({ name, references }) => {
      const parent = schema.tables.find((item) => item.name === references?.table);
      if (!references || !parent || parent === table) return [];
      const obvious =
        linksTo(table, parent.name).length === 1 && linksTo(parent, table.name).length === 0;
      if (!obvious || parent.primaryKey.join() !== references.column) return [];
      return [
        `diesel::joinable!(${tables.get(table.name)} -> ${tables.get(parent.name)} (${fields.get(table.name)!.get(name)}));`,
      ];
    })
  );

  const types = [...customs].map(
    ([name, type]) =>
      `    #[derive(diesel::query_builder::QueryId, diesel::sql_types::SqlType)]\n    #[diesel(postgres_type(name = ${quote(name)}))]\n    pub struct ${type};`
  );
  return `${[
    types.length && `pub mod sql_types {\n${types.join("\n\n")}\n}`,
    ...blocks,
    joins.join("\n"),
    tables.size > 1 &&
      `diesel::allow_tables_to_appear_in_same_query!(\n${[...tables.values()].map((name) => `    ${name},`).join("\n")}\n);`,
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
}
