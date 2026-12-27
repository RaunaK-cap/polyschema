import type { ComponentType } from "react";
import {
  ClipboardPasteIcon,
  CopyIcon,
  LayersIcon,
  MessageCircleIcon,
  TriangleAlertIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react";
import { ChatArt, ChecksArt, ChipArt, FilesArt, RelationsArt, TowerArt } from "./feature-art";

const FEATURES: { title: string; text: string; Icon: LucideIcon; Art: ComponentType }[] = [
  { title: "Three ORMs at Once", text: "Prisma, Drizzle and SQLAlchemy.", Icon: LayersIcon, Art: TowerArt },
  { title: "Reads What You Paste", text: "Postgres SQL or a Prisma schema.", Icon: ClipboardPasteIcon, Art: ChipArt },
  { title: "Ready to Copy", text: "Copy the code or export the file.", Icon: CopyIcon, Art: FilesArt },
  { title: "Ask About Any Card", text: "Chat about one table or one ORM.", Icon: MessageCircleIcon, Art: ChatArt },
  { title: "Relations Drawn for You", text: "See how your tables connect.", Icon: WorkflowIcon, Art: RelationsArt },
  { title: "Problems Flagged Early", text: "Missing indexes, unsupported types.", Icon: TriangleAlertIcon, Art: ChecksArt },
];

function FeatureIcon({ Icon }: { Icon: LucideIcon }) {
  return (
    <div className="flex items-center">
      <span className="relative flex size-12 shrink-0 items-center justify-center">
        <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className="absolute inset-0">
          <path
            d="M3 3h.01M45 3h.01M3 45h.01M45 45h.01"
            stroke="var(--border)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="24" cy="24" r="20" stroke="var(--border)" />
          {/* Two short arcs, which turn when the feature is hovered. */}
          <circle
            cx="24"
            cy="24"
            r="16.5"
            stroke="var(--primary)"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeDasharray="13 38.84"
            className="origin-center -rotate-60 transition-transform duration-700 ease-out group-hover:rotate-120 motion-reduce:transition-none"
          />
        </svg>
        <Icon className="size-4.5" strokeWidth={1.6} aria-hidden="true" />
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-linear-to-r from-border to-transparent" />
    </div>
  );
}

const CORNERS = [
  "-top-px -left-px border-t border-l",
  "-top-px -right-px border-t border-r",
  "-bottom-px -left-px border-b border-l",
  "-right-px -bottom-px border-r border-b",
];

export function Features() {
  return (
    <section id="features" className="features-grid border-t px-4 py-24 sm:px-6">
      <h2 className="mx-auto mb-12 max-w-2xl text-center font-display text-[clamp(2.25rem,4.6vw,3.75rem)] leading-none font-medium tracking-[-0.02em] text-balance">
        paste it once. read it everywhere.
      </h2>
      <div className="relative mx-auto max-w-6xl border bg-white p-3 sm:p-5">
        {CORNERS.map((corner) => (
          <span
            key={corner}
            aria-hidden="true"
            className={`absolute size-2.5 border-foreground/70 ${corner}`}
          />
        ))}
        <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ title, text, Icon, Art }) => (
            <li key={title} className="group flex flex-col">
              <div className="px-2 py-4">
                <Art />
              </div>
              <div className="mt-auto rounded-2xl border bg-white p-6 transition-colors group-hover:border-foreground/20">
                <FeatureIcon Icon={Icon} />
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-base text-foreground/60">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
