import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearMipmapLinearFilter,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderer,
} from "three";
import { isDark, onThemeChange } from "@/lib/theme";
import { butterflyParticles, forTheme, GRID, PALETTES } from "./butterfly";
import { outlinePoints } from "./outline";
import type { Speck } from "./page-snapshot";
import { BUTTERFLIES, createFlock } from "./flight";
import {
  GLYPHS,
  outlineFragment,
  outlineVertex,
  tileFragment,
  tileVertex,
} from "./shaders";

/** When the specks have formed the page, in seconds. */
const BUILT = 1.35;
const FADE = 0.35;
const LOOSE_MARKS = 120;
/** 60 frames a second is smooth. Faster screens would only use more power. */
const FRAME_MS = 1000 / 60;

function glyphAtlas() {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size * GLYPHS.length;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.font = `600 ${size * 0.82}px ui-monospace, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  [...GLYPHS].forEach((glyph, index) =>
    ctx.fillText(glyph, (index + 0.5) * size, size * 0.54)
  );
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  // Smaller copies keep the characters from shimmering as they move.
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

function tileGeometry() {
  const position: number[] = [];
  const color: number[] = [];
  const scatter: number[] = [];
  const index: number[] = [];
  const add = (
    place: [number, number, number],
    rgb: [number, number, number],
    owner: number
  ) => {
    position.push(...place);
    color.push(...rgb);
    scatter.push(Math.random(), Math.random(), Math.random());
    index.push(owner);
  };
  for (let i = 0; i < BUTTERFLIES; i++)
    for (const particle of butterflyParticles(PALETTES[i % PALETTES.length]))
      add([particle.x, particle.y, particle.depth], particle.color, i);
  for (let i = 0; i < LOOSE_MARKS; i++) {
    // Squaring keeps most marks near the left and right edges.
    const inset = Math.random() ** 2 * 0.3;
    add([i % 2 ? inset : 1 - inset, Math.random(), 0], [0.35, 0.36, 0.4], -1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("aColor", new BufferAttribute(new Float32Array(color), 3));
  geometry.setAttribute("aScatter", new BufferAttribute(new Float32Array(scatter), 3));
  geometry.setAttribute("aIndex", new BufferAttribute(new Float32Array(index), 1));
  return geometry;
}

function outlineGeometry(root: HTMLElement) {
  const points = outlinePoints(root);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(points.flatMap(({ x, y }) => [x, y, 0])), 3)
  );
  geometry.setAttribute(
    "aShade",
    new BufferAttribute(new Float32Array(points.map(({ shade }) => shade)), 1)
  );
  geometry.setAttribute(
    "aScatter",
    new BufferAttribute(Float32Array.from({ length: points.length * 3 }, Math.random), 3)
  );
  return geometry;
}

let currentSpecks: (() => Speck[]) | null = null;

/** Where the butterflies' tiles are right now, or nothing if they aren't on screen. */
export const butterflySpecks = () => currentSpecks?.() ?? [];

/**
 * Runs the hero background. `onBuilt` fires when the specks have formed the page,
 * so the real headline and input can fade in. Returns a function that stops it.
 */
export function startHeroScene({
  root,
  host,
  still,
  onBuilt,
}: {
  root: HTMLElement;
  host: HTMLElement;
  /** Show one settled frame, for people who prefer reduced motion. */
  still: boolean;
  onBuilt: () => void;
}) {
  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: false,
    // Flat tiles need no depth buffer, which is as big as the picture itself.
    depth: false,
    powerPreference: "low-power",
  });
  const ratio = Math.min(window.devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio);
  host.append(renderer.domElement);

  const scene = new Scene();
  // One unit is one CSS pixel, with y pointing down like the page.
  const camera = new OrthographicCamera(0, 1, 0, 1, -1, 1);
  const size = new Vector2();
  const shared = { uIntro: { value: 0 }, uSize: { value: size }, uRatio: { value: ratio } };
  const poses = Array.from({ length: BUTTERFLIES }, () => new Vector4());
  const flaps = new Array<number>(BUTTERFLIES).fill(0);
  const flock = createFlock();
  const atlas = glyphAtlas();

  const tiles = new ShaderMaterial({
    uniforms: {
      ...shared,
      uTime: { value: 0 },
      uMark: { value: 6 },
      uDark: { value: 0 },
      uAtlas: { value: atlas },
      uPose: { value: poses },
      uFlap: { value: flaps },
    },
    vertexShader: tileVertex,
    fragmentShader: tileFragment,
    transparent: true,
    depthTest: false,
  });
  const outline = new ShaderMaterial({
    uniforms: { ...shared, uFade: { value: 1 }, uInk: { value: 0 } },
    vertexShader: outlineVertex,
    fragmentShader: outlineFragment,
    transparent: true,
    depthTest: false,
  });
  const tilePoints = new Points(tileGeometry(), tiles);
  tilePoints.frustumCulled = false;
  scene.add(tilePoints);
  let outlinePointsMesh = still ? null : new Points(outlineGeometry(root), outline);
  if (outlinePointsMesh) {
    outlinePointsMesh.frustumCulled = false;
    scene.add(outlinePointsMesh);
  }

  let time = 0;
  let intro = still ? 10 : 0;
  let built = false;
  let frame = 0;
  let last = 0;
  let visible = true;

  /** Half the wingspan of a normal butterfly, in pixels. */
  const wingScale = () => Math.max(54, Math.min(size.x * 0.066, size.y * 0.12, 96));

  function render() {
    for (let i = 0; i < BUTTERFLIES; i++) {
      const { x, y, scale, lean, flap } = flock.pose(i, size.x, size.y, wingScale());
      poses[i].set(x, y, scale, lean);
      flaps[i] = flap;
    }
    shared.uIntro.value = intro;
    tiles.uniforms.uTime.value = time;
    renderer.render(scene, camera);
  }

  /** The same sums as the vertex shader, for the page transition. */
  function specks(): Speck[] {
    if (!visible) return [];
    const box = root.getBoundingClientRect();
    const { position, aColor, aIndex } = tilePoints.geometry.attributes;
    const result: Speck[] = [];
    for (let i = 0; i < position.count; i++) {
      const owner = aIndex.getX(i);
      if (owner < 0 || position.getZ(i) < 0.45) continue;
      const { x, y, z: scale, w: lean } = poses[owner];
      const across = position.getX(i) * Math.cos(flaps[owner]);
      const down = position.getY(i) - Math.abs(position.getX(i)) * Math.sin(flaps[owner]) * 0.16;
      const [r, g, b] = forTheme([aColor.getX(i), aColor.getY(i), aColor.getZ(i)], isDark());
      result.push({
        x: box.left + x + (Math.cos(lean) * across - Math.sin(lean) * down) * scale,
        y: box.top + y + (Math.sin(lean) * across + Math.cos(lean) * down) * scale,
        r,
        g,
        b,
        size: (scale * 2) / GRID,
      });
    }
    return result;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (!width || !height) return;
    size.set(width, height);
    renderer.setSize(width, height);
    camera.right = width;
    camera.bottom = height;
    camera.updateProjectionMatrix();
    // Resizing wipes the canvas, so redraw it before the browser shows it.
    render();
  }

  /** The real headline has taken over, so free its specks. */
  function dropOutline() {
    if (!outlinePointsMesh) return;
    scene.remove(outlinePointsMesh);
    outlinePointsMesh.geometry.dispose();
    outlinePointsMesh = null;
  }

  function finish() {
    if (built) return;
    built = true;
    onBuilt();
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // The slack absorbs timer jitter.
    if (now - last < FRAME_MS - 4) return;
    // A slow frame pauses the motion for a moment and never makes it jump.
    const delta = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    time += delta;
    intro += delta;
    flock.move(delta, size.x, size.y, wingScale());
    if (intro > BUILT) finish();
    outline.uniforms.uFade.value = 1 - Math.max(0, Math.min(1, (intro - BUILT) / FADE));
    if (intro > BUILT + FADE) dropOutline();
    render();
  }

  function play() {
    cancelAnimationFrame(frame);
    if (still || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function applyTheme() {
    const dark = isDark();
    tiles.uniforms.uDark.value = dark ? 1 : 0;
    outline.uniforms.uInk.value = dark ? 0.95 : 0.09;
    if (still) render();
  }
  applyTheme();
  const stopTheme = onThemeChange(applyTheme);

  const resizer = new ResizeObserver(resize);
  resizer.observe(root);
  resize();
  // Don't spend battery on butterflies nobody can see.
  const watcher = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    if (!visible) finish();
    play();
  });
  watcher.observe(root);
  if (still) finish();
  play();
  currentSpecks = specks;

  return () => {
    if (currentSpecks === specks) currentSpecks = null;
    cancelAnimationFrame(frame);
    stopTheme();
    resizer.disconnect();
    watcher.disconnect();
    tilePoints.geometry.dispose();
    dropOutline();
    tiles.dispose();
    outline.dispose();
    atlas.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
