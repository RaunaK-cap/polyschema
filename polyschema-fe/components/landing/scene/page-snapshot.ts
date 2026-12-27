/** Turns whatever is on screen into coloured specks, by repainting it small. */

export type Speck = { x: number; y: number; r: number; g: number; b: number; size: number };
type Box = { left: number; top: number; right: number; bottom: number };

/** Screen pixels per speck. */
const STEP = 2;
/** How far from the paper a pixel must be to earn a speck, out of 255. */
const VISIBLE = 18;
const SKIP = "svg, canvas:not([data-snapshot]), script, style, noscript, nextjs-portal, [data-page-transition]";

export const paperColor = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();

const overlap = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});
const isEmpty = (box: Box) => box.right <= box.left || box.bottom <= box.top;

function paintBox(ctx: CanvasRenderingContext2D, rect: DOMRect, style: CSSStyleDeclaration) {
  ctx.beginPath();
  ctx.roundRect(rect.left, rect.top, rect.width, rect.height, parseFloat(style.borderRadius) || 0);
  ctx.fillStyle = style.backgroundColor;
  ctx.fill();
  if (parseFloat(style.borderTopWidth) === 0) return;
  ctx.strokeStyle = style.borderTopColor;
  ctx.lineWidth = STEP;
  if (parseFloat(style.borderLeftWidth) > 0) ctx.stroke();
  else ctx.strokeRect(rect.left, rect.top, rect.width, 0);
}

function setFont(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration) {
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  ctx.fillStyle = style.color;
  ctx.textBaseline = "middle";
}

function paintText(ctx: CanvasRenderingContext2D, node: Text) {
  const range = document.createRange();
  const draw = (start: number, end: number) => {
    range.setStart(node, start);
    range.setEnd(node, end);
    const rect = range.getBoundingClientRect();
    const text = node.data.slice(start, end);
    const width = ctx.measureText(text).width;
    if (!width || !rect.width) return;
    ctx.save();
    ctx.translate(rect.left, rect.top + rect.height / 2);
    // The canvas zooms its cards, so match the size the text has on screen.
    ctx.scale(rect.width / width, rect.width / width);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  // Text can wrap, so place it word by word.
  for (const word of node.data.matchAll(/\S+/g)) draw(word.index, word.index + word[0].length);
}

function paintField(
  ctx: CanvasRenderingContext2D,
  field: HTMLTextAreaElement,
  rect: DOMRect,
  style: CSSStyleDeclaration
) {
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
  const left = rect.left + parseFloat(style.paddingLeft);
  const top = rect.top + parseFloat(style.paddingTop) - field.scrollTop;
  ctx.globalAlpha = field.value ? 1 : 0.45;
  (field.value || field.placeholder)
    .split("\n")
    .forEach((line, index) => ctx.fillText(line, left, top + (index + 0.5) * lineHeight));
}

function paintPage(ctx: CanvasRenderingContext2D) {
  const screen: Box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  /** The part of the screen each element's children can show in. */
  const clips = new Map<Element, Box>([[document.body, screen]]);
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) =>
      node instanceof Element &&
      (node.matches(SKIP) ||
        !node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
  );

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const clip = clips.get(node.parentElement!) ?? screen;
    const element = node instanceof Element ? node : node.parentElement!;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (node instanceof Element)
      clips.set(node, style.overflowX === "visible" ? clip : overlap(clip, rect));
    if (isEmpty(clip)) continue;
    // Inline text can spill out of its element's box, so only boxes are checked here.
    if (node instanceof Element && isEmpty(overlap(clip, rect))) continue;
    if (node instanceof Text && !node.data.trim()) continue;

    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.left, clip.top, clip.right - clip.left, clip.bottom - clip.top);
    ctx.clip();
    if (node instanceof Element) paintBox(ctx, rect, style);
    if (node instanceof HTMLCanvasElement && node.width > 0)
      ctx.drawImage(node, rect.left, rect.top, rect.width, rect.height);
    if (node instanceof HTMLTextAreaElement || node instanceof Text) setFont(ctx, style);
    if (node instanceof HTMLTextAreaElement) paintField(ctx, node, rect, style);
    else if (node instanceof Text) paintText(ctx, node);
    ctx.restore();
  }
}

/** Up to `limit` specks of the current screen, in random order. */
export function snapshotPage(limit: number): Speck[] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(innerWidth / STEP);
  canvas.height = Math.ceil(innerHeight / STEP);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.fillStyle = paperColor();
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const paper = ctx.getImageData(0, 0, 1, 1).data;
  ctx.scale(1 / STEP, 1 / STEP);
  paintPage(ctx);

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const inked: number[] = [];
  for (let i = 0; i < data.length; i += 4)
    if (
      Math.abs(data[i] - paper[0]) > VISIBLE ||
      Math.abs(data[i + 1] - paper[1]) > VISIBLE ||
      Math.abs(data[i + 2] - paper[2]) > VISIBLE
    )
      inked.push(i);

  const count = Math.min(limit, inked.length);
  // Fewer specks than pixels: make each one bigger, so the page keeps its weight.
  const size = STEP * Math.min(1.7, Math.sqrt(inked.length / Math.max(1, count)));
  return Array.from({ length: count }, (_, index) => {
    const pick = index + Math.floor(Math.random() * (inked.length - index));
    [inked[index], inked[pick]] = [inked[pick], inked[index]];
    const i = inked[index];
    const pixel = i / 4;
    return {
      x: ((pixel % canvas.width) + 0.5) * STEP,
      y: (Math.floor(pixel / canvas.width) + 0.5) * STEP,
      r: data[i] / 255,
      g: data[i + 1] / 255,
      b: data[i + 2] / 255,
      size,
    };
  });
}
