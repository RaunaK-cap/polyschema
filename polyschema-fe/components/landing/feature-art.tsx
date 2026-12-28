import type { ReactNode } from "react";
import {
  DatabaseIcon,
  KeyRoundIcon,
  LinkIcon,
  ListIcon,
  SendIcon,
  TableIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
  FileTextIcon,
  type LucideIcon,
} from "lucide-react";
import { gear, iso, lieFlat, line, plate } from "./isometric";

const INK = "var(--art-ink)";
const LINE = "var(--art-line)";
const FAINT = "var(--art-faint)";
const BLUE = "var(--art-blue)";
const TINT = "var(--art-tint)";

function Art({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 320 270"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="mx-auto block w-full max-w-sm font-display font-medium"
    >
      {children}
    </svg>
  );
}

function Slab({
  x = 0,
  y = 0,
  z = 0,
  half,
  height,
  stroke = LINE,
}: {
  x?: number;
  y?: number;
  z?: number;
  half: number;
  height: number;
  stroke?: string;
}) {
  const top = plate(x, y, z + height, half);
  const bottom = plate(x, y, z, half);
  return (
    <g fill="var(--art-surface)" stroke={stroke}>
      <path d={bottom.path} />
      <path d={line([top.left, bottom.left, bottom.right, top.right])} stroke="none" />
      <path d={line([top.left, bottom.left])} />
      <path d={line([top.right, bottom.right])} />
      <path d={top.path} />
    </g>
  );
}

/** Loose specks, like the ones the page is built from. */
function Specks({ places }: { places: [number, number][] }) {
  return places.map(([x, y], index) => (
    <rect key={index} x={x} y={y} width="2" height="2" fill={index % 3 ? FAINT : INK} />
  ));
}

const TARGETS = [
  { x: 120, y: -118, start: -28, turn: 80, label: "P" },
  { x: 142, y: -42, start: -8, turn: 98, label: "R" },
  { x: 150, y: 36, start: 12, turn: 82, label: "C" },
];

/** One schema goes in at the top, and versions such as Prisma, Rust and Convex come out below. */
export function TowerArt() {
  const wall = plate(0, 0, 0, 34, 6);
  const lid = plate(0, 0, 122, 34, 6);
  return (
    <Art>
      <Specks
        places={[[30, 60], [52, 122], [24, 178], [170, 34], [214, 62], [262, 40], [288, 104], [196, 104], [60, 236], [298, 176]]}
      />
      <g transform="translate(84 162) scale(0.8)">
        {TARGETS.map(({ x, y, start, turn, label }) => (
          <g key={label}>
            {[-4, 4].map((offset) => {
              // Both lines of a wire stay the same distance apart round a corner.
              const corner = turn + (y < start ? offset : -offset);
              return (
                <path
                  key={offset}
                  stroke={LINE}
                  d={line([
                    iso(48, start + offset),
                    iso(corner, start + offset),
                    iso(corner, y + offset),
                    iso(x, y + offset),
                  ])}
                />
              );
            })}
          </g>
        ))}
        {TARGETS.map(({ x, y, label }, index) => (
          <g key={label}>
            <Slab x={x} y={y} half={21} height={9} stroke={index === 1 ? BLUE : FAINT} />
            <text
              transform={lieFlat(x, y, 9)}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="21"
              fill={index === 1 ? BLUE : INK}
            >
              {label}
            </text>
          </g>
        ))}

        <Slab half={48} height={16} stroke={INK} />
        <g transform="translate(0 -16)">
          <path d={wall.path} stroke={LINE} />
          <path
            d={`${line([lid.left, wall.left, wall.right, lid.right])}Z`}
            fill={BLUE}
            fillOpacity="0.035"
          />
          <path d={line([lid.left, wall.left])} stroke={LINE} />
          <path d={line([lid.right, wall.right])} stroke={LINE} />
          <path d={line([iso(34, 34, 0), iso(34, 34, 122)])} stroke={LINE} strokeDasharray="2 5" />
          <g stroke={BLUE} fill="var(--art-surface)" strokeWidth="1.3">
            <path d="M-20 -40L4 -18L-18 4M4 -18L26 -34" />
            <circle cx="-20" cy="-40" r="6" />
            <circle cx="26" cy="-34" r="4" />
            <circle cx="4" cy="-18" r="9" fill={TINT} />
            <circle cx="-18" cy="4" r="5" />
          </g>
        </g>
        <Slab z={122} half={48} height={16} stroke={INK} />
        <g transform="translate(0 -138)" stroke={INK} fill="var(--art-surface)">
          <path d="M-13 -9v9c0 3.6 5.8 6.5 13 6.5s13-2.9 13-6.5v-9" />
          <ellipse cy="-9" rx="13" ry="6.5" fill={INK} />
        </g>
      </g>
    </Art>
  );
}

/** Which dots on the chip light up: two small tables with a link between them. */
const DOTS = ["1110000", "1010000", "1111100", "0000100", "0000111", "0000101", "0000111"];

const WING =
  "M2 -10C14 -44 44 -62 66 -56C71 -36 62 -10 44 0C54 6 52 26 38 32C22 36 8 20 2 6Z";

export function ChipArt() {
  const traces = [-36, -18, 0, 18, 36];
  return (
    <Art>
      <Specks
        places={[[40, 40], [84, 22], [246, 26], [286, 70], [26, 96], [300, 128], [64, 74], [262, 92]]}
      />
      <g transform="translate(160 178)">
        {traces.map((offset, index) => {
          const reach = 96 + (index % 2) * 26;
          const bend = offset * 1.7;
          return [1, -1].map((side) => (
            <g key={`${offset}${side}`} stroke={LINE} fill="var(--art-surface)">
              <path
                fill="none"
                d={line([
                  iso(side * 58, offset),
                  iso(side * 80, offset),
                  iso(side * 92, bend),
                  iso(side * reach, bend),
                ])}
              />
              <path
                fill="none"
                d={line([
                  iso(offset, side * 58),
                  iso(offset, side * 80),
                  iso(bend, side * 92),
                  iso(bend, side * reach),
                ])}
              />
              <circle cx={iso(side * reach, bend)[0]} cy={iso(side * reach, bend)[1]} r="2.5" />
              <circle cx={iso(bend, side * reach)[0]} cy={iso(bend, side * reach)[1]} r="2.5" />
            </g>
          ));
        })}
        <Slab half={62} height={14} stroke={INK} />
        <path d={plate(0, 0, 14, 44, 10).path} stroke={LINE} fill="var(--art-panel)" />
        {DOTS.flatMap((row, y) =>
          [...row].map((dot, x) => {
            const [left, top] = iso((x - 3) * 11, (y - 3) * 11, 14);
            return (
              <ellipse
                key={`${x}${y}`}
                cx={left}
                cy={top}
                rx="2.8"
                ry="1.7"
                fill={dot === "1" ? BLUE : LINE}
              />
            );
          })
        )}
      </g>
      <g transform="translate(160 84)">
        {[1, -1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`} stroke={INK} strokeWidth="1.3">
            <path d={WING} fill="var(--art-surface)" />
            <path
              stroke={FAINT}
              strokeWidth="1"
              d="M3 -4C18 -16 40 -34 60 -48M3 -2C22 -10 42 -18 62 -26M3 0C18 0 32 0 44 0M3 2C14 8 28 16 44 20"
            />
            <path d="M42 -48C50 -52 58 -53 62 -51C64 -42 62 -32 58 -24" stroke={BLUE} />
            <circle cx="38" cy="18" r="4" stroke={BLUE} fill={TINT} />
            <path d="M1 -16C4 -30 10 -38 18 -42" />
          </g>
        ))}
        <ellipse cy="-1" rx="3.5" ry="17" fill="var(--art-surface)" stroke={INK} strokeWidth="1.3" />
      </g>
    </Art>
  );
}

function Pill({
  x,
  y,
  width,
  children,
  active,
}: {
  x: number;
  y: number;
  width: number;
  children?: string;
  active?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width={width}
        height="26"
        rx="13"
        fill={active ? TINT : "var(--art-surface)"}
        stroke={active ? BLUE : LINE}
        strokeWidth={active ? 1.4 : 1}
      />
      <text x="15" y="17" fontSize="11" fill={active ? BLUE : INK} className="font-mono" fontFamily="monospace">
        {children}
      </text>
    </g>
  );
}

function Gear({ x, y, size }: { x: number; y: number; size: number }) {
  const shape = gear(9, size, size * 0.8);
  return (
    <g transform={`translate(${x} ${y})`} stroke={LINE} fill="var(--art-surface)">
      {/* Squashing a flat gear makes it lie down. */}
      <path d={shape} transform="translate(0 14) scale(1 0.55)" />
      {/* Stacked copies fill in the sides. */}
      {Array.from({ length: 13 }, (_, index) => (
        <path
          key={index}
          d={shape}
          transform={`translate(0 ${13 - index}) scale(1 0.55)`}
          stroke="var(--art-side)"
          fill="var(--art-side)"
        />
      ))}
      <path d={shape} transform="scale(1 0.55)" />
      <ellipse rx={size * 0.42} ry={size * 0.23} />
    </g>
  );
}

export function FilesArt() {
  return (
    <Art>
      <Specks
        places={[[34, 44], [70, 92], [120, 26], [286, 150], [30, 142], [196, 24], [262, 176], [96, 210]]}
      />
      <Gear x={128} y={218} size={50} />
      <Gear x={234} y={234} size={42} />
      <g transform="translate(0 20) rotate(-27 160 130)">
        <Pill x={120} y={20} width={190}>
          CREATE TABLE posts
        </Pill>
        <Pill x={34} y={60} width={134} />
        <Pill x={180} y={60} width={132}>
          schema.prisma
        </Pill>
        <Pill x={16} y={100} width={148} active>
          copy schema.ts
        </Pill>
        <Pill x={196} y={100} width={120}>
          models.py
        </Pill>
        <Pill x={140} y={140} width={170} />
      </g>
      <path
        transform="translate(166 136)"
        d="M0 0L6 22L11 13L21 10Z"
        fill="var(--art-surface)"
        stroke={BLUE}
        strokeWidth="1.5"
      />
    </Art>
  );
}

const CHAT: { text: string; width: number; answer?: boolean }[] = [
  { text: "Which table needs an index?", width: 176 },
  { text: "Look at posts.author_id", width: 150 },
  { text: "It has no index. Add one?", width: 172, answer: true },
  { text: "Yes, show me how", width: 122 },
];

export function ChatArt() {
  return (
    <Art>
      {CHAT.map(({ text, width, answer }, index) => {
        const y = 26 + index * 44;
        const color = answer ? BLUE : LINE;
        return (
          <g key={text} transform={`translate(28 ${y})`}>
            <path d={`M${58 + width} 15H264`} stroke={LINE} />
            <circle cx="15" cy="15" r="15" fill="var(--art-surface)" stroke={color} />
            {answer ? (
              <DatabaseIcon x="8" y="8" size={14} color={BLUE} strokeWidth={1.6} />
            ) : (
              <UserIcon x="8" y="8" size={14} color={FAINT} strokeWidth={1.6} />
            )}
            <path
              d={`M44 0H${32 + width}a15 15 0 0 1 0 30H44a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z`}
              fill={answer ? TINT : "var(--art-surface)"}
              stroke={color}
              strokeWidth={answer ? 1.4 : 1}
            />
            <text x="53" y="19.5" fontSize="14" fill={answer ? BLUE : FAINT}>
              {text}
            </text>
          </g>
        );
      })}
      <g transform="translate(28 210)">
        <rect width="164" height="36" rx="18" fill="var(--art-surface)" stroke={LINE} />
        <text x="17" y="22.5" fontSize="14.5" fill={INK}>
          Ask about posts...
        </text>
        <SendIcon x="134" y="10" size={16} color={INK} strokeWidth={1.5} />
      </g>
    </Art>
  );
}

const AROUND: LucideIcon[] = [UsersIcon, FileTextIcon, TagIcon, KeyRoundIcon, ListIcon, LinkIcon];

export function RelationsArt() {
  const places = AROUND.map((Icon, index) => {
    const angle = ((index * 60 - 120) * Math.PI) / 180;
    return {
      Icon,
      x: Number((160 + Math.cos(angle) * 88).toFixed(2)),
      y: Number((135 + Math.sin(angle) * 88).toFixed(2)),
    };
  });
  return (
    <Art>
      <circle cx="160" cy="135" r="88" stroke={LINE} strokeDasharray="2 6" />
      {places.map(({ x, y }, index) => (
        <path
          key={index}
          d={`M160 135L${x} ${y}`}
          stroke={index === 1 ? BLUE : LINE}
          strokeDasharray={index === 1 ? "4 4" : undefined}
        />
      ))}
      {places.map(({ Icon, x, y }, index) => (
        <g key={index}>
          <circle cx={x} cy={y} r="31" fill="var(--art-surface)" stroke={LINE} />
          <Icon x={x - 10} y={y - 10} size={20} color={INK} strokeWidth={1.4} />
        </g>
      ))}
      <circle cx="160" cy="135" r="36" fill={TINT} stroke={BLUE} strokeWidth="1.4" />
      <TableIcon x="148" y="123" size={24} color={BLUE} strokeWidth={1.5} />
    </Art>
  );
}

/** How much of each column is checked is only for show; the table names match the example. */
const CHECKS = [
  { table: "users", fill: 108 },
  { table: "tags", fill: 168 },
  { table: "posts", fill: 82, flagged: true },
  { table: "likes", fill: 142 },
];

export function ChecksArt() {
  return (
    <Art>
      {CHECKS.map(({ table, fill, flagged }, index) => (
        <g key={table} transform={`translate(${40 + index * 64} 28)`}>
          <rect width="52" height="212" rx="12" fill="var(--art-surface)" stroke={LINE} />
          <rect
            x="5"
            y="5"
            width="42"
            height={fill}
            rx="8"
            fill={flagged ? TINT : "var(--art-surface)"}
            stroke={flagged ? BLUE : LINE}
            strokeWidth={flagged ? 1.4 : 1}
          />
          <text
            x="26"
            y="24"
            textAnchor="middle"
            fontSize="15"
            fill={flagged ? BLUE : INK}
          >
            {table}
          </text>
        </g>
      ))}
      <path d="M36 122H296" stroke={BLUE} strokeDasharray="5 5" />
      <path d="M20 117h8l6 5-6 5h-8Z" fill="var(--art-surface)" stroke={BLUE} />
      <g transform="translate(194 109)">
        <circle r="13" cy="13" fill="var(--art-surface)" stroke={BLUE} strokeWidth="1.4" />
        <path d="M0 7v7M0 18.5v.1" stroke={BLUE} strokeWidth="2" />
      </g>
    </Art>
  );
}
