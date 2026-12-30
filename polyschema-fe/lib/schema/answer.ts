import type { Column, TargetId } from "./types";

/** The part of the canvas a message is about. */
export type Reference =
  | { kind: "schema"; label: string }
  | { kind: "output"; target: TargetId; label: string }
  | { kind: "table"; table: string; label: string };

export const sameReference = (a?: Reference | null, b?: Reference | null) =>
  a?.kind === b?.kind && a?.label === b?.label;

export function typeLabel({ type }: Column) {
  const name = type.kind === "enum" || type.kind === "unknown" ? type.name : type.kind;
  const args = type.args.length ? `(${type.args.join(",")})` : "";
  return `${name}${args}${type.array ? "[]" : ""}`;
}

/** A short form of what the column gets when nothing is given. */
export function defaultLabel({ default: value, updatedAt }: Column) {
  if (updatedAt) return "auto-updated";
  if (!value) return "";
  switch (value.kind) {
    case "now":
      return "= now";
    case "autoincrement":
      return "auto";
    case "db-uuid":
    case "app-uuid":
      return "= uuid";
    case "app-cuid":
      return "= cuid";
    default:
      return `= ${value.value}`;
  }
}
