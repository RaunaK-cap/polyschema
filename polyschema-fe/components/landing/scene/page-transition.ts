import {
  BufferAttribute,
  BufferGeometry,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { butterflySpecks } from "./hero-scene";
import { paperColor, snapshotPage, type Speck } from "./page-snapshot";
import { transitionFragment, transitionVertex } from "./shaders";

const MAX_SPECKS = 14000;
/** Seconds for the old page to break up, and for the new one to form. */
const SCATTER = 0.6;
const GATHER = 1;
const FADE_MS = 280;
/** How often to look at the new page, and how many equal looks mean it has settled. */
const LOOK_MS = 100;
const STEADY_LOOKS = 3;
const GIVE_UP_MS = 12000;

function speckAttributes(specks: Speck[], count: number) {
  const place = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // A smaller page lends the same speck to several particles.
    const speck = specks[i % specks.length];
    place.set([speck.x, speck.y, speck.size], i * 3);
    color.set([speck.r, speck.g, speck.b], i * 3);
  }
  return { place: new BufferAttribute(place, 3), color: new BufferAttribute(color, 3) };
}

/** Describes the canvas page, or returns null while it is still loading or replying. */
function canvasPageState() {
  const page = document.querySelector<HTMLElement>("[data-workspace]");
  if (!page?.offsetWidth || page.dataset.workspace === "busy") return null;
  const viewport = page.querySelector<HTMLElement>(".react-flow__viewport");
  const nodes = page.querySelectorAll(".react-flow__node").length;
  return [page.dataset.workspace, nodes, viewport?.style.transform].join("|");
}

let running = false;

/**
 * Breaks the current page into specks, opens the canvas page behind them, and
 * gathers them into it once it has settled. Throws if WebGL is missing.
 */
export function playTransition(navigate: () => void) {
  if (running) return;
  const width = innerWidth;
  const height = innerHeight;
  const ratio = Math.min(devicePixelRatio, 1.5);
  const renderer = new WebGLRenderer({ antialias: false, depth: false });
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height);
  renderer.setClearColor(paperColor());

  const old = [...butterflySpecks(), ...snapshotPage(MAX_SPECKS - 3000)];
  if (old.length === 0) old.push({ x: width / 2, y: height / 2, r: 0.5, g: 0.5, b: 0.5, size: 1 });
  const geometry = new BufferGeometry();
  const from = speckAttributes(old, MAX_SPECKS);
  const scatter = Float32Array.from({ length: MAX_SPECKS * 3 }, Math.random);
  geometry.setAttribute("position", from.place);
  geometry.setAttribute("aFromColor", from.color);
  geometry.setAttribute("aTo", from.place);
  geometry.setAttribute("aToColor", from.color);
  geometry.setAttribute("aScatter", new BufferAttribute(scatter, 3));

  const uniforms = {
    uOut: { value: 0 },
    uIn: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: [width, height] },
    uRatio: { value: ratio },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: transitionVertex,
    fragmentShader: transitionFragment,
    transparent: true,
    depthTest: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  const scene = new Scene().add(points);
  const camera = new OrthographicCamera(0, width, 0, height, -1, 1);

  // It covers both pages, so neither has to know about the other. It hangs off
  // the body because React replaces everything below it.
  const cover = document.createElement("div");
  cover.dataset.pageTransition = "";
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = `position:fixed;inset:0;z-index:100;background:var(--paper);transition:opacity ${FADE_MS}ms ease-out`;
  cover.append(renderer.domElement);
  renderer.render(scene, camera);
  document.body.append(cover);
  running = true;

  let phase: "scatter" | "wait" | "gather" = "scatter";
  let last = performance.now();
  let opened = 0;
  let looked = 0;
  let steady = 0;
  let state: string | null = null;

  function reveal() {
    cover.style.opacity = "0";
    cover.style.pointerEvents = "none";
    setTimeout(() => {
      cover.remove();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      running = false;
    }, FADE_MS);
  }

  /** True once the new page has looked the same for a few checks in a row. */
  function hasSettled(now: number) {
    if (now - looked < LOOK_MS) return false;
    looked = now;
    const next = canvasPageState();
    steady = next !== null && next === state ? steady + 1 : 0;
    state = next;
    return steady >= STEADY_LOOKS;
  }

  function tick(now: number) {
    // Loading the new page can hold up a frame. Slow down then, and don't jump.
    const delta = Math.max(0, Math.min((now - last) / 1000, 1 / 20));
    last = now;
    uniforms.uTime.value += delta;

    if (phase === "scatter") {
      uniforms.uOut.value = Math.min(1, uniforms.uOut.value + delta / SCATTER);
      if (uniforms.uOut.value === 1) {
        phase = "wait";
        opened = now;
        navigate();
      }
    } else if (phase === "wait") {
      if (now - opened > GIVE_UP_MS) return reveal();
      if (hasSettled(now)) {
        const next = snapshotPage(MAX_SPECKS);
        if (next.length === 0) return reveal();
        const to = speckAttributes(next, MAX_SPECKS);
        geometry.setAttribute("aTo", to.place);
        geometry.setAttribute("aToColor", to.color);
        phase = "gather";
      }
    } else {
      uniforms.uIn.value = Math.min(1, uniforms.uIn.value + delta / GATHER);
      if (uniforms.uIn.value === 1) {
        renderer.render(scene, camera);
        return reveal();
      }
    }
    renderer.render(scene, camera);
    requestAnimationFrame(safeTick);
  }

  /** Whatever goes wrong, never leave the page covered. */
  function safeTick(now: number) {
    try {
      tick(now);
    } catch (error) {
      console.error(error);
      if (phase === "scatter") navigate();
      reveal();
    }
  }
  requestAnimationFrame(safeTick);
}
