import type {
  Column,
  ColumnDefault,
  ColumnKind,
  ColumnType,
  EnumType,
  Note,
  ParseResult,
  Reference,
  ReferentialAction,
  Table,
} from "../types";

const TYPES: Record<string, ColumnKind> = {
  text: "text",
  citext: "text",
  varchar: "varchar",
  "character varying": "varchar",
  char: "char",
  character: "char",
  bpchar: "char",
  uuid: "uuid",
  smallint: "smallint",
  int2: "smallint",
  smallserial: "smallint",
  int: "integer",
  int4: "integer",
  integer: "integer",
  serial: "integer",
  bigint: "bigint",
  int8: "bigint",
  bigserial: "bigint",
  real: "real",
  float4: "real",
  float: "double",
  float8: "double",
  "double precision": "double",
  decimal: "decimal",
  numeric: "decimal",
  boolean: "boolean",
  bool: "boolean",
  timestamp: "timestamp",
  "timestamp without time zone": "timestamp",
  timestamptz: "timestamptz",
  "timestamp with time zone": "timestamptz",
  date: "date",
  time: "time",
  "time without time zone": "time",
  json: "json",
  jsonb: "jsonb",
  bytea: "bytes",
};

const IDENT = String.raw`(?:"[^"]+"|[A-Za-z_][\w$]*)`;
const TABLE_NAME = String.raw`(?:${IDENT}\s*\.\s*)?(${IDENT})`;

/** Quoted names keep their case. Postgres lowercases the rest. */
const ident = (raw: string) => {
  const name = raw.trim();
  return name.startsWith('"') ? name.slice(1, -1) : name.toLowerCase();
};

function stripComments(source: string) {
  return source.replace(
    /'(?:''|[^'])*'|"[^"]*"|--[^\n]*|\/\*[\s\S]*?\*\//g,
    (match) => (/^(--|\/\*)/.test(match) ? " " : match)
  );
}

/** Splits on a character, ignoring it inside quotes and brackets. */
function split(text: string, separator: string) {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Breaks a column definition into words, strings and bracketed groups. */
function tokenize(text: string) {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) {
      i++;
    } else if (text[i] === "(") {
      let depth = 0;
      let quoted = false;
      const start = i;
      for (; i < text.length; i++) {
        if (text[i] === "'") quoted = !quoted;
        else if (!quoted && text[i] === "(") depth++;
        else if (!quoted && text[i] === ")" && --depth === 0) break;
      }
      tokens.push(text.slice(start, ++i));
    } else {
      const match = text.slice(i).match(/^('(?:''|[^'])*'|"[^"]*"|[^\s('"]+)/);
      const token = match?.[0] ?? text[i];
      tokens.push(token);
      i += token.length;
    }
  }
  return tokens;
}

const CONSTRAINT =
  /^(not|null|default|primary|unique|references|check|constraint|generated|collate)$/i;

function readType(raw: string, enums: EnumType[]): ColumnType {
  const array = /\[\d*\]|\barray\b/i.test(raw);
  const args = (raw.match(/\(([^)]*)\)/)?.[1].match(/\d+/g) ?? []).map(Number);
  const bare = raw
    .replace(/\([^)]*\)|\[\d*\]|\barray\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const name = ident(bare.replace(/^.*\./, ""));
  const known = TYPES[name];
  if (known) return { kind: known, args, array };
  if (enums.some((item) => item.name === name))
    return { kind: "enum", args: [], array, name };
  return { kind: "unknown", args: [], array, name: raw.trim() };
}

function readDefault(raw: string): ColumnDefault {
  const value = raw.replace(/::[\w\s".]+(\([^)]*\))?(\[\])?$/, "").trim();
  if (/^(now\s*\(\s*\)|current_timestamp(\s*\(\d\))?)$/i.test(value))
    return { kind: "now" };
  if (/^(gen_random_uuid|uuid_generate_v4)\s*\(\s*\)$/i.test(value))
    return { kind: "db-uuid" };
  if (/^nextval\s*\(/i.test(value)) return { kind: "autoincrement" };
  if (/^(true|false)$/i.test(value))
    return { kind: "boolean", value: value.toLowerCase() };
  if (/^-?\d+(\.\d+)?$/.test(value)) return { kind: "number", value };
  if (/^'(?:''|[^'])*'$/.test(value))
    return { kind: "string", value: value.slice(1, -1).replace(/''/g, "'") };
  return { kind: "expression", value: raw.trim() };
}

function readReference(text: string): Reference | undefined {
  const match = text.match(
    new RegExp(String.raw`references\s+${TABLE_NAME}\s*(?:\(\s*(${IDENT})\s*\))?`, "i")
  );
  if (!match) return undefined;
  const action = (event: string) =>
    (text
      .match(
        new RegExp(
          String.raw`on\s+${event}\s+(cascade|restrict|set\s+null|set\s+default|no\s+action)`,
          "i"
        )
      )?.[1]
      .toLowerCase()
      .replace(/\s+/g, " ") as ReferentialAction | undefined) ?? "no action";
  return {
    table: ident(match[1]),
    column: match[2] ? ident(match[2]) : "",
    onDelete: action("delete"),
    onUpdate: action("update"),
  };
}

const columnList = (text: string) =>
  split(text, ",").map((column) => ident(column));

export function parseSql(source: string): ParseResult {
  const notes: Note[] = [];
  const enums: EnumType[] = [];
  const tables: Table[] = [];
  // A description can come before the SQL. Cut it off before looking for quotes,
  // because an apostrophe in it would read as the start of a string.
  const start = source.search(
    /^[ \t]*(create|alter)\s+(unlogged|unique|table|type|index)\b|(?<!--.*)\bcreate\s+(unlogged\s+)?table\s+[^;(]+\(/im
  );
  const statements = split(stripComments(source.slice(Math.max(0, start))), ";");
  const findTable = (raw: string) =>
    tables.find((table) => table.name === ident(raw));

  function addConstraint(table: Table, text: string) {
    const name = text.match(new RegExp(String.raw`^constraint\s+(${IDENT})`, "i"))?.[1];
    const body = text.replace(new RegExp(String.raw`^constraint\s+${IDENT}\s*`, "i"), "");
    const columns = columnList(body.match(/\(([^)]*)\)/)?.[1] ?? "");
    if (/^primary\s+key/i.test(body)) {
      table.primaryKey = columns;
      for (const column of table.columns)
        if (columns.includes(column.name)) column.nullable = false;
    } else if (/^unique/i.test(body)) {
      table.indexes.push({ name: name && ident(name), columns, unique: true });
    } else if (/^foreign\s+key/i.test(body)) {
      const column = table.columns.find((item) => item.name === columns[0]);
      if (columns.length === 1 && column) column.references = readReference(body);
      else
        notes.push({
          level: "manual",
          table: table.name,
          title: "Composite foreign key wasn't converted",
          detail: `Add the key on (${columns.join(", ")}) by hand.`,
        });
    } else {
      notes.push({
        level: "manual",
        table: table.name,
        title: "A constraint wasn't converted",
        detail: `Add this by hand: \`${body}\``,
      });
    }
  }

  function readColumn(table: Table, text: string) {
    const [rawName, ...tokens] = tokenize(text);
    const typeEnd = tokens.findIndex((token) => CONSTRAINT.test(token));
    const rawType = (typeEnd < 0 ? tokens : tokens.slice(0, typeEnd)).join(" ");
    const rest = typeEnd < 0 ? [] : tokens.slice(typeEnd);
    const column: Column = {
      name: ident(rawName),
      type: readType(rawType, enums),
      nullable: true,
      unique: false,
    };
    if (/^(small|big)?serial\b/i.test(rawType)) {
      column.default = { kind: "autoincrement" };
      column.nullable = false;
    }
    for (let i = 0; i < rest.length; i++) {
      const word = rest[i].toLowerCase();
      if (word === "not") {
        column.nullable = false;
        i++;
      } else if (word === "primary") {
        table.primaryKey = [column.name];
        column.nullable = false;
        i++;
      } else if (word === "unique") {
        column.unique = true;
      } else if (word === "default") {
        const start = ++i;
        while (i + 1 < rest.length && !CONSTRAINT.test(rest[i + 1])) i++;
        const value = rest.slice(start, i + 1).join(" ").replace(/\s+\(/g, "(");
        if (!/^null\b/i.test(value)) column.default = readDefault(value);
      } else if (word === "references") {
        column.references = readReference(rest.slice(i).join(" "));
      } else if (word === "generated") {
        // GENERATED { ALWAYS | BY DEFAULT } AS { IDENTITY | (expression) STORED }
        const as = rest.findIndex((token, at) => at > i && /^as$/i.test(token));
        if (/^identity$/i.test(rest[as + 1] ?? "")) {
          column.default = { kind: "autoincrement" };
          column.nullable = false;
        } else {
          notes.push({
            level: "manual",
            table: table.name,
            title: `${column.name} is a generated column`,
            detail: "It was converted as a normal column. Add the expression by hand.",
          });
        }
        i = as + 1;
        while (i + 1 < rest.length && !CONSTRAINT.test(rest[i + 1])) i++;
      } else if (word === "check") {
        notes.push({
          level: "manual",
          table: table.name,
          title: `CHECK on ${column.name} wasn't converted`,
          detail: `Add this by hand: \`CHECK ${rest[++i] ?? ""}\``,
        });
      } else if (word === "constraint" || word === "collate") {
        i++;
      }
    }
    table.columns.push(column);
  }

  // Types first, so a column can use an enum that is declared after its table.
  for (const statement of statements) {
    const match = statement.match(
      new RegExp(String.raw`^create\s+type\s+${TABLE_NAME}\s+as\s+enum\s*\(([\s\S]*)\)`, "i")
    );
    if (match)
      enums.push({
        name: ident(match[1]),
        values: split(match[2], ",").map((value) =>
          value.slice(1, -1).replace(/''/g, "'")
        ),
      });
  }

  for (const statement of statements) {
    const create = statement.match(
      new RegExp(
        String.raw`^create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${TABLE_NAME}\s*\(([\s\S]*)\)`,
        "i"
      )
    );
    if (create) {
      const table: Table = {
        name: ident(create[1]),
        columns: [],
        primaryKey: [],
        indexes: [],
      };
      const constraints: string[] = [];
      for (const part of split(create[2], ",")) {
        if (/^(constraint|primary\s+key|unique|foreign\s+key|check|exclude|like)\b/i.test(part))
          constraints.push(part);
        else readColumn(table, part);
      }
      constraints.forEach((constraint) => addConstraint(table, constraint));
      tables.push(table);
    }
  }

  for (const statement of statements) {
    const index = statement.match(
      new RegExp(
        String.raw`^create\s+(unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(${IDENT}\s+)??on\s+(?:only\s+)?${TABLE_NAME}\s*(?:using\s+(\w+)\s*)?\(([\s\S]*?)\)\s*(where[\s\S]*|include[\s\S]*|with[\s\S]*)?$`,
        "i"
      )
    );
    const alter = statement.match(
      new RegExp(
        String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${TABLE_NAME}\s+([\s\S]*)`,
        "i"
      )
    );
    if (index) {
      const [, unique, name, tableName, method, list, extra] = index;
      const table = findTable(tableName);
      const columns = split(list, ",").map((item) =>
        ident(item.replace(/\s+(asc|desc|nulls\s+\w+)\b.*$/i, ""))
      );
      const plain =
        table &&
        !extra &&
        (!method || /^btree$/i.test(method)) &&
        columns.every((name) => table.columns.some((column) => column.name === name));
      if (plain)
        table.indexes.push({
          name: name && ident(name),
          columns,
          unique: Boolean(unique),
        });
      else
        notes.push({
          level: "manual",
          table: table?.name,
          title: `Index ${name ? ident(name) : ""} wasn't converted`.replace("  ", " "),
          detail: "Partial, expression and non-B-tree indexes must be added by hand.",
        });
    } else if (alter) {
      const table = findTable(alter[1]);
      for (const action of split(alter[2], ",")) {
        const constraint = action.match(/^add\s+((constraint|primary|unique|foreign|check)\b[\s\S]*)/i);
        const column = action.match(/^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?([\s\S]*)/i);
        const sequence = action.match(
          new RegExp(
            String.raw`^alter\s+(?:column\s+)?(${IDENT})\s+(?:set\s+default\s+nextval|add\s+generated)`,
            "i"
          )
        );
        const target = sequence && table?.columns.find((c) => c.name === ident(sequence[1]));
        if (table && constraint) addConstraint(table, constraint[1]);
        else if (table && column) readColumn(table, column[1]);
        else if (target) target.default = { kind: "autoincrement" };
        else if (!/^owner\s+to|^enable\s+row/i.test(action) || !table)
          notes.push({
            level: "manual",
            table: table?.name,
            title: "An ALTER TABLE wasn't converted",
            detail: `Check this by hand: \`${action.slice(0, 120)}\``,
          });
        if (/^enable\s+row/i.test(action))
          notes.push({
            level: "manual",
            table: table?.name,
            title: "Row level security isn't carried over",
            detail: "Keep your policies in a SQL migration.",
          });
      }
    } else if (/^create\s+(?!type|(?:unlogged\s+)?table|extension|sequence|schema)/i.test(statement)) {
      notes.push({
        level: "manual",
        title: "A statement was skipped",
        detail: `Keep this in a SQL migration: \`${statement.replace(/\s+/g, " ").slice(0, 100)}\``,
      });
    }
  }

  // `REFERENCES users` with no column means the primary key.
  for (const table of tables)
    for (const column of table.columns) {
      const reference = column.references;
      if (reference && !reference.column)
        reference.column =
          tables.find((item) => item.name === reference.table)?.primaryKey[0] ?? "id";
    }

  return { schema: { source: "sql", tables, enums }, notes };
}
