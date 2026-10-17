type Point = { x: number; y: number };

export const EDGE = 24;
const MIN_DISTANCE = 80;

/** A swipe that starts at the left edge and travels clearly rightwards (not a vertical scroll). */
export function isBackSwipe(start: Point, end: Point): boolean {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return start.x <= EDGE && dx > MIN_DISTANCE && dx > 2 * Math.abs(dy);
}
