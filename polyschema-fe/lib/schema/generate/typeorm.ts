import { isOnlyKey, isSingle, parentOf, sqlString, withKeys } from "../facts";
import { camel, defaultIndexName, pascal, uniqueNames } from "../naming";
import type { Column, Schema, Table } from "../types";

const quote = (value: string) => JSON.stringify(value);

/** Names the file imports, or that TypeScript already uses. */
const RESERVED = (
  "Entity Column ColumnType Generated Index JoinColumn ManyToOne OneToOne PrimaryColumn " +
  "PrimaryGeneratedColumn Relation UpdateDateColumn Array Boolean Buffer Date Error Function Map " +
  "Number Object Promise Set String Symbol"
).split(" ");

/** Types TypeORM knows by name, beyond the ones handled below. */
const KNOWN = new Set(
  (
    "point line lseg box circle path polygon interval money inet cidr macaddr macaddr8 bit varbit " +
    "tsvector tsquery xml hstore citext int4range int8range numrange tsrange tstzrange daterange " +
    "geometry geography cube ltree"
  ).split(" ")
);

export function generateTypeOrm(source: Schema) {
  const schema = withKeys(source);
  const imports = new Set(["Entity"]);
  const need = (name: string) => {
    imports.add(name);
    return name;
  };
  const nextClass = uniqueNames(RESERVED);
  const className = (name: string) => {
    const base = pascal(name);
    return nextClass(RESERVED.includes(base) ? `${base}Entity` : base);
  };
  const classes = new Map(schema.tables.map((table) => [table.name, className(table.name)]));
  const enums = new Map(schema.enums.map((item) => [item.name, className(item.name)]));
  const fields = new Map(
    schema.tables.map((table) => {
      const next = uniqueNames(["constructor"]);
      const names = new Map(
        table.columns.map((column) => [column.name, next(camel(column.name))])
      );
      return [table.name, { names, next }];
    })
  );

  /** Returns the TypeScript type and the column options. */
  function typeOf(column: Column): [string, string[]] {
    const { kind, args, name } = column.type;
    const precision = args.length ? [`precision: ${args[0]}`] : [];
    switch (kind) {
      case "varchar":
      case "char":
        return ["string", [`type: "${kind}"`, ...(args.length ? [`length: ${args[0]}`] : [])]];
      case "text":
      case "uuid":
      // JavaScript numbers can't hold every value of these two.
      case "bigint":
        return ["string", [`type: "${kind}"`]];
      case "decimal":
        return [
          "string",
          [`type: "numeric"`, ...precision, ...(args.length > 1 ? [`scale: ${args[1]}`] : [])],
        ];
      case "double":
        return ["number", [`type: "double precision"`]];
      case "smallint":
      case "integer":
      case "real":
        return ["number", [`type: "${kind}"`]];
      case "boolean":
        return ["boolean", [`type: "boolean"`]];
      case "timestamp":
      case "timestamptz":
        return ["Date", [`type: "${kind}"`, ...precision]];
      case "date":
      case "time":
        return ["string", [`type: "${kind}"`, ...precision]];
      case "json":
      case "jsonb":
        return ["unknown", [`type: "${kind}"`]];
      case "bytes":
        return ["Buffer", [`type: "bytea"`]];
      case "enum": {
        const type = enums.get(name ?? "");
        return type
          ? [type, [`type: "enum"`, `enum: ${type}`, `enumName: ${quote(name ?? "")}`]]
          : ["string", [`type: "text"`]];
      }
      case "unknown": {
        const type = name ?? "text";
        if (KNOWN.has(type)) return ["unknown", [`type: ${quote(type)}`]];
        need("type ColumnType");
        return ["unknown", [`type: ${quote(type)} as string as ColumnType`]];
      }
    }
  }

  function defaultOf(column: Column) {
    const value = column.default;
    const raw = (sql: string) => `default: () => ${quote(sql)}`;
    switch (value?.kind) {
      case undefined:
      case "autoincrement":
      case "app-cuid":
        return "";
      case "now":
        return raw("now()");
      case "db-uuid":
      case "app-uuid":
        // `@Generated("uuid")` covers real uuid columns.
        return column.type.kind === "uuid" ? "" : raw("gen_random_uuid()");
      case "expression":
        return raw(value.value);
      case "string":
        return column.type.array || !/^(text|varchar|char|uuid|enum)$/.test(column.type.kind)
          ? raw(sqlString(value.value))
          : column.type.kind === "enum" && enums.has(column.type.name ?? "")
            ? raw(sqlString(value.value))
            : `default: ${quote(value.value)}`;
      case "number":
        return /^(smallint|integer|real|double)$/.test(column.type.kind)
          ? `default: ${value.value}`
          : /^\d+$/.test(value.value)
            ? `default: ${quote(value.value)}`
            : raw(value.value);
      case "boolean":
        return `default: ${value.value}`;
    }
  }

  function property(table: Table, column: Column) {
    const field = fields.get(table.name)!.names.get(column.name)!;
    const [type, options] = typeOf(column);
    const isKey = table.primaryKey.includes(column.name);
    const counts = column.default?.kind === "autoincrement";
    const isUuid = column.type.kind === "uuid" && /uuid$/.test(column.default?.kind ?? "");
    const named = field === column.name ? [] : [`name: ${quote(column.name)}`];
    const typed = `  ${field}!: ${column.type.array ? `${type}[]` : type}${column.nullable && !isKey ? " | null" : ""};`;
    if (isOnlyKey(table, column) && isUuid)
      return `  @${need("PrimaryGeneratedColumn")}("uuid"${named.length ? `, { ${named} }` : ""})\n${typed}`;
    if (isOnlyKey(table, column) && counts)
      return `  @${need("PrimaryGeneratedColumn")}({ ${[...named, ...options].join(", ")} })\n${typed}`;
    const all = [
      ...named,
      ...options,
      column.type.array && "array: true",
      column.nullable && !isKey && "nullable: true",
      column.unique && "unique: true",
      defaultOf(column),
    ].filter(Boolean);
    const dated = column.updatedAt && /^timestamp|^date$/.test(column.type.kind);
    const decorator = need(isKey ? "PrimaryColumn" : dated ? "UpdateDateColumn" : "Column");
    return [
      ...(counts || isUuid
        ? [`  @${need("Generated")}("${isUuid ? "uuid" : "increment"}")`]
        : []),
      `  @${decorator}({ ${all.join(", ")} })`,
      typed,
    ].join("\n");
  }

  function relation(table: Table, column: Column) {
    const { references } = column;
    const parent = parentOf(schema, column);
    if (!references || !parent) return [];
    const { names, next } = fields.get(table.name)!;
    const field = names.get(column.name)!;
    const base = field.replace(/Id$/, "");
    const name = next(base === field ? `${field}Ref` : base);
    const target = classes.get(parent.name)!;
    const options = [
      references.onDelete !== "no action" && `onDelete: ${quote(references.onDelete.toUpperCase())}`,
      references.onUpdate !== "no action" && `onUpdate: ${quote(references.onUpdate.toUpperCase())}`,
    ].filter(Boolean);
    const join = [`name: ${quote(column.name)}`];
    if (parent.primaryKey.join() !== references.column)
      join.push(
        `referencedColumnName: ${quote(fields.get(parent.name)!.names.get(references.column) ?? camel(references.column))}`
      );
    // Relation<> stops two classes that point at each other from loading in a loop.
    return [
      `  @${need(isSingle(table, column) ? "OneToOne" : "ManyToOne")}(() => ${target}${options.length ? `, { ${options.join(", ")} }` : ""})\n` +
        `  @${need("JoinColumn")}({ ${join.join(", ")} })\n` +
        `  ${name}${column.nullable ? "" : "!"}: ${(need("type Relation"), "Relation")}<${target}>${column.nullable ? " | null = null" : ""};`,
    ];
  }

  const enumBlocks = schema.enums.map((item) => {
    const next = uniqueNames();
    return `export enum ${enums.get(item.name)} {\n${item.values.map((value) => `  ${next(pascal(value))} = ${quote(value)},`).join("\n")}\n}`;
  });
  const blocks = schema.tables.map((table) => {
    const { names } = fields.get(table.name)!;
    const indexes = table.indexes.map(
      (index) =>
        `@${need("Index")}(${quote(index.name ?? defaultIndexName(table.name, index))}, [${index.columns.map((column) => quote(names.get(column) ?? camel(column))).join(", ")}]${index.unique ? ", { unique: true }" : ""})\n`
    );
    const members = [
      ...table.columns.map((column) => property(table, column)),
      ...table.columns.flatMap((column) => relation(table, column)),
    ];
    return `@Entity({ name: ${quote(table.name)} })\n${indexes.join("")}export class ${classes.get(table.name)} {\n${members.join("\n\n")}\n}`;
  });
  const names = [...imports].sort((a, b) =>
    a.replace("type ", "") < b.replace("type ", "") ? -1 : 1
  );
  return `${[`import {\n${names.map((name) => `  ${name},`).join("\n")}\n} from "typeorm";`, ...enumBlocks, ...blocks].join("\n\n")}\n`;
}
