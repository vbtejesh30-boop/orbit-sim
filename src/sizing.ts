/**
 * Sizes a rocket from a speed budget, working top-down. Used for authoring
 * reference builds, setting mission budget caps, and answering design questions
 * like "at what payload does a single stage stop working?".
 *
 * For each stage:
 *   R        = exp(dv / (Isp * g0))
 *   m_final  = (payload_above + separator) / (1 - f*(R-1) - c)
 *   m_0      = R * m_final
 *
 * f is tank dry mass per kg of propellant. c covers the engine, whose mass scales
 * with the thrust the stage needs, which in turn scales with its own gross mass.
 * When the denominator reaches zero no amount of propellant closes the stage,
 * which is the single-stage ceiling falling out of the algebra.
 */

import { G0 } from './vec2.ts';

export interface PartTier {
  name: string;
  /** Tank dry mass as a fraction of the propellant it holds. */
  tankFraction: number;
  /** Effective specific impulse over the flight, in s. */
  isp: number;
}

export interface CostModel {
  enginePerKg: number;
  tankPerKg: number;
  propellantPerKg: number;
  separatorMass: number;
  separatorCost: number;
  /** Newtons of thrust per kg of engine. Real engines sit near 1000. */
  engineSpecificThrust: number;
}

export const DEFAULT_COSTS: CostModel = {
  enginePerKg: 20,
  tankPerKg: 10,
  propellantPerKg: 0.005,
  separatorMass: 20,
  separatorCost: 100,
  engineSpecificThrust: 1000,
};

export interface StageSizing {
  dv: number;
  grossMass: number;
  propMass: number;
  tankMass: number;
  engineMass: number;
  thrust: number;
  cost: number;
}

export interface RocketSizing {
  /** Booster first. */
  stages: StageSizing[];
  grossMass: number;
  cost: number;
  split: number[];
  payload: number;
}

export function sizeStage(
  dv: number,
  payloadAbove: number,
  tier: PartTier,
  twr: number,
  surfaceGravity: number,
  needsSeparator: boolean,
  costs: CostModel = DEFAULT_COSTS,
): StageSizing | null {
  const R = Math.exp(dv / (tier.isp * G0));
  const c = (twr * surfaceGravity * R) / costs.engineSpecificThrust;
  const denom = 1 - tier.tankFraction * (R - 1) - c;
  if (denom <= 0.001) return null;

  const sepMass = needsSeparator ? costs.separatorMass : 0;
  const mFinal = (payloadAbove + sepMass) / denom;
  const grossMass = R * mFinal;
  const propMass = grossMass - mFinal;
  const tankMass = tier.tankFraction * propMass;
  const thrust = twr * surfaceGravity * grossMass;
  const engineMass = thrust / costs.engineSpecificThrust;

  return {
    dv,
    grossMass,
    propMass,
    tankMass,
    engineMass,
    thrust,
    cost:
      engineMass * costs.enginePerKg +
      tankMass * costs.tankPerKg +
      propMass * costs.propellantPerKg +
      (needsSeparator ? costs.separatorCost : 0),
  };
}

/** Booster thrust-to-weight, and the lower figure upper stages can get away with. */
const twrFor = (stageIndex: number): number => (stageIndex === 0 ? 1.4 : 0.7);

export function sizeRocket(
  split: number[],
  payload: number,
  tier: PartTier,
  surfaceGravity: number,
  costs: CostModel = DEFAULT_COSTS,
): RocketSizing | null {
  const stages: StageSizing[] = [];
  let carried = payload;
  for (let i = split.length - 1; i >= 0; i--) {
    const s = sizeStage(
      split[i],
      carried,
      tier,
      twrFor(i),
      surfaceGravity,
      i !== split.length - 1,
      costs,
    );
    if (!s) return null;
    stages.unshift(s);
    carried = s.grossMass;
  }
  return {
    stages,
    grossMass: stages[0].grossMass,
    cost: stages.reduce((sum, s) => sum + s.cost, 0),
    split,
    payload,
  };
}

/** Cheapest dv split for a given number of stages, or null if none closes. */
export function bestDesign(
  totalDv: number,
  stageCount: number,
  payload: number,
  tier: PartTier,
  surfaceGravity: number,
  costs: CostModel = DEFAULT_COSTS,
): RocketSizing | null {
  if (stageCount === 1) {
    return sizeRocket([totalDv], payload, tier, surfaceGravity, costs);
  }
  let best: RocketSizing | null = null;
  const consider = (split: number[]): void => {
    const d = sizeRocket(split, payload, tier, surfaceGravity, costs);
    if (d && (!best || d.cost < best.cost)) best = d;
  };
  if (stageCount === 2) {
    for (let f = 0.1; f <= 0.9; f += 0.005) {
      consider([totalDv * f, totalDv * (1 - f)]);
    }
  } else {
    for (let a = 0.1; a <= 0.8; a += 0.02) {
      for (let b = 0.1; b <= 0.9 - a; b += 0.02) {
        consider([totalDv * a, totalDv * b, totalDv * (1 - a - b)]);
      }
    }
  }
  return best;
}

/**
 * Propellant a single stage needs, as a multiple of its dead mass.
 * Falls straight out of the rocket equation and is the cleanest way to see the
 * payload ramp: dead mass grows, so propellant grows in proportion.
 */
export function propellantPerDeadMass(dv: number, tier: PartTier): number {
  const R = Math.exp(dv / (tier.isp * G0));
  const f = tier.tankFraction;
  const denom = 1 - f * (R - 1);
  if (denom <= 0) return Number.POSITIVE_INFINITY;
  return (R - 1) / denom;
}
