import type { Index } from "./types";

export function words(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+|\s+/)
    .filter(Boolean);
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** Identifiers can't start with a digit. */
const safe = (name: string, prefix: string) =>
  /^[A-Za-z_]/.test(name) ? name : prefix + name;

export function pascal(name: string) {
  return safe(
    words(name)
      .map((word) => capital(/[a-z]/.test(word) ? word : word.toLowerCase()))
      .join(""),
    "T"
  );
}

export function camel(name: string) {
  const [first = "", ...rest] = words(name);
  return safe(
    first.toLowerCase() + rest.map((word) => capital(word.toLowerCase())).join(""),
    "c"
  );
}

export function snake(name: string) {
  return safe(
    words(name)
      .map((word) => word.toLowerCase())
      .join("_"),
    "c_"
  );
}

/** Returns a function that hands out names, adding a number to repeats. */
export function uniqueNames(taken: Iterable<string> = []) {
  const used = new Set(taken);
  return (name: string) => {
    let next = name;
    for (let n = 2; used.has(next); n++) next = `${name}${n}`;
    used.add(next);
    return next;
  };
}

export function defaultIndexName(table: string, index: Index) {
  return `${table}_${index.columns.join("_")}_${index.unique ? "key" : "idx"}`;
}
