import type { Edge, Node } from "@xyflow/react";
import type {
  Conversion,
  EnumType,
  Note,
  NoteLevel,
  Output,
  Schema,
  Table,
} from "@/lib/schema/types";

export type TableNode = Node<
  {
    table: Table;
    level: NoteLevel;
    color: string;
    /** Columns that a line starts from or ends at. */
    linked: string[];
  },
  "table"
>;
export type EnumNode = Node<{ type: EnumType }, "enum">;
export type FrameNode = Node<{ label: string; detail: string }, "frame">;
export type OutputNode = Node<{ output: Output }, "code">;
export type HeadingNode = Node<{ label: string }, "heading">;
export type NotesNode = Node<{ notes: Note[]; maxHeight: number }, "notes">;
export type CanvasNode = TableNode | EnumNode | FrameNode | OutputNode | HeadingNode | NotesNode;

export type RelationEdge = Edge<
  {
    color: string;
    /** How far before the child table the line turns, so lines don't cover each other. */
    turn: number;
    /** False when the child can only link once. */
    many: boolean;
  },
  "relation"
>;

export const FRAME_ID = "schema";
export const outputId = (target: string) => `output:${target}`;
const tableId = (name: string) => `table:${name}`;

const TABLE_WIDTH = 344;
export const HEADER_HEIGHT = 50;
export const ROW_HEIGHT = 34;
const GAP_X = 128;
const GAP_Y = 44;
const PADDING = 40;
const FRAME_HEADER = 84;
export const ENUM_ROW = 28;
const NOTES_WIDTH = 400;
const OUTPUT_WIDTH = 980;
const SECTION_GAP = 72;
const GROUP_HEADING = 64;
/** Code cards in one row. */
const PER_ROW = 4;

/** The butterflies' colours. A table and the lines leaving it share one. */
const COLORS = [
  "#2f8cff",
  "#ff8c1a",
  "#d946b0",
  "#14b892",
  "#8b5cf6",
  "#d9a50c",
  "#f4515f",
  "#0ea5c6",
];

/** Nicer names for some sources. */
const SOURCES: Record<string, string> = {
  prisma: "Prisma",
  sql: "Postgres SQL",
  description: "Designed for you",
};

const heightOf = (table: Table) => HEADER_HEIGHT + table.columns.length * ROW_HEIGHT + 2;
const enumHeight = (type: EnumType) => HEADER_HEIGHT + type.values.length * ENUM_ROW + 12;

/** Both the code and its notes scroll once a card reaches its full height. */
const outputHeight = ({ code, notes }: Output) => {
  const lines = code.trimEnd().split("\n").length;
  return Math.min(860, Math.max(150 + lines * 26, 90 + notes.length * 112, 380));
};

/** Languages share a row until it is full. Each one's cards stay side by side. */
function outputRows(outputs: Output[]) {
  const rows: Output[][] = [];
  for (const [, group] of Map.groupBy(outputs, (output) => output.group)) {
    const row = rows.at(-1);
    if (row && row.length + group.length <= PER_ROW) row.push(...group);
    else rows.push([...group]);
  }
  return rows;
}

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

/** Orders a column so each table sits near the tables it points to. */
function byParents(tables: Table[], places: Map<string, number>) {
  const pull = (table: Table) => {
    const parents = table.columns.flatMap(({ references }) => {
      const place = references && places.get(references.table);
      return place === undefined ? [] : [place];
    });
    return parents.length ? parents.reduce((sum, place) => sum + place, 0) / parents.length : 0;
  };
  return tables.toSorted((a, b) => pull(a) - pull(b));
}

function arrange(schema: Schema) {
  const rankOf = ranks(schema);
  // Start a new column when one gets tall, so a big schema stays compact.
  const total = schema.tables.reduce((sum, table) => sum + heightOf(table) + GAP_Y, 0);
  const limit = Math.max(900, Math.sqrt(total * (TABLE_WIDTH + GAP_X)));
  const columns: Table[][] = [];
  /** How far down its column each table is, from 0 to 1. */
  const places = new Map<string, number>();
  for (let rank = 0; rank <= Math.max(0, ...rankOf.values()); rank++) {
    const tables = byParents(
      schema.tables.filter((table) => rankOf.get(table.name) === rank),
      places
    );
    tables.forEach((table, index) => places.set(table.name, (index + 0.5) / tables.length));
    let column: Table[] = [];
    let height = 0;
    for (const table of tables) {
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
  return columns;
}

/** The lines between tables, each turning in its own lane. */
function relations(schema: Schema, columns: Table[][], colorOf: Map<string, string>) {
  const lanes = columns.map((column) => [
    ...new Set(
      column.flatMap((table) => table.columns.flatMap(({ references }) => references?.table ?? []))
    ),
  ]);
  const edges: RelationEdge[] = [];
  columns.forEach((column, index) => {
    for (const table of column)
      for (const { name, references, unique, nullable } of table.columns) {
        const color = references && colorOf.get(references.table);
        if (!color) continue;
        const lane = (lanes[index].indexOf(references.table) + 1) / (lanes[index].length + 1);
        const alone = table.primaryKey.length === 1 && table.primaryKey[0] === name;
        edges.push({
          id: `${table.name}.${name}`,
          type: "relation",
          source: tableId(references.table),
          sourceHandle: references.column,
          target: tableId(table.name),
          targetHandle: name,
          style: { stroke: color, strokeDasharray: nullable ? "6 5" : undefined },
          data: { color, turn: Math.round(GAP_X * (1 - lane)), many: !unique && !alone },
        });
      }
  });
  return edges;
}

export function layout({ schema, notes, outputs }: Conversion) {
  const nodes: CanvasNode[] = [];
  const columns = arrange(schema);
  const colorOf = new Map(
    schema.tables.map((table, index) => [table.name, COLORS[index % COLORS.length]])
  );
  const edges = relations(schema, columns, colorOf);

  const levelOf = (table: Table): NoteLevel => {
    const levels = notes.filter((note) => note.table === table.name).map((note) => note.level);
    return levels.includes("manual") ? "manual" : levels.includes("warning") ? "warning" : "good";
  };
  const linkedOf = (table: Table) => [
    ...new Set(
      edges.flatMap((edge) => [
        ...(edge.source === tableId(table.name) ? [edge.sourceHandle!] : []),
        ...(edge.target === tableId(table.name) ? [edge.targetHandle!] : []),
      ])
    ),
  ];
  const leftOf = (index: number) => PADDING + index * (TABLE_WIDTH + GAP_X);
  const inFrame = { parentId: FRAME_ID, width: TABLE_WIDTH };

  const heights = columns.map((column) =>
    column.reduce((sum, table) => sum + heightOf(table) + GAP_Y, -GAP_Y)
  );
  const tallest = Math.max(0, ...heights);
  columns.forEach((column, index) => {
    // Short columns sit in the middle, which keeps the lines short.
    let y = FRAME_HEADER + (tallest - heights[index]) / 2;
    for (const table of column) {
      nodes.push({
        ...inFrame,
        id: tableId(table.name),
        type: "table",
        position: { x: leftOf(index), y },
        height: heightOf(table),
        data: {
          table,
          level: levelOf(table),
          color: colorOf.get(table.name)!,
          linked: linkedOf(table),
        },
      });
      y += heightOf(table) + GAP_Y;
    }
  });

  // Enums go in rows under the tables.
  const across = Math.max(columns.length, Math.min(3, schema.enums.length), 1);
  let bottom = FRAME_HEADER + tallest;
  for (let start = 0; start < schema.enums.length; start += across) {
    const row = schema.enums.slice(start, start + across);
    row.forEach((type, index) =>
      nodes.push({
        ...inFrame,
        id: `enum:${type.name}`,
        type: "enum",
        position: { x: leftOf(index), y: bottom + GAP_Y },
        height: enumHeight(type),
        data: { type },
      })
    );
    bottom += GAP_Y + Math.max(...row.map(enumHeight));
  }

  const frameWidth = leftOf(across) - GAP_X + PADDING;
  const frameHeight = bottom + PADDING;
  const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
  nodes.unshift({
    id: FRAME_ID,
    type: "frame",
    position: { x: 0, y: 0 },
    width: frameWidth,
    height: frameHeight,
    zIndex: -1,
    data: {
      label: "Your schema",
      detail: [
        SOURCES[schema.source.toLowerCase()] ?? schema.source,
        plural(schema.tables.length, "table"),
        plural(edges.length, "relation"),
      ].join(" · "),
    },
  });

  // What to check sits beside the diagram, and the code goes below both.
  const maxHeight = Math.max(frameHeight, 560);
  let notesHeight = 0;
  if (notes.length) {
    nodes.push({
      id: "notes",
      type: "notes",
      position: { x: frameWidth + 40, y: 0 },
      width: NOTES_WIDTH,
      data: { notes, maxHeight },
    });
    // The card sizes itself, so leave the room it is likely to need. A long one scrolls.
    notesHeight = Math.min(maxHeight, 80 + notes.length * 90);
  }

  let top = Math.max(frameHeight, notesHeight) + SECTION_GAP;
  for (const row of outputRows(outputs)) {
    const height = Math.max(...row.map(outputHeight));
    row.forEach((output, index) => {
      const x = index * (OUTPUT_WIDTH + SECTION_GAP);
      if (output.group !== row[index - 1]?.group)
        nodes.push({
          id: `heading:${output.group}`,
          type: "heading",
          position: { x, y: top },
          width: OUTPUT_WIDTH,
          height: GROUP_HEADING,
          data: { label: output.group },
        });
      nodes.push({
        id: outputId(output.target),
        type: "code",
        position: { x, y: top + GROUP_HEADING },
        width: OUTPUT_WIDTH,
        height,
        data: { output },
      });
    });
    top += GROUP_HEADING + height + SECTION_GAP;
  }

  return { nodes, edges };
}
