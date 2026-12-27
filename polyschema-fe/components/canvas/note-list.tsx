import { CircleCheckIcon, TriangleAlertIcon, WrenchIcon } from "lucide-react";
import { InlineCode } from "@/components/chat/chat-thread";
import type { Note, NoteLevel } from "@/lib/schema/types";
import { cn } from "@/lib/utils";

const LEVELS: Record<
  NoteLevel,
  { label: string; icon: typeof CircleCheckIcon; className: string }
> = {
  good: { label: "Good", icon: CircleCheckIcon, className: "text-emerald-600 dark:text-emerald-400" },
  warning: { label: "Watch out", icon: TriangleAlertIcon, className: "text-amber-600 dark:text-amber-400" },
  manual: { label: "Fix by hand", icon: WrenchIcon, className: "text-red-600 dark:text-red-400" },
};

export function LevelIcon({ level, className }: { level: NoteLevel; className?: string }) {
  const { icon: Icon, label, className: colour } = LEVELS[level];
  return <Icon aria-label={label} className={cn("size-3.5 shrink-0", colour, className)} />;
}

export function NoteList({ notes, large }: { notes: Note[]; large?: boolean }) {
  return (
    <ul className={cn("flex flex-col", large ? "gap-4 text-base" : "gap-2.5 text-sm")}>
      {notes.map((note, index) => (
        <li key={index} className="flex gap-2">
          <LevelIcon level={note.level} className="mt-0.5" />
          <div className="min-w-0 wrap-break-word">
            <div className="font-medium">{note.title}</div>
            <p className="text-muted-foreground">
              <InlineCode text={note.detail} />
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
