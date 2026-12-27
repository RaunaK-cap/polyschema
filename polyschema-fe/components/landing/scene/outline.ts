/** Finds the points that make up the headline and the input's outline. */

export type OutlinePoint = { x: number; y: number; shade: number };

const STEP = 1.5;
/** Room around a line for letters that reach past its box, in pixels. */
const BLEED = 16;

function textPoints(line: HTMLElement, origin: DOMRect): OutlinePoint[] {
  const box = line.getBoundingClientRect();
  const style = getComputedStyle(line);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((box.width + BLEED * 2) / STEP);
  canvas.height = Math.ceil((box.height + BLEED * 2) / STEP);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return [];
  ctx.scale(1 / STEP, 1 / STEP);
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  const text = line.textContent ?? "";
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText(text);
  ctx.fillText(text, BLEED, BLEED + (box.height - up - down) / 2 + up);

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const points: OutlinePoint[] = [];
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const alpha = data[(y * canvas.width + x) * 4 + 3];
      if (alpha > 60)
        points.push({
          x: box.left - origin.left - BLEED + (x + 0.5) * STEP,
          y: box.top - origin.top - BLEED + (y + 0.5) * STEP,
          shade: alpha / 255,
        });
    }
  return points;
}

function boxPoints(element: HTMLElement, origin: DOMRect): OutlinePoint[] {
  const box = element.getBoundingClientRect();
  const left = box.left - origin.left;
  const top = box.top - origin.top;
  const points: OutlinePoint[] = [];
  for (let x = 10; x < box.width - 10; x += STEP)
    points.push(
      { x: left + x, y: top, shade: 0.3 },
      { x: left + x, y: top + box.height, shade: 0.3 }
    );
  for (let y = 10; y < box.height - 10; y += STEP)
    points.push(
      { x: left, y: top + y, shade: 0.3 },
      { x: left + box.width, y: top + y, shade: 0.3 }
    );
  return points;
}

export function outlinePoints(root: HTMLElement): OutlinePoint[] {
  const origin = root.getBoundingClientRect();
  return [
    ...[...root.querySelectorAll<HTMLElement>("[data-particle-text]")].flatMap((line) =>
      textPoints(line, origin)
    ),
    ...[...root.querySelectorAll<HTMLElement>("[data-particle-box]")].flatMap((box) =>
      boxPoints(box, origin)
    ),
  ];
}
