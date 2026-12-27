"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { FileCodeIcon, KeyRoundIcon, LinkIcon } from "lucide-react";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import type { Column } from "@/lib/schema/types";
import { cn } from "@/lib/utils";
import type { FrameNode, NotesNode, OutputNode, TableNode } from "./layout";
import { LevelIcon, NoteList } from "./note-list";

const card = "rounded-xl border bg-card text-card-foreground shadow-xs";

function typeLabel({ type }: Column) {
  const name = type.kind === "enum" || type.kind === "unknown" ? type.name : type.kind;
  const args = type.args.length ? `(${type.args.join(",")})` : "";
  return `${name}${args}${type.array ? "[]" : ""}`;
}

const TableCard = memo(function TableCard({ data }: NodeProps<TableNode>) {
  const { table, level } = data;
  return (
    <div className={cn(card, "h-full overflow-hidden")}>
      <div className="flex h-[29px] items-center gap-2 border-b bg-muted/50 px-2.5">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{table.name}</span>
        <LevelIcon level={level} />
      </div>
      {table.columns.map((column) => {
        const isKey = table.primaryKey.includes(column.name);
        return (
          <div
            key={column.name}
            className="relative flex h-[22px] items-center gap-1.5 px-2.5 text-xs"
          >
            <Handle
              type="target"
              id={column.name}
              position={Position.Left}
              isConnectable={false}
              className="opacity-0"
            />
            {isKey ? (
              <KeyRoundIcon aria-label="Primary key" className="size-3 shrink-0 text-amber-600" />
            ) : column.references ? (
              <LinkIcon aria-label="Foreign key" className="size-3 shrink-0 text-primary" />
            ) : (
              <span className="size-3 shrink-0" />
            )}
            <span className="min-w-0 flex-1 truncate">{column.name}</span>
            <span className="max-w-[45%] truncate font-mono text-muted-foreground">
              {typeLabel(column)}
              {column.nullable && "?"}
            </span>
            <Handle
              type="source"
              id={column.name}
              position={Position.Right}
              isConnectable={false}
              className="opacity-0"
            />
          </div>
        );
      })}
    </div>
  );
});

const Frame = memo(function Frame({ data }: NodeProps<FrameNode>) {
  return (
    <div className="h-full rounded-2xl border border-dashed border-foreground/15 bg-muted/30">
      <div className="flex h-10 items-center gap-2 px-6 text-sm">
        <span className="font-medium">{data.label}</span>
        <span className="text-muted-foreground">{data.detail}</span>
      </div>
    </div>
  );
});

const OutputCard = memo(function OutputCard({ data }: NodeProps<OutputNode>) {
  const { output } = data;
  const lines = useHighlightedCode(output.code, output.language);
  return (
    <div className={cn(card, "flex flex-col gap-3 p-3")}>
      <div className="text-base font-medium">{output.label}</div>
      {/* The code scrolls and selects like text, without moving the canvas. */}
      <CodeBlock size="sm" className="nodrag nowheel nopan cursor-text">
        <CodeBlockHeader>
          <CodeBlockTitle>
            <FileCodeIcon />
            {output.filename}
          </CodeBlockTitle>
          <CodeBlockActions>
            <CodeBlockCopyButton
              value={output.code}
              aria-label={`Copy ${output.filename}`}
            />
          </CodeBlockActions>
        </CodeBlockHeader>
        <CodeBlockContent className="max-h-[420px]">
          {lines.map((line, index) => (
            <CodeBlockLine key={index}>{line}</CodeBlockLine>
          ))}
        </CodeBlockContent>
      </CodeBlock>
      <NoteList notes={output.notes} />
    </div>
  );
});

const NotesCard = memo(function NotesCard({ data }: NodeProps<NotesNode>) {
  return (
    <div className={cn(card, "flex flex-col gap-3 p-3")}>
      <div className="text-base font-medium">Check in your schema</div>
      <NoteList notes={data.notes} />
    </div>
  );
});

export const nodeTypes = {
  table: TableCard,
  frame: Frame,
  // Not "output": React Flow has built-in styles for that name.
  code: OutputCard,
  notes: NotesCard,
};
