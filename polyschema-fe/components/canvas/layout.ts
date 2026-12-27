import type { Edge, Node } from "@xyflow/react";
import type { Conversion, Note, NoteLevel, Output, Schema, Table } from "@/lib/schema/types";

export type TableNode = Node<{ table: Table; level: NoteLevel }, "table">;
export type FrameNode = Node<{ label: string; detail: string }, "frame">;
export type OutputNode = Node<{ output: Output }, "output">;
export type NotesNode = Node<{ notes: Note[] }, "notes">;
export type CanvasNode = TableNode | FrameNode | OutputNode | NotesNode;

export const FRAME_ID = "schema";
export const outputId = (target: string) => `output:${target}`;
const tableId = (name: string) => `table:${name}`;

const TABLE_WIDTH = 256;
const HEADER_HEIGHT = 34;
const ROW_HEIGHT = 25;
const GAP_X = 88;
const GAP_Y = 32;
const PADDING = 24;
const FRAME_HEADER = 40;
export const OUTPUT_WIDTH = 520;

const heightOf = (table: Table) => HEADER_HEIGHT + table.columns.length * ROW_HEIGHT + 2;

/** Puts each table one column to the right of the tables it points to. */
function ranks(schema: Schema) {
  const byName = new Map(schema.tables.map((table) => [table.name, table]));
  const done = new Map<string, number>();
  const visit = (table: Table, path: Set<string>): number => {
    const known = done.get(table.name);
    if (known !== undefined) return known;
    path.add(table.name);
    let rank = 0;
    for (const { references } of table.columns) {
      const parent = references && byName.get(references.table);
      // Skip links that would loop back.
      if (parent && !path.has(parent.name)) rank = Math.max(rank, visit(parent, path) + 1);
    }
    path.delete(table.name);
    done.set(table.name, rank);
    return rank;
  };
  schema.tables.forEach((table) => visit(table, new Set()));
  return done;
}

export function layout({ schema, notes, outputs }: Conversion) {
  const nodes: CanvasNode[] = [];
  const edges: Edge[] = [];
  const rankOf = ranks(schema);

  // Start a new column when one gets tall, so a big schema stays compact.
  const total = schema.tables.reduce((sum, table) => sum + heightOf(table) + GAP_Y, 0);
  const limit = Math.max(560, Math.sqrt(total * (TABLE_WIDTH + GAP_X)));
  const columns: Table[][] = [];
  for (let rank = 0; rank <= Math.max(0, ...rankOf.values()); rank++) {
    let column: Table[] = [];
    let height = 0;
    for (const table of schema.tables.filter((item) => rankOf.get(item.name) === rank)) {
      if (column.length && height + heightOf(table) > limit) {
        columns.push(column);
        column = [];
        height = 0;
      }
      column.push(table);
      height += heightOf(table) + GAP_Y;
    }
    if (column.length) columns.push(column);
  }

  const levelOf = (table: Table): NoteLevel => {
    const levels = notes.filter((note) => note.table === table.name).map((note) => note.level);
    return levels.includes("manual") ? "manual" : levels.includes("warning") ? "warning" : "good";
  };

  let frameHeight = 0;
  columns.forEach((column, index) => {
    let y = FRAME_HEADER + PADDING / 2;
    for (const table of column) {
      nodes.push({
        id: tableId(table.name),
        type: "table",
        parentId: FRAME_ID,
        expandParent: true,
        position: { x: PADDING + index * (TABLE_WIDTH + GAP_X), y },
        width: TABLE_WIDTH,
        height: heightOf(table),
        data: { table, level: levelOf(table) },
      });
      y += heightOf(table) + GAP_Y;
    }
    frameHeight = Math.max(frameHeight, y - GAP_Y + PADDING);
  });
  const frameWidth = columns.length * (TABLE_WIDTH + GAP_X) - GAP_X + PADDING * 2;

  nodes.unshift({
    id: FRAME_ID,
    type: "frame",
    position: { x: 0, y: 0 },
    width: frameWidth,
    height: frameHeight,
    zIndex: -1,
    data: {
      label: "Your schema",
      detail: `${schema.source === "prisma" ? "Prisma" : "Postgres SQL"} · ${schema.tables.length} ${schema.tables.length === 1 ? "table" : "tables"}`,
    },
  });
  if (notes.length)
    nodes.push({
      id: "notes",
      type: "notes",
      position: { x: 0, y: frameHeight + 24 },
      width: Math.min(frameWidth, OUTPUT_WIDTH),
      data: { notes },
    });

  const names = new Set(schema.tables.map((table) => table.name));
  for (const table of schema.tables)
    for (const column of table.columns) {
      const reference = column.references;
      if (!reference || !names.has(reference.table)) continue;
      edges.push({
        id: `${table.name}.${column.name}`,
        source: tableId(reference.table),
        sourceHandle: reference.column,
        target: tableId(table.name),
        targetHandle: column.name,
        type: "smoothstep",
        style: { strokeDasharray: column.nullable ? "4 3" : undefined },
      });
    }

  outputs.forEach((output, index) => {
    nodes.push({
      id: outputId(output.target),
      type: "output",
      position: { x: frameWidth + 140 + index * (OUTPUT_WIDTH + 56), y: 0 },
      width: OUTPUT_WIDTH,
      data: { output },
    });
  });

  return { nodes, edges };
}
