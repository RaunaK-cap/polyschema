/** Draws a butterfly, then reads it back as particles. */

export type Palette = {
  /** From the body to the wing edge. */
  wing: [string, string, string];
  edge: string;
  spot: string;
  tail?: boolean;
};

export const PALETTES: Palette[] = [
  { wing: ["#ffd23f", "#ff8c1a", "#f0480f"], edge: "#2a1410", spot: "#fff3d6" },
  { wing: ["#8be9ff", "#2f8cff", "#2447f5"], edge: "#0c1440", spot: "#e3f4ff" },
  { wing: ["#ffc2e6", "#ff5fb0", "#c026d3"], edge: "#3b0a45", spot: "#fff0fa" },
  { wing: ["#fff27a", "#f7d416", "#7ccf2b"], edge: "#1c2b12", spot: "#fffde0", tail: true },
  { wing: ["#b6ffe2", "#1fd6a5", "#0891b2"], edge: "#06303a", spot: "#eafff8", tail: true },
  { wing: ["#ffb199", "#ff4d5e", "#8b3dff"], edge: "#2a0f3d", spot: "#ffe9e3" },
];

/** Tiles across the wingspan. */
export const GRID = 28;

function forewing(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0.03, -0.14);
  ctx.bezierCurveTo(0.24, -0.5, 0.62, -0.8, 0.98, -0.74);
  ctx.bezierCurveTo(1.04, -0.46, 0.92, -0.08, 0.7, 0.12);
  ctx.bezierCurveTo(0.46, 0.2, 0.16, 0.14, 0.03, 0.1);
  ctx.closePath();
}

function hindwing(ctx: CanvasRenderingContext2D, tail?: boolean) {
  ctx.beginPath();
  ctx.moveTo(0.03, 0);
  ctx.bezierCurveTo(0.42, 0.02, 0.76, 0.12, 0.72, 0.42);
  ctx.bezierCurveTo(0.7, 0.64, 0.6, 0.74, 0.48, 0.72);
  if (tail) {
    ctx.bezierCurveTo(0.56, 0.84, 0.6, 0.94, 0.54, 0.98);
    ctx.bezierCurveTo(0.42, 0.98, 0.42, 0.8, 0.36, 0.7);
  }
  ctx.bezierCurveTo(0.24, 0.68, 0.08, 0.5, 0.03, 0.3);
  ctx.closePath();
}

function drawWing(ctx: CanvasRenderingContext2D, palette: Palette, path: () => void) {
  const fill = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1.15);
  fill.addColorStop(0, palette.wing[0]);
  fill.addColorStop(0.45, palette.wing[1]);
  fill.addColorStop(0.95, palette.wing[2]);
  ctx.save();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = palette.edge;
  // Veins fan out from the body.
  ctx.lineWidth = 0.022;
  ctx.globalAlpha = 0.75;
  for (let i = 0; i < 9; i++) {
    const angle = -1.15 + i * 0.3;
    ctx.beginPath();
    ctx.moveTo(0.03, 0);
    ctx.quadraticCurveTo(
      Math.cos(angle) * 0.6,
      Math.sin(angle) * 0.5,
      Math.cos(angle) * 1.4,
      Math.sin(angle) * 1.4
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  path();
  ctx.lineWidth = 0.2;
  ctx.stroke();
  ctx.restore();
}

function draw(palette: Palette) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GRID;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(GRID / 2.1, 0, 0, GRID / 2.1, GRID / 2, GRID / 2);
  ctx.lineCap = "round";
  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(side, 1);
    drawWing(ctx, palette, () => hindwing(ctx, palette.tail));
    drawWing(ctx, palette, () => forewing(ctx));
    ctx.fillStyle = palette.spot;
    for (const [x, y, r] of [
      [0.91, -0.63, 0.032],
      [0.92, -0.46, 0.03],
      [0.87, -0.28, 0.03],
      [0.78, -0.1, 0.028],
      [0.65, 0.4, 0.03],
      [0.6, 0.55, 0.03],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(0.02, -0.26);
    ctx.quadraticCurveTo(0.06, -0.6, 0.24, -0.84);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = palette.edge;
  ctx.beginPath();
  ctx.ellipse(0, 0.08, 0.065, 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  return ctx.getImageData(0, 0, GRID, GRID).data;
}

export type Particle = {
  x: number;
  y: number;
  /** 0 at the edge of the wing, 1 well inside it. */
  depth: number;
  color: [number, number, number];
};

/** On a dark page the darkest colours would vanish, so this brightens only those. */
export function forTheme([r, g, b]: Particle["color"], dark: boolean): Particle["color"] {
  if (!dark) return [r, g, b];
  const light = 0.299 * r + 0.587 * g + 0.114 * b;
  const share = Math.max(0, Math.min(1, (light - 0.08) / 0.27));
  const boost = 2.8 - 1.8 * share;
  return [Math.min(1, r * boost), Math.min(1, g * boost), Math.min(1, b * boost)];
}

export function butterflyParticles(palette: Palette): Particle[] {
  const pixels = draw(palette);
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < GRID && y < GRID && pixels[(y * GRID + x) * 4 + 3] > 110;
  const particles: Particle[] = [];
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      if (!solid(x, y)) continue;
      let near = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (solid(x + dx, y + dy)) near++;
      const i = (y * GRID + x) * 4;
      particles.push({
        x: ((x + 0.5) / GRID) * 2 - 1,
        y: ((y + 0.5) / GRID) * 2 - 1,
        depth: Math.max(0, Math.min(1, (near / 9 - 0.3) / 0.6)),
        color: [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255],
      });
    }
  return particles;
}
