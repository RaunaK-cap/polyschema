/** Small helpers for drawing in 3D-looking (isometric) SVG. */

export type Point = [number, number];

const COS = Math.cos(Math.PI / 6);
const num = (value: number) => Number(value.toFixed(2));

/** Places a point on the page: x goes down-right, y goes down-left, z goes up. */
export const iso = (x: number, y: number, z = 0): Point => [
  num((x - y) * COS),
  num((x + y) / 2 - z),
];

/** Lays flat artwork, such as text, on top of a plate. */
export const lieFlat = (x: number, y: number, z = 0) =>
  `matrix(${num(COS)} -0.5 ${num(COS)} 0.5 ${iso(x, y, z).join(" ")})`;

export const line = (points: Point[]) => `M${points.map((point) => point.join(" ")).join("L")}`;

const toward = (from: Point, to: Point, distance: number): Point => {
  const share = distance / Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [num(from[0] + (to[0] - from[0]) * share), num(from[1] + (to[1] - from[1]) * share)];
};

/** A square plate with rounded corners, `half` from its middle to each side. */
export function plate(x: number, y: number, z: number, half: number, round = half * 0.35) {
  const corners = [
    iso(x - half, y - half, z),
    iso(x + half, y - half, z),
    iso(x + half, y + half, z),
    iso(x - half, y + half, z),
  ];
  const sides = corners.map((corner, index) => {
    const before = toward(corner, corners[(index + 3) % 4], round);
    const after = toward(corner, corners[(index + 1) % 4], round);
    return { corner, before, after };
  });
  const path = sides
    .map(({ corner, before, after }, index) =>
      [index ? "L" : "M", ...before, "Q", ...corner, ...after].join(" ")
    )
    .join(" ");
  // The curve is widest halfway round the right and left corners.
  const edge = ({ corner, before, after }: (typeof sides)[number]): Point => [
    num((before[0] + 2 * corner[0] + after[0]) / 4),
    num((before[1] + 2 * corner[1] + after[1]) / 4),
  ];
  return { path: `${path}Z`, right: edge(sides[1]), left: edge(sides[3]) };
}

export function gear(teeth: number, outer: number, inner: number) {
  const points: Point[] = [];
  for (let i = 0; i < teeth; i++)
    for (const [offset, radius] of [
      [-0.3, inner],
      [-0.2, outer],
      [0.2, outer],
      [0.3, inner],
    ]) {
      const angle = ((i + offset) / teeth) * Math.PI * 2;
      points.push([num(Math.cos(angle) * radius), num(Math.sin(angle) * radius)]);
    }
  return `${line(points)}Z`;
}
