import { isOnlyKey, isSingle, parentOf, sqlString, withKeys } from "../facts";
import { defaultIndexName, pascal, snake, uniqueNames } from "../naming";
import type { Column, ReferentialAction, Schema, Table } from "../types";
import { sqlType } from "./sql";

const quote = (value: string) => JSON.stringify(value);

/** Python keywords, and names every Django model already has. */
const RESERVED = new Set(
  (
    "False None True and as assert async await break class continue def del elif else except finally " +
    "for from global if import in is lambda nonlocal not or pass raise return try while with yield " +
    "pk objects check clean clean_fields delete full_clean save refresh_from_db validate_unique " +
    "validate_constraints get_deferred_fields arefresh_from_db asave adelete models uuid uuid4 datetime"
  ).split(" ")
);
const RESERVED_CLASSES = ["ArrayField", "Now", "RandomUUID", "RawSQL", "Decimal", "Meta"];

/** Django finds joins by double underscores, so names can't contain or end with them. */
const fieldName = (name: string) => {
  const base = snake(name).replace(/_+/g, "_").replace(/^_+|_+$/g, "") || "field";
  return RESERVED.has(base) ? `${base}_value` : base;
};

export function generateDjango(source: Schema) {
  const schema = withKeys(source);
  const imports = new Set<string>();
  let usesUuid = false;
  let usesTextUuid = false;
  const nextClass = uniqueNames(RESERVED_CLASSES);
  const classes = new Map(
    schema.tables.map((table) => [table.name, nextClass(pascal(table.name))])
  );
  const enums = new Map(schema.enums.map((item) => [item.name, nextClass(pascal(item.name))]));
  // Links are read as `post.author`, so their fields drop the "_id" ending.
  const fields = new Map(
    schema.tables.map((table) => {
      const next = uniqueNames();
      const plain = table.columns.filter((column) => !parentOf(schema, column));
      const names = new Map(plain.map((column) => [column.name, next(fieldName(column.name))]));
      for (const column of table.columns) {
        if (names.has(column.name)) continue;
        names.set(column.name, next(fieldName(column.name.replace(/_?id$/i, "") || column.name)));
      }
      return [table.name, names];
    })
  );
  // Names used to look back from a parent. They can't clash with its own fields.
  const backs = new Map(
    schema.tables.map((table) => [table.name, uniqueNames(fields.get(table.name)!.values())])
  );
  const nextIndex = uniqueNames();

  const raw = (sql: string) => {
    imports.add("from django.db.models.expressions import RawSQL");
    return `db_default=RawSQL(${quote(sql)}, [])`;
  };

  function typeOf(column: Column): [string, string[]] {
    const { kind, args, name } = column.type;
    switch (kind) {
      case "varchar":
        return ["CharField", args.length ? [`max_length=${args[0]}`] : []];
      case "char":
        return ["CharField", [`max_length=${args[0] ?? 1}`]];
      case "uuid":
        return ["UUIDField", []];
      case "smallint":
        return ["SmallIntegerField", []];
      case "integer":
        return ["IntegerField", []];
      case "bigint":
        return ["BigIntegerField", []];
      case "real":
      case "double":
        return ["FloatField", []];
      case "decimal":
        return ["DecimalField", [`max_digits=${args[0] ?? 65}`, `decimal_places=${args[1] ?? (args.length ? 0 : 30)}`]];
      case "boolean":
        return ["BooleanField", []];
      case "timestamp":
      case "timestamptz":
        return ["DateTimeField", []];
      case "date":
        return ["DateField", []];
      case "time":
        return ["TimeField", []];
      case "json":
      case "jsonb":
        return ["JSONField", []];
      case "bytes":
        return ["BinaryField", []];
      case "enum": {
        const item = schema.enums.find((option) => option.name === name);
        return item
          ? [
              "CharField",
              [
                `max_length=${Math.max(1, ...item.values.map((value) => value.length))}`,
                `choices=${enums.get(item.name)}.choices`,
              ],
            ]
          : ["TextField", []];
      }
      default:
        return ["TextField", []];
    }
  }

  function defaultOf(column: Column) {
    const value = column.default;
    const { kind, array } = column.type;
    switch (value?.kind) {
      case undefined:
      case "autoincrement":
      case "app-cuid":
        return "";
      case "now":
        imports.add("from django.db.models.functions import Now");
        return "db_default=Now()";
      case "db-uuid":
      case "app-uuid":
        usesUuid = true;
        if (kind === "uuid") return "default=uuid.uuid4";
        usesTextUuid = true;
        return "default=new_uuid";
      case "expression":
        return raw(value.value);
      case "string":
        if (array && value.value === "{}") return "default=list";
        if (/^jsonb?$/.test(kind) && value.value === "{}") return "default=dict";
        if (/^jsonb?$/.test(kind) && value.value === "[]") return "default=list";
        return !array && /^(text|varchar|char|enum)$/.test(kind)
          ? `default=${quote(value.value)}`
          : raw(`${sqlString(value.value)}::${sqlType(column)}`);
      case "number":
        if (kind !== "decimal") return `default=${value.value}`;
        imports.add("from decimal import Decimal");
        return `default=Decimal("${value.value}")`;
      case "boolean":
        return `default=${value.value === "true" ? "True" : "False"}`;
    }
  }

  function deleteRule(action: ReferentialAction, column: Column) {
    if (action === "cascade") return "models.CASCADE";
    if (action === "restrict") return "models.RESTRICT";
    if (action === "set null" && column.nullable) return "models.SET_NULL";
    if (action === "set default" && column.default) return "models.SET_DEFAULT";
    // Leaves the check to the database, like NO ACTION does.
    return "models.DO_NOTHING";
  }

  function field(table: Table, column: Column) {
    const name = fields.get(table.name)!.get(column.name)!;
    const isKey = isOnlyKey(table, column);
    const parent = parentOf(schema, column);
    const empty = column.nullable && !table.primaryKey.includes(column.name);
    const shared = [
      isKey && "primary_key=True",
      empty && "null=True",
      empty && "blank=True",
    ];
    // Django stores a link in "<field>_id" unless told otherwise.
    const stored = parent ? `${name}_id` : name;
    const named = stored !== column.name && `db_column=${quote(column.name)}`;
    let kind: string;
    let args: (string | false)[];

    if (parent && column.references) {
      const back = backs.get(parent.name)!(
        table.columns.filter((item) => item.references?.table === parent.name).length > 1 ||
          parent === table
          ? `${fieldName(table.name)}_by_${name}`
          : fieldName(table.name)
      );
      const single = isSingle(table, column);
      kind = single ? "models.OneToOneField" : "models.ForeignKey";
      args = [
        quote(parent === table ? "self" : classes.get(parent.name)!),
        `on_delete=${deleteRule(column.references.onDelete, column)}`,
        `related_name=${quote(back)}`,
        parent.primaryKey.join() !== column.references.column &&
          `to_field=${quote(fields.get(parent.name)!.get(column.references.column) ?? fieldName(column.references.column))}`,
        named,
        ...shared,
      ];
    } else {
      const [type, options] = typeOf(column);
      const auto = isKey && column.default?.kind === "autoincrement";
      const sized = { SmallIntegerField: "SmallAutoField", BigIntegerField: "BigAutoField" }[type];
      const inner = `models.${auto ? (sized ?? "AutoField") : type}`;
      if (column.type.array) {
        imports.add("from django.contrib.postgres.fields import ArrayField");
        kind = "ArrayField";
        args = [`${inner}(${options.join(", ")})`];
      } else {
        kind = inner;
        args = options;
      }
      args = [
        ...args,
        named,
        ...shared,
        column.unique && !isKey && "unique=True",
        column.updatedAt && /^timestamp|^date$|^time$/.test(column.type.kind)
          ? "auto_now=True"
          : defaultOf(column),
      ];
    }
    const list = args.filter(Boolean);
    const inline = `    ${name} = ${kind}(${list.join(", ")})`;
    return inline.length <= 88
      ? inline
      : `    ${name} = ${kind}(\n${list.map((arg) => `        ${arg},`).join("\n")}\n    )`;
  }

  const enumBlocks = schema.enums.map((item) => {
    const next = uniqueNames(["choices", "labels", "values", "names", "name", "value", "label"]);
    const lines = item.values.map((value) => {
      const name = next(snake(value).toUpperCase());
      return `    ${name} = ${quote(value)}`;
    });
    return `class ${enums.get(item.name)}(models.TextChoices):\n${lines.join("\n")}`;
  });

  const blocks = schema.tables.map((table) => {
    const names = fields.get(table.name)!;
    const list = (columns: string[]) =>
      columns.map((column) => quote(names.get(column) ?? fieldName(column))).join(", ");
    const lines = table.columns.map((column) => field(table, column));
    if (table.primaryKey.length > 1)
      lines.unshift(`    pk = models.CompositePrimaryKey(${list(table.primaryKey)})`);

    const linked = new Set(
      table.columns.filter((column) => parentOf(schema, column)).map((column) => column.name)
    );
    // Django already indexes every link by itself. Its index names stop at 30 letters.
    const indexes = table.indexes
      .filter((index) => index.unique || index.columns.length > 1 || !linked.has(index.columns[0]))
      .map((index) => {
        const full = index.name ?? defaultIndexName(table.name, index);
        const name = quote(nextIndex(full.replace(/^[_\d]+/, "").slice(0, 28)));
        return { unique: index.unique, name, columns: list(index.columns) };
      });
    const plain = indexes.filter((index) => !index.unique);
    const unique = indexes.filter((index) => index.unique);
    const meta = [
      `        db_table = ${quote(table.name)}`,
      ...(plain.length
        ? [
            "        indexes = [",
            ...plain.map((index) => `            models.Index(fields=[${index.columns}], name=${index.name}),`),
            "        ]",
          ]
        : []),
      ...(unique.length
        ? [
            "        constraints = [",
            ...unique.map(
              (index) =>
                `            models.UniqueConstraint(fields=[${index.columns}], name=${index.name}),`
            ),
            "        ]",
          ]
        : []),
    ];
    return `class ${classes.get(table.name)}(models.Model):\n${lines.join("\n")}\n\n    class Meta:\n${meta.join("\n")}`;
  });

  const standard = [
    usesUuid && "import uuid",
    ...[...imports].filter((line) => line.includes("decimal")),
  ].filter(Boolean);
  const django = ["from django.db import models", ...imports]
    .filter((line) => !line.includes("from decimal"))
    .sort();
  return `${[
    [standard.join("\n"), django.join("\n")].filter(Boolean).join("\n\n"),
    usesTextUuid && "def new_uuid():\n    return str(uuid.uuid4())",
    ...enumBlocks,
    ...blocks,
  ]
    .filter(Boolean)
    .join("\n\n\n")}\n`;
}
