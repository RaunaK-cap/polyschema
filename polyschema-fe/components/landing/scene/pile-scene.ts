import { isDark, onThemeChange } from "@/lib/theme";
import { butterflyParticles, forTheme, GRID, PALETTES, type Palette } from "./butterfly";
import { createPile } from "./pile";
import { GLYPHS } from "./shaders";

/** Sprites are drawn at this many pixels a tile, then scaled down. */
const TILE = 6;
const SPRITE = GRID * TILE;
const STEP = 1 / 60;

function newLayer(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d")! };
}

/** Draws one butterfly out of character tiles, plus its flat grey shadow. */
function sprite(palette: Palette, dark: boolean) {
  const { canvas, ctx } = newLayer(SPRITE, SPRITE);
  ctx.font = `600 ${TILE * 0.85}px ui-monospace, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const { x, y, depth, color } of butterflyParticles(palette)) {
    const seed = Math.random();
    const left = ((x + 1) / 2) * SPRITE;
    const top = ((y + 1) / 2) * SPRITE;
    const [r, g, b] = forTheme(color, dark).map((channel) => Math.min(255, channel * (0.9 + seed * 0.2) * 255));
    const solid = depth >= 0.3 + seed * 0.35;
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    if (solid) {
      ctx.fillRect(left - TILE / 2, top - TILE / 2, TILE - 0.4, TILE - 0.4);
      const light = 0.299 * r + 0.587 * g + 0.114 * b > 115;
      ctx.fillStyle = light ? "rgb(0 0 0 / 0.45)" : "rgb(255 255 255 / 0.5)";
    }
    // The first five characters are light ones, for the edges.
    const glyph = solid ? 5 + Math.floor(Math.random() * 11) : Math.floor(Math.random() * 5);
    ctx.fillText(GLYPHS[glyph], left, top);
  }

  const shadow = newLayer(SPRITE, SPRITE);
  shadow.ctx.drawImage(canvas, 0, 0);
  shadow.ctx.globalCompositeOperation = "source-in";
  shadow.ctx.fillStyle = dark ? "rgb(0 0 0 / 0.4)" : "rgb(20 20 30 / 0.13)";
  shadow.ctx.fillRect(0, 0, SPRITE, SPRITE);
  return { wings: canvas, shadow: shadow.canvas };
}

/** Runs the pile inside `root`. Returns a function that stops it. */
export function startPileScene(root: HTMLElement, canvas: HTMLCanvasElement, still: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const drawSprites = () => PALETTES.map((palette) => sprite(palette, isDark()));
  let sprites = drawSprites();
  const ratio = Math.min(devicePixelRatio, 1.5);
  let width = root.clientWidth;
  let height = root.clientHeight;
  const pile = createPile(width || innerWidth, PALETTES.length);

  let frame = 0;
  let last = 0;
  let spare = 0;
  let visible = false;

  function draw() {
    ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx!.clearRect(0, 0, width, height);
    for (const { x, y, scale, angle, open, palette, delay } of pile.bodies) {
      if (delay > 0) continue;
      const cos = Math.cos(angle) * ratio;
      const sin = Math.sin(angle) * ratio;
      const place = (image: HTMLCanvasElement, left: number, top: number) => {
        // Narrowing the drawing folds both wings, since it is symmetrical.
        ctx!.setTransform(cos * open, sin * open, -sin, cos, left * ratio, top * ratio);
        ctx!.drawImage(image, -scale, -scale, scale * 2, scale * 2);
      };
      place(sprites[palette].shadow, x + scale * 0.2, y + scale * 0.16);
      place(sprites[palette].wings, x, y);
    }
  }

  function tick(now: number) {
    // Fixed steps keep the pile steady whatever the frame rate is.
    spare = Math.min(spare + (now - last) / 1000, STEP * 3);
    last = now;
    let moving = true;
    for (; spare >= STEP && moving; spare -= STEP) moving = pile.step(STEP, width, height);
    draw();
    // Once everything lies still there is nothing to draw until someone comes near.
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (still || frame || !visible) return;
    last = performance.now();
    spare = 0;
    frame = requestAnimationFrame(tick);
  }

  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function resize() {
    width = root.clientWidth;
    height = root.clientHeight;
    if (!width || !height) return;
    pile.resize(width);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (still) for (let i = 0; i < 1200 && pile.step(STEP, width, height); i++);
    draw();
    wake();
  }

  function onPointer(event: PointerEvent) {
    if (still) return;
    const box = canvas.getBoundingClientRect();
    if (pile.startle(event.clientX - box.left, event.clientY - box.top)) wake();
  }

  const stopTheme = onThemeChange(() => {
    sprites = drawSprites();
    draw();
  });
  const resizer = new ResizeObserver(resize);
  resizer.observe(root);
  // They start to fall when the footer comes into view, and stop when it leaves.
  const watcher = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else rest();
    },
    { threshold: 0.2 }
  );
  watcher.observe(root);
  root.addEventListener("pointermove", onPointer);
  root.addEventListener("pointerdown", onPointer);

  return () => {
    rest();
    stopTheme();
    resizer.disconnect();
    watcher.disconnect();
    root.removeEventListener("pointermove", onPointer);
    root.removeEventListener("pointerdown", onPointer);
  };
}
