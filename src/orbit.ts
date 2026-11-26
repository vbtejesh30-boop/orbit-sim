/**
 * Two-body orbital mechanics in 2D.
 *
 * Coasting flight is propagated analytically from Keplerian elements rather than
 * integrated numerically. That makes it exact: orbits do not decay or drift no
 * matter how far the player time-warps. Numerical integration is used only while
 * thrust or drag is acting (see flight.ts).
 */

import { type Vec2, cross, dot, len, mirrorY, TAU } from './vec2.ts';

export interface OrbitElements {
  /** Semi-major axis in m. Negative for hyperbolic orbits. */
  a: number;
  /** Eccentricity. 0 is circular, <1 elliptical, >=1 escaping. */
  e: number;
  /** Argument of periapsis in rad, in the prograde reference frame. */
  omega: number;
  /** True anomaly in rad: angular position measured from periapsis. */
  nu: number;
  /** True when the orbit runs clockwise. */
  retrograde: boolean;
  mu: number;
}

const normalizeAngle = (x: number): number => ((x % TAU) + TAU) % TAU;

export function elementsFromState(
  position: Vec2,
  velocity: Vec2,
  mu: number,
): OrbitElements {
  const retrograde = cross(position, velocity) < 0;
  // Mirroring a clockwise orbit makes it counter-clockwise with identical shape,
  // so all the maths below only ever handles the prograde case.
  const r = retrograde ? mirrorY(position) : position;
  const v = retrograde ? mirrorY(velocity) : velocity;

  const rm = len(r);
  const v2 = dot(v, v);
  const energy = v2 / 2 - mu / rm;
  const a = -mu / (2 * energy);

  const rv = dot(r, v);
  const ex = ((v2 - mu / rm) * r.x - rv * v.x) / mu;
  const ey = ((v2 - mu / rm) * r.y - rv * v.y) / mu;
  const e = Math.hypot(ex, ey);

  // For a circular orbit the periapsis direction is arbitrary; anchoring omega at
  // zero keeps nu well defined, since only omega + nu is physically meaningful.
  const omega = e < 1e-12 ? 0 : Math.atan2(ey, ex);
  const nu = normalizeAngle(Math.atan2(r.y, r.x) - omega);

  return { a, e, omega, nu, retrograde, mu };
}

export function stateFromElements(el: OrbitElements): {
  position: Vec2;
  velocity: Vec2;
} {
  const { a, e, omega, nu, mu } = el;
  const p = a * (1 - e * e);
  const rm = p / (1 + e * Math.cos(nu));

  // Perifocal frame: periapsis lies on the +x axis.
  const cosNu = Math.cos(nu);
  const sinNu = Math.sin(nu);
  const xp = rm * cosNu;
  const yp = rm * sinNu;
  const k = Math.sqrt(mu / p);
  const vxp = -k * sinNu;
  const vyp = k * (e + cosNu);

  const c = Math.cos(omega);
  const s = Math.sin(omega);
  let position: Vec2 = { x: xp * c - yp * s, y: xp * s + yp * c };
  let velocity: Vec2 = { x: vxp * c - vyp * s, y: vxp * s + vyp * c };

  if (el.retrograde) {
    position = mirrorY(position);
    velocity = mirrorY(velocity);
  }
  return { position, velocity };
}

const eccentricFromTrue = (nu: number, e: number): number =>
  2 *
  Math.atan2(
    Math.sqrt(1 - e) * Math.sin(nu / 2),
    Math.sqrt(1 + e) * Math.cos(nu / 2),
  );

const trueFromEccentric = (E: number, e: number): number =>
  2 *
  Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2),
  );

/** Solve M = E - e*sin(E) for E by Newton iteration. */
function solveKepler(M: number, e: number): number {
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 60; i++) {
    const f = E - e * Math.sin(E) - M;
    const df = 1 - e * Math.cos(E);
    const step = f / df;
    E -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return E;
}

/** Advance an elliptical orbit by dt seconds. Exact, with no accumulated error. */
export function propagate(el: OrbitElements, dt: number): OrbitElements {
  if (el.e >= 1) {
    throw new Error('propagate: hyperbolic orbits are out of scope for v1');
  }
  const E = eccentricFromTrue(el.nu, el.e);
  const M = E - el.e * Math.sin(E);
  const n = Math.sqrt(el.mu / (el.a * el.a * el.a));
  const E2 = solveKepler(normalizeAngle(M + n * dt), el.e);
  return { ...el, nu: normalizeAngle(trueFromEccentric(E2, el.e)) };
}

export const periapsis = (el: OrbitElements): number => el.a * (1 - el.e);
export const apoapsis = (el: OrbitElements): number => el.a * (1 + el.e);

export const period = (el: OrbitElements): number =>
  TAU * Math.sqrt((el.a * el.a * el.a) / el.mu);

/** Orbital speed at radius r, from the vis-viva equation. */
export const speedAtRadius = (el: OrbitElements, r: number): number =>
  Math.sqrt(el.mu * (2 / r - 1 / el.a));

export const circularSpeed = (mu: number, r: number): number =>
  Math.sqrt(mu / r);

/** Specific orbital energy. Constant for a given orbit, so it detects drift. */
export const specificEnergy = (
  position: Vec2,
  velocity: Vec2,
  mu: number,
): number => dot(velocity, velocity) / 2 - mu / len(position);

/** Time from the current position until apoapsis, in seconds. */
export function timeToApoapsis(el: OrbitElements): number {
  const E = eccentricFromTrue(el.nu, el.e);
  const M = normalizeAngle(E - el.e * Math.sin(E));
  const n = Math.sqrt(el.mu / (el.a * el.a * el.a));
  // Apoapsis is at mean anomaly pi.
  return normalizeAngle(Math.PI - M) / n;
}

/** Speed change for a two-impulse Hohmann transfer between circular orbits. */
export function hohmann(
  mu: number,
  r1: number,
  r2: number,
): { first: number; second: number; total: number; flightTime: number } {
  const a = (r1 + r2) / 2;
  const v1 = Math.sqrt(mu / r1);
  const v2 = Math.sqrt(mu / r2);
  const vp = Math.sqrt(mu * (2 / r1 - 1 / a));
  const va = Math.sqrt(mu * (2 / r2 - 1 / a));
  const first = vp - v1;
  const second = v2 - va;
  return {
    first,
    second,
    total: Math.abs(first) + Math.abs(second),
    flightTime: Math.PI * Math.sqrt((a * a * a) / mu),
  };
}
