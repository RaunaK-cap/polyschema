/** Lets butterflies flutter down, pile up, and take off when the cursor comes close. */

export type Resting = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Half the wingspan, in pixels. */
  scale: number;
  angle: number;
  /** The angle it tumbles into. */
  tilt: number;
  /** How wide the wings are open, from 0 to 1. */
  open: number;
  palette: number;
  /** Seconds until it joins the fall. */
  delay: number;
  /** Seconds of flight left after being startled. */
  air: number;
  phase: number;
  /** Wing position to settle into. Different ones make the pile look natural. */
  rest: number;
  touching: boolean;
};

const GRAVITY = 700;
/** The body is smaller than the wings, so wings overlap in the pile. */
const BODY = 0.56;
/** Keeps wing tips from sinking through the floor. */
const FOOT = 0.72;
const STARTLE = 78;
/** Slower than this, in pixels a second, counts as lying still. */
const STILL = 7;
const PASSES = 5;

const crowd = (width: number) => Math.round(Math.max(20, Math.min(72, width / 21)));

export function createPile(startWidth: number, palettes: number) {
  let pageWidth = startWidth;

  function newcomer(index: number): Resting {
    const width = pageWidth;
    const scale = (27 + Math.random() * 25) * (width < 640 ? 0.85 : 1);
    // Most land near the sides, which leaves the middle open.
    const side = 0.02 + Math.random() ** 1.3 * 0.47;
    return {
      x: (index % 2 ? side : 1 - side) * width,
      y: -scale,
      vx: 0,
      vy: 0,
      scale,
      angle: 0,
      tilt: (Math.random() - 0.5) * 3.6,
      open: 1,
      palette: Math.floor(Math.random() * palettes),
      delay: Math.random() * 1.8,
      air: 0,
      phase: Math.random() * 6,
      rest: 0.55 + Math.random() * 0.45,
      touching: false,
    };
  }

  const bodies = Array.from({ length: crowd(pageWidth) }, (_, index) => newcomer(index));

  function settle(width: number, height: number) {
    for (const body of bodies) {
      const reach = body.scale * BODY;
      if (body.air <= 0 && body.y > height - body.scale * FOOT) {
        body.y = height - body.scale * FOOT;
        body.touching = true;
      }
      body.x = Math.max(reach, Math.min(width - reach, body.x));
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        // Butterflies in the air pass over the others.
        if (a.delay > 0 || b.delay > 0 || a.air > 0 || b.air > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = (a.scale + b.scale) * BODY;
        const gap = Math.hypot(dx, dy) || 0.01;
        if (gap >= reach) continue;
        const push = ((reach - gap) / gap) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        a.touching = b.touching = true;
      }
  }

  return {
    bodies,
    /** Spreads the pile over the new width, and adds or removes butterflies to match. */
    resize(width: number) {
      for (const body of bodies) body.x *= width / pageWidth;
      pageWidth = width;
      const wanted = crowd(width);
      bodies.length = Math.min(bodies.length, wanted);
      while (bodies.length < wanted) bodies.push(newcomer(bodies.length));
    },
    /** Moves everything on by `delta` seconds. Returns false once all lie still. */
    step(delta: number, width: number, height: number) {
      let moving = false;
      const before = bodies.map(({ x, y }) => ({ x, y }));
      for (const body of bodies) {
        body.delay -= delta;
        if (body.delay > 0) {
          moving = true;
          continue;
        }
        body.touching = false;
        body.phase += delta * 16;
        if (body.air > 0) {
          body.air -= delta;
          body.vy += (-190 - body.vy) * delta * 5;
          body.vx += Math.sin(body.phase * 0.35) * 420 * delta;
        } else {
          body.vy += GRAVITY * delta;
          // Open wings slow the fall and make it sway.
          body.vy *= 1 - Math.min(1, delta * 2.4);
          body.vx += Math.sin(body.phase * 0.25) * 160 * delta;
          body.vx *= 1 - Math.min(1, delta * 1.5);
        }
        body.x += body.vx * delta;
        body.y += body.vy * delta;
        if (body.y < body.scale && body.air > 0) body.air = 0;
      }
      for (let pass = 0; pass < PASSES; pass++) settle(width, height);

      bodies.forEach((body, index) => {
        if (body.delay > 0) return;
        const grip = body.touching ? 0.55 : 1;
        body.vx = ((body.x - before[index].x) / delta) * grip;
        body.vy = ((body.y - before[index].y) / delta) * grip;
        const speed = Math.hypot(body.vx, body.vy);
        if (body.touching && speed < STILL) {
          // Lying still: hold the spot, so the pile doesn't creep.
          body.x = before[index].x;
          body.y = before[index].y;
          body.vx = body.vy = 0;
        } else moving = true;

        const flying = !body.touching;
        if (flying) {
          // Upright while flying up, tumbling while falling.
          const lean = body.air > 0 ? body.vx * 0.004 : body.tilt;
          body.angle += (lean - body.angle) * Math.min(1, delta * (body.air > 0 ? 5 : 1.6));
        }
        const open = flying ? 0.62 + 0.38 * Math.cos(body.phase) : body.rest;
        body.open += (open - body.open) * Math.min(1, delta * (flying ? 30 : 6));
        if (Math.abs(open - body.open) > 0.01) moving = true;
      });
      return moving;
    },
    /** Sends the butterflies near this point up and away. Returns whether any left. */
    startle(x: number, y: number) {
      let left = false;
      for (const body of bodies) {
        const dx = body.x - x;
        const gap = Math.hypot(dx, body.y - y);
        if (body.delay > 0 || body.air > 0 || gap > STARTLE) continue;
        body.air = 0.7 + Math.random() * 0.9;
        body.vx = (dx / (gap || 1)) * 150 + (Math.random() - 0.5) * 120;
        body.vy = -160;
        left = true;
      }
      return left;
    },
  };
}
