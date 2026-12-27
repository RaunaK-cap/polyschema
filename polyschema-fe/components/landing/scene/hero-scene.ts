import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearFilter,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderer,
} from "three";
import { butterflyParticles, PALETTES } from "./butterfly";
import { outlinePoints } from "./outline";
import {
  BUTTERFLIES,
  GLYPHS,
  outlineFragment,
  outlineVertex,
  tileFragment,
  tileVertex,
} from "./shaders";

/** When the specks have formed the page, in seconds. */
const BUILT = 1.35;
const FADE = 0.35;
const LOOSE_MARKS = 170;
/** How far a butterfly tilts into its turn, in radians. */
const MAX_LEAN = 0.62;

/** Each butterfly circles the headline on its own path. Sizes are relative. */
const FLIGHTS = [
  { start: 3.75, speed: 0.085, radius: [0.36, 0.33], size: 1.0, flap: 4.6 },
  { start: 5.55, speed: 0.07, radius: [0.38, 0.32], size: 1.15, flap: 4.0 },
  { start: 0.35, speed: 0.08, radius: [0.4, 0.34], size: 0.9, flap: 5.2 },
  { start: 1.45, speed: 0.075, radius: [0.34, 0.36], size: 1.05, flap: 4.4 },
  { start: 2.55, speed: 0.09, radius: [0.39, 0.33], size: 0.85, flap: 5.6 },
  { start: 4.7, speed: 0.078, radius: [0.3, 0.38], size: 0.7, flap: 6.2 },
] as const;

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
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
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
  const renderer = new WebGLRenderer({ alpha: true, antialias: false, powerPreference: "high-performance" });
  const ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  host.append(renderer.domElement);

  const scene = new Scene();
  // One unit is one CSS pixel, with y pointing down like the page.
  const camera = new OrthographicCamera(0, 1, 0, 1, -1, 1);
  const size = new Vector2();
  const shared = { uIntro: { value: 0 }, uSize: { value: size }, uRatio: { value: ratio } };
  const poses = Array.from({ length: BUTTERFLIES }, () => new Vector4());
  const flaps = new Array<number>(BUTTERFLIES).fill(0);
  const atlas = glyphAtlas();

  const tiles = new ShaderMaterial({
    uniforms: {
      ...shared,
      uTime: { value: 0 },
      uCell: { value: 10 },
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
    uniforms: { ...shared, uFade: { value: 1 } },
    vertexShader: outlineVertex,
    fragmentShader: outlineFragment,
    transparent: true,
    depthTest: false,
  });
  const tilePoints = new Points(tileGeometry(), tiles);
  tilePoints.frustumCulled = false;
  scene.add(tilePoints);
  const outlinePointsMesh = still ? null : new Points(outlineGeometry(root), outline);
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

  function pathAt(index: number, at: number) {
    const { start, speed, radius } = FLIGHTS[index];
    const angle = start + at * speed;
    const drift = at * 0.45 + index * 2.1;
    return [
      size.x * (0.5 + radius[0] * Math.cos(angle)) + Math.sin(drift) * 26,
      size.y * (0.5 + radius[1] * Math.sin(angle)) + Math.cos(drift * 1.3) * 30,
    ] as const;
  }

  function fly() {
    const scale = Math.max(78, Math.min(size.x * 0.115, size.y * 0.21, 190));
    for (let i = 0; i < BUTTERFLIES; i++) {
      const [x, y] = pathAt(i, time);
      const [nextX, nextY] = pathAt(i, time + 1.5);
      // Lean towards where it is going. Upright wings read as a butterfly best.
      const across = (nextX - x) / Math.hypot(nextX - x, nextY - y);
      poses[i].set(x, y, scale * FLIGHTS[i].size, across * MAX_LEAN);
      const beat = time * FLIGHTS[i].flap * 0.62 + i * 1.7;
      // Wings rest open for a moment between beats.
      flaps[i] = (0.5 - 0.5 * Math.cos(beat)) ** 1.5 * 1.1;
    }
  }

  function render() {
    fly();
    shared.uIntro.value = intro;
    tiles.uniforms.uTime.value = time;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (!width || !height) return;
    size.set(width, height);
    renderer.setSize(width, height);
    camera.right = width;
    camera.bottom = height;
    camera.updateProjectionMatrix();
    tiles.uniforms.uCell.value = width < 640 ? 7 : 9;
    if (still) render();
  }

  function finish() {
    if (built) return;
    built = true;
    onBuilt();
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // A slow frame pauses the motion for a moment and never makes it jump.
    const delta = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    time += delta;
    intro += delta;
    if (intro > BUILT) finish();
    if (outlinePointsMesh?.visible) {
      outline.uniforms.uFade.value = 1 - Math.max(0, Math.min(1, (intro - BUILT) / FADE));
      outlinePointsMesh.visible = intro < BUILT + FADE;
    }
    render();
  }

  function play() {
    cancelAnimationFrame(frame);
    if (still || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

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

  return () => {
    cancelAnimationFrame(frame);
    resizer.disconnect();
    watcher.disconnect();
    tilePoints.geometry.dispose();
    outlinePointsMesh?.geometry.dispose();
    tiles.dispose();
    outline.dispose();
    atlas.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
