"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { FileCodeIcon, KeyRoundIcon, LinkIcon, ListIcon, LoaderCircleIcon } from "lucide-react";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { ChatAbout, useReferenceRing } from "@/components/chat/reference";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { defaultLabel, typeLabel, type Reference } from "@/lib/schema/answer";
import type { Output } from "@/lib/schema/types";
import { cn } from "@/lib/utils";
import {
  ENUM_ROW,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  type EnumNode,
  type FrameNode,
  type HeadingNode,
  type NotesNode,
  type OutputNode,
  type TableNode,
} from "./layout";
import { LevelIcon, NoteList } from "./note-list";

const card = "rounded-xl border bg-card text-card-foreground shadow-xs";

function Chip({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="max-w-28 shrink-0 truncate rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
      style={
        color
          ? { background: `color-mix(in srgb, ${color} 16%, transparent)`, color: "inherit" }
          : undefined
      }
    >
      {children}
    </span>
  );
}

const handle = "size-2! min-w-0! border-2! border-card! bg-(--table-color)!";

const TableCard = memo(function TableCard({ data }: NodeProps<TableNode>) {
  const { table, level, color, linked } = data;
  const target: Reference = { kind: "table", table: table.name, label: table.name };
  const ring = useReferenceRing(target);
  return (
    <div
      className={cn(card, "h-full", ring)}
      style={{ "--table-color": color } as CSSProperties}
    >
      <div
        className="flex items-center gap-2 rounded-t-xl border-b bg-[color-mix(in_srgb,var(--table-color)_12%,transparent)] pr-2.5 pl-3.5"
        style={{ height: HEADER_HEIGHT }}
      >
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-(--table-color)" />
        <span className="min-w-0 truncate text-[1.125rem] font-semibold">{table.name}</span>
        <span className="mr-auto shrink-0 text-sm text-muted-foreground">
          {table.columns.length} {table.columns.length === 1 ? "column" : "columns"}
        </span>
        <LevelIcon level={level} className="size-4" />
        <ChatAbout target={target} compact />
      </div>
      {table.columns.map((column) => {
        const isKey = table.primaryKey.includes(column.name);
        const indexed = table.indexes.some((index) => index.columns.includes(column.name));
        const fallback = defaultLabel(column);
        return (
          <div
            key={column.name}
            className="relative flex items-center gap-2 px-3.5 text-base not-last:border-b not-last:border-border/50"
            style={{ height: ROW_HEIGHT }}
          >
            {linked.includes(column.name) && (
              <>
                <Handle
                  type="target"
                  id={column.name}
                  position={Position.Left}
                  isConnectable={false}
                  className={cn(handle, !column.references && "opacity-0")}
                />
                <Handle
                  type="source"
                  id={column.name}
                  position={Position.Right}
                  isConnectable={false}
                  className={cn(handle, column.references && !isKey && "opacity-0")}
                />
              </>
            )}
            {isKey ? (
              <KeyRoundIcon
                aria-label="Primary key"
                className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
              />
            ) : column.references ? (
              <LinkIcon aria-label="Foreign key" className="size-3.5 shrink-0 text-primary" />
            ) : (
              <span className="size-3.5 shrink-0" />
            )}
            <span className={cn("min-w-12 truncate", isKey && "font-semibold")}>{column.name}</span>
            {column.references && <Chip>→ {column.references.table}</Chip>}
            {column.unique && <Chip color={color}>unique</Chip>}
            {indexed && !column.unique && <Chip>index</Chip>}
            {fallback && <Chip>{fallback}</Chip>}
            <span className="ml-auto max-w-[42%] shrink-0 truncate pl-1 font-mono text-sm text-muted-foreground">
              {typeLabel(column)}
              {column.nullable && "?"}
            </span>
          </div>
        );
      })}
    </div>
  );
});

const EnumCard = memo(function EnumCard({ data }: NodeProps<EnumNode>) {
  const { name, values } = data.type;
  return (
    <div className={cn(card, "h-full")}>
      <div
        className="flex items-center gap-2 rounded-t-xl border-b bg-muted/50 px-3.5"
        style={{ height: HEADER_HEIGHT }}
      >
        <ListIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate text-[1.125rem] font-semibold">{name}</span>
        <span className="text-sm text-muted-foreground">allowed values</span>
      </div>
      <ul className="px-3.5 py-1.5 font-mono text-sm text-muted-foreground">
        {values.map((value) => (
          <li key={value} className="flex items-center" style={{ height: ENUM_ROW }}>
            {value}
          </li>
        ))}
      </ul>
    </div>
  );
});

const Frame = memo(function Frame({ data }: NodeProps<FrameNode>) {
  const target: Reference = { kind: "schema", label: data.label };
  const ring = useReferenceRing(target);
  return (
    <div
      className={cn(
        "h-full rounded-3xl border border-dashed border-foreground/15 bg-muted/30",
        ring
      )}
    >
      <div className="flex h-[76px] items-center gap-3 px-10 text-lg">
        <span className="font-display text-[2rem] font-medium">{data.label}</span>
        <span className="mr-auto text-muted-foreground">{data.detail}</span>
        <ChatAbout target={target} />
      </div>
    </div>
  );
});

/** True from the first time the element comes into view. */
function useSeen() {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

function CodeLines({ output }: { output: Output }) {
  const lines = useHighlightedCode(output.code, output.language);
  return lines.map((line, index) => <CodeBlockLine key={index}>{line}</CodeBlockLine>);
}

const OutputCard = memo(function OutputCard({ data }: NodeProps<OutputNode>) {
  const { output } = data;
  const target: Reference = {
    kind: "output",
    target: output.target,
    label: output.label,
  };
  const ring = useReferenceRing(target);
  // Several coloured files are a lot to draw, so each waits until you get to it.
  const [ref, seen] = useSeen();
  return (
    <div ref={ref} className={cn(card, "flex h-full flex-col gap-4 p-5", ring)}>
      <div className="flex items-center justify-between">
        <span className="font-display text-[1.75rem] leading-none font-medium">{output.label}</span>
        <ChatAbout target={target} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_19rem] grid-rows-[minmax(0,1fr)] gap-6">
        {/* The code scrolls and selects like text, without moving the canvas. */}
        <CodeBlock className="nodrag nowheel nopan cursor-text">
          <CodeBlockHeader>
            <CodeBlockTitle>
              <FileCodeIcon />
              {output.filename}
            </CodeBlockTitle>
            <CodeBlockActions>
              {!output.writing && (
                <CodeBlockCopyButton
                  value={output.code}
                  aria-label={`Copy ${output.filename}`}
                />
              )}
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent className="flex-1 text-base">
            {output.writing ? (
              <p className="flex items-center gap-2 px-4 font-sans text-muted-foreground">
                <LoaderCircleIcon className="size-4 animate-spin motion-reduce:animate-none" />
                The AI is writing this file
              </p>
            ) : (
              seen && <CodeLines output={output} />
            )}
          </CodeBlockContent>
        </CodeBlock>
        <div className="nowheel scrollbar-thin min-h-0 overflow-y-auto pr-1">
          {!output.writing && <NoteList notes={output.notes} large />}
        </div>
      </div>
    </div>
  );
});

const Heading = memo(function Heading({ data }: NodeProps<HeadingNode>) {
  return <h2 className="font-display text-[2.25rem] leading-none font-medium">{data.label}</h2>;
});

const NotesCard = memo(function NotesCard({ data }: NodeProps<NotesNode>) {
  return (
    <div
      className={cn(card, "flex flex-col gap-4 overflow-hidden pt-5")}
      style={{ maxHeight: data.maxHeight }}
    >
      <div className="px-5 font-display text-[1.75rem] leading-none font-medium">
        Notes on your schema
      </div>
      <div className="nowheel min-h-0 overflow-y-auto px-5 pb-5">
        <NoteList notes={data.notes} large />
      </div>
    </div>
  );
});

export const nodeTypes = {
  table: TableCard,
  enum: EnumCard,
  frame: Frame,
  // Not "output": React Flow has built-in styles for that name.
  code: OutputCard,
  heading: Heading,
  notes: NotesCard,
};
