export interface Vec2 {
  x: number;
  y: number;
}

export const vec = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const norm = (a: Vec2): Vec2 => {
  const m = len(a);
  return m === 0 ? { x: 0, y: 0 } : { x: a.x / m, y: a.y / m };
};
/** Rotate 90 degrees counter-clockwise. For a prograde (CCW) orbit this is the
 *  local "east" direction when applied to the local up vector. */
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });
export const mirrorY = (a: Vec2): Vec2 => ({ x: a.x, y: -a.y });

export const TAU = Math.PI * 2;
/** Standard gravity used to convert specific impulse in seconds to exhaust velocity. */
export const G0 = 9.80665;
