import type {
  Column,
  ColumnDefault,
  ColumnKind,
  Note,
  ParseResult,
  ReferentialAction,
  Table,
} from "../types";

const SCALARS: Record<string, [ColumnKind, number[]]> = {
  String: ["text", []],
  Int: ["integer", []],
  BigInt: ["bigint", []],
  Float: ["double", []],
  Decimal: ["decimal", [65, 30]],
  Boolean: ["boolean", []],
  DateTime: ["timestamp", [3]],
  Json: ["jsonb", []],
  Bytes: ["bytes", []],
};

const NATIVE: Record<string, ColumnKind> = {
  Text: "text",
  VarChar: "varchar",
  Char: "char",
  Uuid: "uuid",
  SmallInt: "smallint",
  Integer: "integer",
  BigInt: "bigint",
  Real: "real",
  DoublePrecision: "double",
  Decimal: "decimal",
  Boolean: "boolean",
  Timestamp: "timestamp",
  Timestamptz: "timestamptz",
  Date: "date",
  Time: "time",
  Json: "json",
  JsonB: "jsonb",
  ByteA: "bytes",
};

const ACTIONS: Record<string, ReferentialAction> = {
  Cascade: "cascade",
  Restrict: "restrict",
  SetNull: "set null",
  SetDefault: "set default",
  NoAction: "no action",
};

type Attribute = { name: string; args: string };

/** Removes // comments, leaving any inside strings. */
function stripComments(source: string) {
  return source.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*/g, (match) =>
    match.startsWith("//") ? "" : match
  );
}

/** Reads `@name(args)` and `@@name(args)`, matching nested brackets. */
function readAttributes(text: string): Attribute[] {
  const attributes: Attribute[] = [];
  const pattern = /@@?([\w.]+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    let end = pattern.lastIndex;
    let args = "";
    if (text[end] === "(") {
      let depth = 0;
      let quoted = false;
      const start = end + 1;
      for (; end < text.length; end++) {
        const char = text[end];
        if (char === "\\" && quoted) end++;
        else if (char === '"') quoted = !quoted;
        else if (!quoted && char === "(") depth++;
        else if (!quoted && char === ")" && --depth === 0) break;
      }
      args = text.slice(start, end);
      pattern.lastIndex = end + 1;
    }
    attributes.push({ name: match[1], args });
  }
  return attributes;
}

const readString = (text?: string) =>
  text?.match(/"((?:\\.|[^"\\])*)"/)?.[1].replace(/\\(.)/g, "$1");

function readList(args: string, key?: string) {
  const list = key
    ? args.match(new RegExp(`${key}\\s*:\\s*\\[([^\\]]*)\\]`))?.[1]
    : args.match(/\[([^\]]*)\]/)?.[1];
  return (list ?? "")
    .split(",")
    .map((item) => item.trim().replace(/\(.*$/, ""))
    .filter(Boolean);
}

function readDefault(args: string, isEnum: boolean): ColumnDefault | undefined {
  const value = args.trim();
  if (/^now\(/.test(value)) return { kind: "now" };
  if (/^autoincrement\(/.test(value)) return { kind: "autoincrement" };
  if (/^uuid\(/.test(value)) return { kind: "app-uuid" };
  if (/^cuid\(/.test(value)) return { kind: "app-cuid" };
  if (/^dbgenerated\(/.test(value)) {
    const expression = readString(value) ?? "";
    if (!expression) return undefined;
    return /^(gen_random_uuid|uuid_generate_v4)\(\)$/.test(expression)
      ? { kind: "db-uuid" }
      : { kind: "expression", value: expression };
  }
  if (value === "[]") return { kind: "expression", value: "'{}'" };
  if (value.startsWith('"'))
    return { kind: "string", value: readString(value) ?? "" };
  if (/^(true|false)$/.test(value)) return { kind: "boolean", value };
  if (/^-?\d+(\.\d+)?$/.test(value)) return { kind: "number", value };
  return isEnum ? { kind: "string", value } : undefined;
}

export function parsePrisma(source: string): ParseResult {
  const notes: Note[] = [];
  const text = stripComments(source);
  const blocks = [
    ...text.matchAll(/^\s*(model|enum|view|type)\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm),
  ].map(([, kind, name, body]) => ({
    kind,
    name,
    lines: body
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  }));

  for (const block of blocks) {
    if (block.kind === "view" || block.kind === "type") {
      notes.push({
        level: "manual",
        title: `${block.name} was skipped`,
        detail: `Prisma \`${block.kind}\` blocks aren't supported yet.`,
      });
    }
  }

  const enumBlocks = blocks.filter((block) => block.kind === "enum");
  const enumNames = new Map<string, string>();
  const enumValues = new Map<string, Map<string, string>>();
  const enums = enumBlocks.map((block) => {
    const map = block.lines.find((line) => line.startsWith("@@map"));
    const name = readString(map) ?? block.name;
    const values = new Map(
      block.lines
        .filter((line) => !line.startsWith("@@"))
        .map((line) => {
          const value = line.split(/\s+/)[0];
          return [value, readString(line.match(/@map\(.*\)/)?.[0]) ?? value];
        })
    );
    enumNames.set(block.name, name);
    enumValues.set(block.name, values);
    return { name, values: [...values.values()] };
  });

  const models = blocks
    .filter((block) => block.kind === "model")
    .map((block) => {
      const attributes = block.lines
        .filter((line) => line.startsWith("@@"))
        .flatMap(readAttributes);
      const fields = block.lines.flatMap((line) => {
        const match = line.match(/^(\w+)\s+(Unsupported\("[^"]*"\)|\w+)(\[\])?(\?)?(.*)$/);
        if (!match) return [];
        const [, name, type, list, optional, rest] = match;
        return [
          {
            name,
            type,
            list: Boolean(list),
            optional: Boolean(optional),
            attributes: readAttributes(rest),
          },
        ];
      });
      const mapped = attributes.find((attribute) => attribute.name === "map");
      return {
        name: block.name,
        table: readString(mapped?.args) ?? block.name,
        attributes,
        fields,
      };
    });
  const modelByName = new Map(models.map((model) => [model.name, model]));

  function columnName(model: (typeof models)[number], field: string) {
    const found = model.fields.find((item) => item.name === field);
    const map = found?.attributes.find((attribute) => attribute.name === "map");
    return readString(map?.args) ?? field;
  }

  const tables = models.map((model): Table => {
    const table: Table = {
      name: model.table,
      columns: [],
      primaryKey: [],
      indexes: [],
    };

    for (const field of model.fields) {
      if (modelByName.has(field.type)) continue;
      const find = (name: string) =>
        field.attributes.find((attribute) => attribute.name === name);
      if (find("ignore")) {
        notes.push({
          level: "manual",
          table: table.name,
          title: `${field.name} is marked @ignore`,
          detail: "It was left out. Add it by hand if the new ORM needs it.",
        });
        continue;
      }

      const scalar = SCALARS[field.type];
      const enumName = enumNames.get(field.type);
      const native = field.attributes.find((attribute) =>
        attribute.name.startsWith("db.")
      );
      const nativeKind = native && NATIVE[native.name.slice(3)];
      const column: Column = {
        name: columnName(model, field.name),
        type: {
          kind: enumName ? "enum" : (scalar?.[0] ?? "unknown"),
          args: scalar?.[1] ?? [],
          array: field.list,
          name: enumName ?? (scalar ? undefined : (readString(field.type) ?? field.type)),
        },
        nullable: field.optional,
        unique: Boolean(find("unique")),
      };
      if (native) {
        column.type = {
          ...column.type,
          kind: nativeKind ?? "unknown",
          args: (native.args.match(/\d+/g) ?? []).map(Number),
          name: nativeKind ? undefined : native.name.slice(3).toLowerCase(),
        };
      }

      const defaultArgs = find("default")?.args;
      if (defaultArgs !== undefined) {
        column.default = readDefault(defaultArgs, Boolean(enumName));
        if (enumName && column.default?.kind === "string") {
          const value = column.default.value;
          column.default.value = enumValues.get(field.type)?.get(value) ?? value;
        }
        if (!column.default) {
          notes.push({
            level: "manual",
            table: table.name,
            title: `Default on ${column.name} wasn't converted`,
            detail: `\`@default(${defaultArgs})\` has no direct equivalent here.`,
          });
        }
      }
      if (find("updatedAt")) column.updatedAt = true;
      if (find("id")) table.primaryKey = [column.name];
      table.columns.push(column);
    }

    for (const field of model.fields) {
      const target = modelByName.get(field.type);
      const relation = field.attributes.find((item) => item.name === "relation");
      const from = relation ? readList(relation.args, "fields") : [];
      if (!target || !relation || from.length === 0) continue;
      if (from.length > 1) {
        notes.push({
          level: "manual",
          table: table.name,
          title: `Composite foreign key on ${field.name}`,
          detail: `The columns (${from.join(", ")}) are here, but the key to ${target.table} must be added by hand.`,
        });
        continue;
      }
      const column = table.columns.find(
        (item) => item.name === columnName(model, from[0])
      );
      if (!column) continue;
      const action = (key: string) =>
        ACTIONS[relation.args.match(new RegExp(`${key}\\s*:\\s*(\\w+)`))?.[1] ?? ""];
      column.references = {
        table: target.table,
        column: columnName(target, readList(relation.args, "references")[0] ?? "id"),
        onDelete: action("onDelete") ?? (column.nullable ? "set null" : "restrict"),
        onUpdate: action("onUpdate") ?? "cascade",
      };
    }

    for (const { name, args } of model.attributes) {
      const columns = readList(args).map((field) => columnName(model, field));
      if (name === "id") table.primaryKey = columns;
      if (name === "unique" || name === "index") {
        const mapped = readString(args.match(/\bmap\s*:\s*"[^"]*"/)?.[0]);
        table.indexes.push({ name: mapped, columns, unique: name === "unique" });
        if (/\btype\s*:/.test(args)) {
          notes.push({
            level: "warning",
            table: table.name,
            title: `Index type on ${columns.join(", ")} was dropped`,
            detail: "It was converted as a standard B-tree index.",
          });
        }
      }
    }
    return table;
  });

  tables.push(...joinTables(models, tables, notes));
  if (/provider\s*=\s*"(mysql|sqlite|sqlserver|mongodb|cockroachdb)"/.test(text)) {
    notes.push({
      level: "manual",
      title: "This schema isn't for Postgres",
      detail: "Outputs are written for Postgres, so check every column type.",
    });
  }
  return { schema: { source: "prisma", tables, enums }, notes };
}

type Model = {
  name: string;
  table: string;
  fields: { name: string; type: string; list: boolean; attributes: Attribute[] }[];
};

/** Prisma creates a hidden `_AToB` table for many-to-many lists. Make it visible. */
function joinTables(models: Model[], tables: Table[], notes: Note[]): Table[] {
  const joins = new Map<string, Table>();
  const nameOf = (field: Model["fields"][number]) =>
    readString(field.attributes.find((item) => item.name === "relation")?.args);

  for (const model of models) {
    for (const field of model.fields) {
      const other = models.find((item) => item.name === field.type);
      if (!field.list || !other) continue;
      const relation = nameOf(field);
      const isManyToMany = other.fields.some(
        (item) =>
          item.type === model.name &&
          item.list &&
          item !== field &&
          nameOf(item) === relation
      );
      if (!isManyToMany) continue;

      const [a, b] = [model, other].sort((x, y) => (x.name < y.name ? -1 : 1));
      const name = `_${relation ?? `${a.name}To${b.name}`}`;
      if (joins.has(name)) continue;
      const column = (label: string, target: Model): Column => {
        const parent = tables.find((table) => table.name === target.table);
        const key = parent?.columns.find((item) => item.name === parent.primaryKey[0]);
        return {
          name: label,
          type: key?.type ?? { kind: "text", args: [], array: false },
          nullable: false,
          unique: false,
          references: {
            table: target.table,
            column: key?.name ?? "id",
            onDelete: "cascade",
            onUpdate: "cascade",
          },
        };
      };
      joins.set(name, {
        name,
        columns: [column("A", a), column("B", b)],
        primaryKey: ["A", "B"],
        indexes: [{ name: `${name}_B_index`, columns: ["B"], unique: false }],
      });
      notes.push({
        level: "warning",
        table: name,
        title: `${name} is now visible`,
        detail: `Prisma manages this join table between ${a.name} and ${b.name} for you. Other ORMs need it written out. Before Prisma 6 it had a unique index instead of a primary key.`,
      });
    }
  }
  return [...joins.values()];
}
