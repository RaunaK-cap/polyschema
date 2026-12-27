import { defaultIndexName, pascal, snake, uniqueNames } from "../naming";
import type { Column, Schema } from "../types";

const quote = (value: string) => JSON.stringify(value);

/** Python keywords, plus names SQLAlchemy reserves or the class body uses. */
const RESERVED_FIELDS = (
  "metadata registry False None True and as assert async await break class continue def del elif " +
  "else except finally for from global if import in is lambda nonlocal not or pass raise return try " +
  "while with yield mapped_column text func uuid4 uuid"
).split(" ");

const RESERVED_CLASSES = (
  "Base DeclarativeBase Mapped ARRAY BigInteger Boolean CHAR Date DateTime Decimal Double Enum " +
  "ForeignKey Identity Index Integer JSON JSONB LargeBinary Numeric PrimaryKeyConstraint Real REAL " +
  "SmallInteger String Text Time UniqueConstraint Uuid Any None True False TIMESTAMP"
).split(" ");

export function generateSqlAlchemy(schema: Schema) {
  const core = new Set<string>();
  const orm = new Set(["DeclarativeBase", "Mapped", "mapped_column"]);
  const postgres = new Set<string>();
  const python = new Map<string, Set<string>>();
  const need = (name: string) => {
    core.add(name);
    return name;
  };
  const dialect = (name: string) => {
    postgres.add(name);
    return name;
  };
  const from = (module: string, name: string) => {
    python.set(module, (python.get(module) ?? new Set()).add(name));
    return name;
  };

  const nextClass = uniqueNames(RESERVED_CLASSES);
  const classes = new Map(
    schema.tables.map((table) => {
      const name = pascal(table.name);
      return [
        table.name,
        nextClass(RESERVED_CLASSES.includes(name) ? `${name}Model` : name),
      ];
    })
  );
  const nextEnum = uniqueNames();
  const enums = new Map(
    schema.enums.map((item) => [item.name, nextEnum(`${snake(item.name)}_enum`)])
  );

  /** Returns the Python type and the SQLAlchemy type. */
  function typeOf(column: Column): [string, string] {
    const { kind, args, name } = column.type;
    const sized = (type: string) =>
      args.length ? `${type}(${args.join(", ")})` : type;
    switch (kind) {
      case "text":
        return ["str", need("Text")];
      case "varchar":
        return ["str", (need("String"), sized("String"))];
      case "char":
        return ["str", (need("CHAR"), sized("CHAR"))];
      case "uuid":
        return [from("uuid", "UUID"), need("Uuid")];
      case "smallint":
        return ["int", need("SmallInteger")];
      case "integer":
        return ["int", need("Integer")];
      case "bigint":
        return ["int", need("BigInteger")];
      case "real":
        return ["float", need("REAL")];
      case "double":
        return ["float", need("Double")];
      case "decimal":
        return [from("decimal", "Decimal"), (need("Numeric"), sized("Numeric"))];
      case "boolean":
        return ["bool", need("Boolean")];
      case "timestamp":
      case "timestamptz": {
        const options = [
          kind === "timestamptz" && "timezone=True",
          args.length && `precision=${args[0]}`,
        ].filter(Boolean);
        return [
          from("datetime", "datetime"),
          options.length ? `${dialect("TIMESTAMP")}(${options.join(", ")})` : need("DateTime"),
        ];
      }
      case "date":
        return [from("datetime", "date"), need("Date")];
      case "time":
        return [
          from("datetime", "time"),
          args.length ? `${dialect("TIME")}(precision=${args[0]})` : need("Time"),
        ];
      case "json":
        return [from("typing", "Any"), need("JSON")];
      case "jsonb":
        return [from("typing", "Any"), dialect("JSONB")];
      case "bytes":
        return ["bytes", need("LargeBinary")];
      case "enum":
        return ["str", enums.get(name ?? "") ?? need("Text")];
      case "unknown":
        // Text keeps the file importable. The notes list each of these columns.
        return ["str", need("Text")];
    }
  }

  function defaultOf(column: Column) {
    const value = column.default;
    if (!value) return undefined;
    // text() reads a single colon as a bound parameter.
    const server = (expression: string) =>
      `server_default=${need("text")}(${quote(expression.replace(/(?<!:):(?=\w)/g, "\\:"))})`;
    switch (value.kind) {
      case "now":
        return `server_default=${need("func")}.now()`;
      case "autoincrement":
        return undefined;
      case "db-uuid":
        return server("gen_random_uuid()");
      case "app-uuid":
        from("uuid", "uuid4");
        return column.type.kind === "uuid" ? "default=uuid4" : "default=lambda: str(uuid4())";
      case "app-cuid":
        return undefined;
      case "expression":
        return server(value.value);
      case "string":
        return `server_default=${quote(value.value)}`;
      default:
        return server(value.value);
    }
  }

  const blocks = schema.tables.map((table) => {
    const next = uniqueNames();
    const lines = table.columns.map((column) => {
      const plain = snake(column.name);
      const field = next(RESERVED_FIELDS.includes(plain) ? `${plain}_` : plain);
      const [python, type] = typeOf(column);
      const hint = column.type.array ? `list[${python}]` : python;
      const isKey = table.primaryKey.includes(column.name);
      const reference = column.references;
      const args = [
        field !== column.name && quote(column.name),
        column.type.array ? `${dialect("ARRAY")}(${type})` : type,
        column.default?.kind === "autoincrement" &&
          !(isKey && table.primaryKey.length === 1) &&
          `${need("Identity")}()`,
        reference &&
          `${need("ForeignKey")}(${[
            quote(`${reference.table}.${reference.column}`),
            reference.onDelete !== "no action" && `ondelete=${quote(reference.onDelete.toUpperCase())}`,
            reference.onUpdate !== "no action" && `onupdate=${quote(reference.onUpdate.toUpperCase())}`,
          ]
            .filter(Boolean)
            .join(", ")})`,
        isKey && "primary_key=True",
        column.unique && "unique=True",
        defaultOf(column),
        // onupdate doesn't run on insert, unlike Prisma's @updatedAt.
        column.updatedAt && !column.default && `default=${need("func")}.now()`,
        column.updatedAt && `onupdate=${need("func")}.now()`,
      ].filter(Boolean);
      const inline = `    ${field}: Mapped[${hint}${column.nullable ? " | None" : ""}] = mapped_column(${args.join(", ")})`;
      return inline.length <= 88
        ? inline
        : `    ${field}: Mapped[${hint}${column.nullable ? " | None" : ""}] = mapped_column(\n${args.map((arg) => `        ${arg},`).join("\n")}\n    )`;
    });

    const extras = table.indexes.map((index) => {
      const name = quote(index.name ?? defaultIndexName(table.name, index));
      const columns = index.columns.map(quote).join(", ");
      return `        ${need("Index")}(${name}, ${columns}${index.unique ? ", unique=True" : ""}),`;
    });
    return [
      `class ${classes.get(table.name)}(Base):`,
      `    __tablename__ = ${quote(table.name)}`,
      ...(extras.length ? [`    __table_args__ = (`, ...extras, `    )`] : []),
      "",
      ...lines,
    ].join("\n");
  });

  const enumLines = schema.enums.map(
    (item) =>
      `${enums.get(item.name)} = ${need("Enum")}(${[...item.values.map(quote), `name=${quote(item.name)}`].join(", ")})`
  );
  const list = (module: string, names: Set<string>) =>
    names.size ? `from ${module} import ${[...names].sort().join(", ")}` : "";
  const header = [
    [...python]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([module, names]) => list(module, names))
      .join("\n"),
    [
      list("sqlalchemy", core),
      list("sqlalchemy.dialects.postgresql", postgres),
      list("sqlalchemy.orm", orm),
    ]
      .filter(Boolean)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");

  return `${[
    header,
    enumLines.length ? `\n${enumLines.join("\n")}` : "",
    "\nclass Base(DeclarativeBase):\n    pass",
    ...blocks.map((block) => `\n${block}`),
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
}
