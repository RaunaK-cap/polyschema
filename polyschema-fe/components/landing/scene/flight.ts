/** Moves the butterflies: each one wanders between random spots on its own. */

/** Where each butterfly starts, as a share of the page, and how big and quick it is. */
const FLYERS = [
  { x: 0.16, y: 0.26, size: 1, speed: 74, beat: 7 },
  { x: 0.82, y: 0.22, size: 1.15, speed: 62, beat: 6.2 },
  { x: 0.9, y: 0.68, size: 0.85, speed: 86, beat: 8.4 },
  { x: 0.66, y: 0.82, size: 1.05, speed: 68, beat: 6.6 },
  { x: 0.1, y: 0.7, size: 0.9, speed: 80, beat: 7.7 },
  { x: 0.42, y: 0.12, size: 0.75, speed: 92, beat: 9 },
];
export const BUTTERFLIES = FLYERS.length;

/** How far a butterfly tilts into its turn, in radians. */
const MAX_LEAN = 0.6;
/** Seconds before it changes its mind, even if it hasn't arrived. */
const PATIENCE = [1.6, 4.5] as const;

const between = (low: number, high: number) => low + Math.random() * (high - low);

type Spot = { x: number; y: number };

/** The headline and the input sit here. */
const behindText = ({ x, y }: Spot) => Math.abs(x - 0.5) < 0.24 && Math.abs(y - 0.5) < 0.28;

/** A random spot to fly to, on a route that mostly stays clear of the text. */
function pickSpot(from: Spot): Spot {
  let spot = from;
  for (let attempt = 0; attempt < 12; attempt++) {
    spot = { x: between(0.05, 0.95), y: between(0.08, 0.84) };
    const crosses = [0.25, 0.5, 0.75, 1].some((t) =>
      behindText({ x: from.x + (spot.x - from.x) * t, y: from.y + (spot.y - from.y) * t })
    );
    if (!crosses) break;
  }
  return spot;
}

export type Pose = { x: number; y: number; scale: number; lean: number; flap: number };

export function createFlock() {
  const flock = FLYERS.map((flyer, index) => ({
    ...flyer,
    vx: 0,
    vy: 0,
    lean: 0,
    /** Drives the wings and the bobbing. */
    phase: index * 1.7,
    goal: pickSpot(flyer),
    patience: between(...PATIENCE),
  }));

  return {
    /** Positions are shares of the page, so resizing the window keeps them in view. */
    move(delta: number, width: number, height: number, scale: number) {
      for (const one of flock) {
        one.patience -= delta;
        let dx = (one.goal.x - one.x) * width;
        let dy = (one.goal.y - one.y) * height;
        if (one.patience < 0 || Math.hypot(dx, dy) < scale) {
          one.goal = pickSpot(one);
          one.patience = between(...PATIENCE);
          dx = (one.goal.x - one.x) * width;
          dy = (one.goal.y - one.y) * height;
        }
        const far = Math.hypot(dx, dy) || 1;
        // Swerving and uneven speed make it flutter and not glide.
        const swerve = Math.sin(one.phase * 0.23) * 0.45;
        const speed = one.speed * (1 + 0.25 * Math.sin(one.phase * 0.31));
        let wantX = ((dx - dy * swerve) / far) * speed;
        let wantY = ((dy + dx * swerve) / far) * speed;
        for (const other of flock) {
          if (other === one) continue;
          const awayX = (one.x - other.x) * width;
          const awayY = (one.y - other.y) * height;
          const gap = Math.hypot(awayX, awayY) || 1;
          const crowding = Math.max(0, 1 - gap / (scale * 3));
          wantX += (awayX / gap) * crowding * speed * 2;
          wantY += (awayY / gap) * crowding * speed * 2;
        }
        const turn = Math.min(1, delta * 1.3);
        one.vx += (wantX - one.vx) * turn;
        one.vy += (wantY - one.vy) * turn;
        one.x += (one.vx * delta) / width;
        one.y += (one.vy * delta) / height;
        const lean = Math.max(-1, Math.min(1, one.vx / one.speed)) * MAX_LEAN;
        one.lean += (lean - one.lean) * Math.min(1, delta * 2);
        one.phase += one.beat * delta;
      }
    },
    pose(index: number, width: number, height: number, scale: number): Pose {
      const one = flock[index];
      return {
        x: one.x * width,
        // Each wingbeat lifts the body a little.
        y: one.y * height + Math.sin(one.phase) * scale * 0.08,
        scale: scale * one.size,
        lean: one.lean,
        flap: (0.5 - 0.5 * Math.cos(one.phase)) * 1.05,
      };
    },
  };
}
