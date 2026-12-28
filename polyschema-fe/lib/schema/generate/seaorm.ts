import { isSingle, linksTo, parentOf, withKeys } from "../facts";
import { pascal, snake, uniqueNames } from "../naming";
import type { Column, ReferentialAction, Schema, Table } from "../types";

const quote = (value: string) => JSON.stringify(value);

const KEYWORDS = new Set(
  (
    "abstract as async await become box break const continue do dyn else enum extern false final fn " +
    "for gen if impl in let loop macro match mod move mut override priv pub ref return static struct " +
    "trait true try type typeof unsafe unsized use virtual where while yield"
  ).split(" ")
);
/** These can't be used as names, even with `r#`. */
const NEVER = new Set(["self", "super", "crate"]);

const ident = (name: string) => {
  const base = snake(name);
  if (NEVER.has(base)) return `${base}_value`;
  return KEYWORDS.has(base) ? `r#${base}` : base;
};
/** SeaORM names a column's variant after its field. */
const variantOf = (field: string) => pascal(field.replace(/^r#/, ""));

const ACTIONS: Record<ReferentialAction, string> = {
  cascade: "Cascade",
  restrict: "Restrict",
  "set null": "SetNull",
  "set default": "SetDefault",
  "no action": "NoAction",
};

export function generateSeaOrm(source: Schema) {
  const schema = withKeys(source);
  const nextEnum = uniqueNames();
  const enums = new Map(schema.enums.map((item) => [item.name, nextEnum(pascal(item.name))]));
  const nextModule = uniqueNames(["sea_orm", "std", "core"]);
  const modules = new Map(schema.tables.map((table) => [table.name, nextModule(ident(table.name))]));
  const fields = new Map(
    schema.tables.map((table) => {
      const next = uniqueNames();
      return [
        table.name,
        new Map(table.columns.map((column) => [column.name, next(ident(column.name))])),
      ];
    })
  );

  /** Returns the Rust type, and the column type when Rust's alone isn't exact. */
  function typeOf({ type }: Column): [string, string?] {
    const { kind, args, name } = type;
    switch (kind) {
      case "text":
        return ["String", "Text"];
      case "varchar":
        return ["String", args.length ? `String(StringLen::N(${args[0]}))` : undefined];
      case "char":
        return ["String", `Char(${args.length ? `Some(${args[0]})` : "None"})`];
      case "uuid":
        return ["Uuid"];
      case "smallint":
        return ["i16"];
      case "integer":
        return ["i32"];
      case "bigint":
        return ["i64"];
      case "real":
        return ["f32"];
      case "double":
        return ["f64"];
      case "decimal":
        return ["Decimal", args.length ? `Decimal(Some((${args[0]}, ${args[1] ?? 0})))` : undefined];
      case "boolean":
        return ["bool"];
      case "timestamp":
        return ["DateTime"];
      case "timestamptz":
        return ["DateTimeWithTimeZone"];
      case "date":
        return ["Date"];
      case "time":
        return ["Time"];
      case "json":
        return ["Json", "Json"];
      case "jsonb":
        return ["Json", "JsonBinary"];
      case "bytes":
        return ["Vec<u8>"];
      case "enum":
        return enums.has(name ?? "") ? [`super::${enums.get(name ?? "")}`] : ["String", "Text"];
      case "unknown":
        return ["String", `custom(${quote(name ?? "text")})`];
    }
  }

  function defaultOf({ default: value, type }: Column) {
    const expression = (sql: string) => `default_expr = ${quote(`Expr::cust(${quote(sql)})`)}`;
    switch (value?.kind) {
      case "now":
        return `default_expr = "Expr::current_timestamp()"`;
      case "db-uuid":
        return expression("gen_random_uuid()");
      case "expression":
        return expression(value.value);
      case "string":
        return /^(text|varchar|char|enum)$/.test(type.kind) && !type.array
          ? `default_value = ${quote(value.value)}`
          : expression(`'${value.value.replace(/'/g, "''")}'`);
      case "number":
        return /^\d{1,9}$/.test(value.value)
          ? `default_value = ${value.value}`
          : expression(value.value);
      case "boolean":
        return `default_value = ${value.value}`;
      default:
        return "";
    }
  }

  function field(table: Table, column: Column) {
    const name = fields.get(table.name)!.get(column.name)!;
    const [rust, exact] = typeOf(column);
    const isKey = table.primaryKey.includes(column.name);
    const optional = column.nullable && !isKey;
    const custom = column.type.kind === "unknown" && !column.type.array;
    const attributes = [
      isKey && "primary_key",
      isKey && column.default?.kind !== "autoincrement" && "auto_increment = false",
      name.replace(/^r#/, "") !== column.name && `column_name = ${quote(column.name)}`,
      exact && !column.type.array && `column_type = ${quote(exact)}`,
      custom && `select_as = "text"`,
      custom && `save_as = ${quote(column.type.name ?? "text")}`,
      optional && exact && !column.type.array && "nullable",
      column.unique && "unique",
      defaultOf(column),
    ].filter(Boolean);
    const full = column.type.array ? `Vec<${rust}>` : rust;
    return [
      ...(attributes.length ? [`        #[sea_orm(${attributes.join(", ")})]`] : []),
      `        pub ${name}: ${optional ? `Option<${full}>` : full},`,
    ].join("\n");
  }

  const enumBlocks = schema.enums.map((item) => {
    const next = uniqueNames(["Self"]);
    const variants = item.values.map(
      (value) => `    #[sea_orm(string_value = ${quote(value)})]\n    ${next(pascal(value))},`
    );
    return [
      "#[derive(Debug, Clone, PartialEq, Eq, EnumIter, DeriveActiveEnum)]",
      `#[sea_orm(rs_type = "String", db_type = "Enum", enum_name = ${quote(item.name)})]`,
      `pub enum ${enums.get(item.name)} {`,
      ...variants,
      "}",
    ].join("\n");
  });

  const blocks = schema.tables.map((table) => {
    const own = fields.get(table.name)!;
    const next = uniqueNames();
    const relations: string[] = [];
    const related: string[] = [];
    const relate = (target: string, variant: string) =>
      related.push(
        `    impl Related<super::${target}::Entity> for Entity {\n        fn to() -> RelationDef {\n            Relation::${variant}.def()\n        }\n    }`
      );

    for (const column of table.columns) {
      const { references } = column;
      const parent = parentOf(schema, column);
      if (!references || !parent) continue;
      const target = modules.get(parent.name)!;
      const variant = next(pascal(column.name.replace(/_?id$/i, "") || parent.name));
      const actions = [
        references.onDelete !== "no action" && `on_delete = ${quote(ACTIONS[references.onDelete])}`,
        references.onUpdate !== "no action" && `on_update = ${quote(ACTIONS[references.onUpdate])}`,
      ].filter(Boolean);
      const lines = [
        `belongs_to = ${quote(parent === table ? "Entity" : `super::${target}::Entity`)}`,
        `from = ${quote(`Column::${variantOf(own.get(column.name)!)}`)}`,
        `to = ${quote(`${parent === table ? "" : `super::${target}::`}Column::${variantOf(fields.get(parent.name)!.get(references.column) ?? ident(references.column))}`)}`,
        ...actions,
      ];
      relations.push(
        `        #[sea_orm(\n${lines.map((line) => `            ${line}`).join(",\n")}\n        )]\n        ${variant},`
      );
      if (parent !== table && linksTo(table, parent.name).length === 1) relate(target, variant);
    }
    // The other side, when there is only one way to read it.
    for (const child of schema.tables) {
      const links = linksTo(child, table.name);
      if (child === table || links.length !== 1 || linksTo(table, child.name).length) continue;
      const target = modules.get(child.name)!;
      const variant = next(pascal(child.name));
      relations.push(
        `        #[sea_orm(${isSingle(child, links[0]) ? "has_one" : "has_many"} = ${quote(`super::${target}::Entity`)})]\n        ${variant},`
      );
      relate(target, variant);
    }

    return [
      `pub mod ${modules.get(table.name)} {`,
      "    use sea_orm::entity::prelude::*;",
      "",
      "    #[derive(Clone, Debug, PartialEq, DeriveEntityModel)]",
      `    #[sea_orm(table_name = ${quote(table.name)})]`,
      "    pub struct Model {",
      ...table.columns.map((column) => field(table, column)),
      "    }",
      "",
      "    #[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]",
      relations.length ? `    pub enum Relation {\n${relations.join("\n")}\n    }` : "    pub enum Relation {}",
      "",
      ...related.flatMap((block) => [block, ""]),
      "    impl ActiveModelBehavior for ActiveModel {}",
      "}",
    ].join("\n");
  });

  return `${[
    ...(enumBlocks.length ? ["use sea_orm::entity::prelude::*;"] : []),
    ...enumBlocks,
    ...blocks,
  ].join("\n\n")}\n`;
}
