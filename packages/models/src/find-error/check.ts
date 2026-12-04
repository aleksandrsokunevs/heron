// Where the learner clicked and whether it was one of the mistakes in the drawing.

/** In % of the image width and height; the radius in % of the width. */
export type Spot = { x: number; y: number; radius: number; explanation: string };
export type Point = { x: number; y: number };

/** Index of the mistake at a point, or -1. `aspect` is the height of the image over its width. */
export function spotAt(spots: readonly Spot[], point: Point, aspect: number): number {
  const distances = spots.map((s) => Math.hypot(s.x - point.x, (s.y - point.y) * aspect));
  const nearest = distances.indexOf(Math.min(...distances));
  return nearest >= 0 && (distances[nearest] as number) <= (spots[nearest] as Spot).radius
    ? nearest
    : -1;
}
