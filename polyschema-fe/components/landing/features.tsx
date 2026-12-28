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
  { title: "ten versions at once", text: "TypeScript, Python, Rust, Go and SQL.", Icon: LayersIcon, Art: TowerArt },
  { title: "reads what you paste", text: "Postgres SQL or a Prisma schema.", Icon: ClipboardPasteIcon, Art: ChipArt },
  { title: "ready to copy", text: "Copy the code or export the file.", Icon: CopyIcon, Art: FilesArt },
  { title: "ask about any card", text: "Chat about one table or one version.", Icon: MessageCircleIcon, Art: ChatArt },
  { title: "relations drawn for you", text: "See how your tables connect.", Icon: WorkflowIcon, Art: RelationsArt },
  { title: "problems flagged early", text: "Missing indexes, unsupported types.", Icon: TriangleAlertIcon, Art: ChecksArt },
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

export function Features() {
  return (
    <section id="features" className="px-6 py-24">
      <h2 className="mx-auto mb-12 max-w-2xl text-center font-display text-[clamp(2.25rem,4.6vw,3.75rem)] leading-none font-medium tracking-[-0.02em] text-balance">
        paste it once. read it everywhere.
      </h2>
      <div className="mx-auto max-w-5xl">
        <ul className="grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ title, text, Icon, Art }) => (
            <li key={title} className="group flex flex-col">
              <div className="mb-5">
                <Art />
              </div>
              <div className="mt-auto">
                <FeatureIcon Icon={Icon} />
                <h3 className="mt-3 font-display text-[1.375rem] leading-tight font-medium">{title}</h3>
                <p className="mt-1 text-sm text-foreground/55">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
