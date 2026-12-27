import { GRID } from "./butterfly";
import { BUTTERFLIES } from "./flight";

/** Characters in the atlas, from light to heavy. The first five suit thin edges. */
export const GLYPHS = "'.:-o;t%XS#8@$&0";

/** Every particle starts as a scattered speck and eases to its place. */
const ARRIVE = /* glsl */ `
  uniform float uIntro;
  uniform vec2 uSize;
  uniform float uRatio;

  float arrival(float delay) {
    float t = clamp((uIntro - delay) / 0.95, 0.0, 1.0);
    return 1.0 - pow(1.0 - t, 4.0);
  }

  vec2 travel(vec2 scatter, vec2 target, float t) {
    vec2 from = scatter * uSize + 6.0 * vec2(sin(uIntro * 3.0 + scatter.y * 40.0), cos(uIntro * 2.6 + scatter.x * 40.0));
    vec2 path = target - from;
    // Curve the path a little, so particles swirl in and don't fly straight.
    return from + path * t + vec2(-path.y, path.x) * 0.22 * sin(t * 3.14159) * (scatter.x > 0.5 ? 1.0 : -1.0);
  }
`;

/** Tiles are drawn on a larger square, so they still fit when they turn. */
const ROOM = "1.42";

export const tileVertex = /* glsl */ `
  ${ARRIVE}
  uniform float uTime;
  uniform float uMark;
  uniform float uDark;
  uniform vec4 uPose[${BUTTERFLIES}];
  uniform float uFlap[${BUTTERFLIES}];
  attribute vec3 aColor;
  attribute vec3 aScatter;
  attribute float aIndex;
  varying vec3 vColor;
  varying float vGlyph;
  varying float vFill;
  varying float vSettled;
  varying float vAlpha;
  /** How the tile sits: cosine and sine of its turn, fold, and size in pixels. */
  varying vec4 vTile;

  void main() {
    float seed = fract(aScatter.x * 17.0);
    // Now and then a tile swaps its character.
    float letter = fract(seed + floor(uTime * 0.5 + seed * 7.0) * 0.37);
    vec2 target;
    float size;

    if (aIndex < 0.0) {
      // The loose marks around the edges stay in place and blink.
      target = position.xy * uSize;
      size = uMark;
      vAlpha = 0.25 + 0.55 * step(0.35, fract(uTime * 0.12 + aScatter.z * 9.0));
      vFill = 0.0;
      vGlyph = 3.0;
      vTile = vec4(1.0, 0.0, 1.0, size * uRatio);
    } else {
      int index = int(aIndex + 0.5);
      vec4 pose = uPose[index];
      float flap = uFlap[index];
      float fold = cos(flap);
      float c = cos(pose.w);
      float s = sin(pose.w);
      // Folding a wing up brings its tip towards the head.
      vec2 local = vec2(position.x * fold, position.y - abs(position.x) * sin(flap) * 0.16);
      target = pose.xy + mat2(c, s, -s, c) * local * pose.z;
      size = pose.z * 2.0 / ${GRID}.0;
      vAlpha = 1.0;
      vFill = step(0.3 + seed * 0.35, position.z);
      vGlyph = vFill > 0.5 ? 5.0 + floor(letter * 11.0) : floor(letter * 5.0);
      vTile = vec4(c, s, fold, size * uRatio);
    }

    float t = arrival(aScatter.z * 0.4);
    vSettled = smoothstep(0.9, 1.0, t);
    // The same sums as forTheme(): brighten dark colours on a dark page.
    float share = clamp((dot(aColor, vec3(0.299, 0.587, 0.114)) - 0.08) / 0.27, 0.0, 1.0);
    vec3 lit = min(aColor * (2.8 - 1.8 * share), 1.0);
    vColor = mix(aColor, lit, uDark) * (0.9 + seed * 0.2);

    vec2 place = travel(aScatter.xy, target, t);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 0.0, 1.0);
    gl_PointSize = mix(1.6, size * ${ROOM}, vSettled) * uRatio;
  }
`;

export const tileFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  varying vec3 vColor;
  varying float vGlyph;
  varying float vFill;
  varying float vSettled;
  varying float vAlpha;
  varying vec4 vTile;

  void main() {
    // Undo the turn and the fold to find where this pixel is on the tile.
    vec2 point = (gl_PointCoord - 0.5) * ${ROOM};
    vec2 spot = vec2(vTile.x * point.x + vTile.y * point.y, vTile.x * point.y - vTile.y * point.x);
    spot.x /= vTile.z;

    // Soft edges, one pixel wide, let tiles glide between pixels.
    vec2 cover = clamp((0.48 - abs(spot)) * vTile.w * vec2(vTile.z, 1.0) + 0.5, 0.0, 1.0);
    float inside = cover.x * cover.y;
    vec2 onTile = clamp(spot + 0.5, 0.03, 0.97);
    vec2 uv = vec2((floor(vGlyph + 0.5) + onTile.x) / ${GLYPHS.length}.0, onTile.y);
    float ink = texture2D(uAtlas, uv).a * inside;

    // On a tile the character is a lighter or darker shade of the same colour.
    float light = dot(vColor, vec3(0.299, 0.587, 0.114));
    vec3 mark = light > 0.45 ? vColor * 0.42 : mix(vColor, vec3(1.0), 0.6);
    vec4 tile = vec4(mix(vColor, mark, ink * 0.8), inside * 0.96);
    vec4 loose = vec4(vColor, ink);
    vec4 settled = mix(loose, tile, vFill);
    vec4 speck = vec4(vColor, 0.8);

    vec4 color = mix(speck, settled, vSettled);
    gl_FragColor = vec4(color.rgb, color.a * vAlpha);
    if (gl_FragColor.a < 0.02) discard;
  }
`;

/** Specks that build the headline and input, then hand over to the real page. */
export const outlineVertex = /* glsl */ `
  ${ARRIVE}
  attribute vec3 aScatter;
  attribute float aShade;
  varying float vShade;

  void main() {
    vShade = aShade;
    vec2 place = travel(aScatter.xy, position.xy, arrival(aScatter.z * 0.4));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 0.0, 1.0);
    gl_PointSize = 1.7 * uRatio;
  }
`;

export const outlineFragment = /* glsl */ `
  precision mediump float;
  uniform float uFade;
  uniform float uInk;
  varying float vShade;

  void main() {
    gl_FragColor = vec4(vec3(uInk), vShade * uFade);
  }
`;

/** Breaks one page into specks and gathers them into the next. */
export const transitionVertex = /* glsl */ `
  uniform float uOut;
  uniform float uIn;
  uniform float uTime;
  uniform vec2 uSize;
  uniform float uRatio;
  // Each place holds x, y and the speck's size.
  attribute vec3 aTo;
  attribute vec3 aFromColor;
  attribute vec3 aToColor;
  attribute vec3 aScatter;
  varying vec3 vColor;

  /** Moves along a slight curve, so the specks swirl. */
  vec2 swirl(vec2 from, vec2 to, float t) {
    vec2 path = to - from;
    float side = aScatter.x > 0.5 ? 1.0 : -1.0;
    return from + path * t + vec2(-path.y, path.x) * 0.2 * sin(t * 3.14159) * side;
  }

  void main() {
    // Specks leave and arrive at slightly different moments.
    float away = smoothstep(0.0, 1.0, clamp((uOut - aScatter.z * 0.3) / 0.7, 0.0, 1.0));
    float home = 1.0 - pow(1.0 - clamp((uIn - aScatter.z * 0.3) / 0.7, 0.0, 1.0), 4.0);

    vec2 loose = aScatter.xy * uSize
      + 14.0 * vec2(sin(uTime * 1.7 + aScatter.y * 40.0), cos(uTime * 1.4 + aScatter.x * 40.0));
    vec2 place = swirl(swirl(position.xy, loose, away), aTo.xy, home);

    vColor = mix(aFromColor, aToColor, home);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 0.0, 1.0);
    gl_PointSize = mix(mix(position.z, 1.8, away), aTo.z, home) * uRatio;
  }
`;

export const transitionFragment = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;

  void main() {
    gl_FragColor = vec4(vColor, 0.95);
  }
`;
