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

export const tileVertex = /* glsl */ `
  ${ARRIVE}
  uniform float uTime;
  uniform float uCell;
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

  float hash(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1030));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x);
  }

  void main() {
    vec2 world;
    float depth = position.z;
    vAlpha = 1.0;

    if (aIndex < 0.0) {
      // The loose marks around the edges stay in place and blink.
      world = position.xy * uSize;
      vAlpha = 0.25 + 0.55 * step(0.35, fract(uTime * 0.12 + aScatter.z * 9.0));
    } else {
      int index = int(aIndex + 0.5);
      vec4 pose = uPose[index];
      float flap = uFlap[index];
      vec2 local = position.xy;
      // Folding a wing up brings its tip towards the body.
      local.y -= abs(local.x) * sin(flap) * 0.16;
      local.x *= cos(flap);
      float c = cos(pose.w);
      float s = sin(pose.w);
      world = pose.xy + mat2(c, s, -s, c) * local * pose.z;
    }

    // Lock to a grid. This is what turns a moving shape into tiles.
    vec2 cell = floor(world / uCell);
    vec2 target = (cell + 0.5) * uCell;
    float noise = hash(cell + floor(uTime * 1.6 + hash(cell.yx) * 7.0) * 0.37);

    float t = arrival(aScatter.z * 0.4);
    vSettled = smoothstep(0.9, 1.0, t);
    vec2 place = travel(aScatter.xy, target, t);

    vFill = aIndex < 0.0 ? 0.0 : step(0.3 + noise * 0.35, depth);
    vGlyph = aIndex < 0.0 ? 3.0 : vFill > 0.5 ? 5.0 + floor(noise * 11.0) : floor(noise * 5.0);
    vColor = aColor * (0.9 + noise * 0.2);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 0.0, 1.0);
    gl_PointSize = mix(1.6, uCell, vSettled) * uRatio;
  }
`;

export const tileFragment = /* glsl */ `
  precision mediump float;
  uniform sampler2D uAtlas;
  varying vec3 vColor;
  varying float vGlyph;
  varying float vFill;
  varying float vSettled;
  varying float vAlpha;

  void main() {
    vec2 uv = vec2((floor(vGlyph + 0.5) + gl_PointCoord.x) / ${GLYPHS.length}.0, gl_PointCoord.y);
    float ink = texture2D(uAtlas, uv).a;
    vec2 edge = abs(gl_PointCoord - 0.5);
    float inside = step(max(edge.x, edge.y), 0.46);

    // On a tile the character is a lighter or darker shade of the same colour.
    float light = dot(vColor, vec3(0.299, 0.587, 0.114));
    vec3 mark = light > 0.45 ? vColor * 0.42 : mix(vColor, vec3(1.0), 0.6);
    vec4 tile = vec4(mix(vColor, mark, ink * 0.8), inside * 0.94);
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
  varying float vShade;

  void main() {
    gl_FragColor = vec4(vec3(0.09), vShade * uFade);
  }
`;
