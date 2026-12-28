import type { Column, Schema, Table } from "./types";

/** Whether this column alone identifies a row. */
export const isOnlyKey = (table: Table, column: Column) =>
  table.primaryKey.length === 1 && table.primaryKey[0] === column.name;

/** Whether no two rows can share a value in this column. */
export const isSingle = (table: Table, column: Column) =>
  column.unique ||
  isOnlyKey(table, column) ||
  table.indexes.some((index) => index.unique && index.columns.join() === column.name);

/** The table a column points to, when it was in what the user pasted. */
export const parentOf = (schema: Schema, column: Column) =>
  schema.tables.find((table) => table.name === column.references?.table);

export const linksTo = (table: Table, parent: string) =>
  table.columns.filter((column) => column.references?.table === parent);

export const sqlString = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** Some ORMs refuse a table without a key, so the first column stands in for one. */
export const withKeys = (schema: Schema): Schema => ({
  ...schema,
  tables: schema.tables.map((table) => {
    const [first] = table.columns;
    if (table.primaryKey.length || !first) return table;
    return {
      ...table,
      primaryKey: [first.name],
      columns: [{ ...first, nullable: false }, ...table.columns.slice(1)],
    };
  }),
});
