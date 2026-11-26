/**
 * Turns a design (a tree of parts) into a flight model (masses, thrust, stages).
 *
 * This is deliberately the ONLY place where a rocket's performance is derived.
 * The simulation and every number shown in the UI both read from compile(), so a
 * player who works out delta-v by hand always gets the same answer the game does.
 */

import { G0 } from './vec2.ts';
import { type World, pressureRatio } from './world.ts';

export type PartKind =
  | 'pod'
  | 'tank'
  | 'engine'
  | 'separator'
  | 'shield'
  | 'chute'
  | 'leg'
  | 'panel';

export interface PartDef {
  id: string;
  name: string;
  kind: PartKind;
  /** Mass without propellant, in kg. */
  dryMass: number;
  /** Usable propellant, in kg. */
  propellant?: number;
  /** Thrust in N at sea level and in vacuum. */
  thrustSL?: number;
  thrustVac?: number;
  /** Specific impulse in s at sea level and in vacuum. */
  ispSL?: number;
  ispVac?: number;
  /** Cross-section used for drag, in m^2. */
  area?: number;
}

export interface DesignNode {
  part: string;
  /** Lower stage numbers fire first and are jettisoned first. */
  stage: number;
  children?: DesignNode[];
}

export interface StageModel {
  index: number;
  dryMass: number;
  propMass: number;
  thrustSL: number;
  thrustVac: number;
  ispSL: number;
  ispVac: number;
  /** Mass of this stage plus everything it still carries, in kg. */
  massAtIgnition: number;
  massAtBurnout: number;
  /** Ideal speed budget from the rocket equation, in m/s. */
  deltaVVac: number;
  deltaVSL: number;
  burnTimeVac: number;
}

export interface FlightModel {
  stages: StageModel[];
  totalMass: number;
  /** Sum of the per-stage vacuum speed budgets, in m/s. */
  totalDeltaV: number;
  area: number;
}

interface StageParts {
  dryMass: number;
  propMass: number;
  thrustSL: number;
  thrustVac: number;
  /** Sum of thrust/Isp, used to combine engines correctly. */
  slFlowTerm: number;
  vacFlowTerm: number;
}

/**
 * Combining engines by averaging Isp is wrong. Total mass flow is the sum of the
 * individual flows, so the effective Isp is sum(thrust) / sum(thrust / Isp).
 */
const effectiveIsp = (thrust: number, flowTerm: number): number =>
  flowTerm > 0 ? thrust / flowTerm : 0;

export function compile(
  design: DesignNode,
  parts: Record<string, PartDef>,
): FlightModel {
  const byStage = new Map<number, StageParts>();
  let area = 0;

  const walk = (node: DesignNode): void => {
    const def = parts[node.part];
    if (!def) throw new Error(`compile: unknown part "${node.part}"`);

    let s = byStage.get(node.stage);
    if (!s) {
      s = {
        dryMass: 0,
        propMass: 0,
        thrustSL: 0,
        thrustVac: 0,
        slFlowTerm: 0,
        vacFlowTerm: 0,
      };
      byStage.set(node.stage, s);
    }

    s.dryMass += def.dryMass;
    s.propMass += def.propellant ?? 0;
    if (def.thrustSL && def.ispSL) {
      s.thrustSL += def.thrustSL;
      s.slFlowTerm += def.thrustSL / def.ispSL;
    }
    if (def.thrustVac && def.ispVac) {
      s.thrustVac += def.thrustVac;
      s.vacFlowTerm += def.thrustVac / def.ispVac;
    }
    area = Math.max(area, def.area ?? 0);

    for (const child of node.children ?? []) walk(child);
  };
  walk(design);

  const indices = [...byStage.keys()].sort((a, b) => a - b);
  const stageMass = (i: number): number => {
    const s = byStage.get(i);
    return s ? s.dryMass + s.propMass : 0;
  };

  const stages: StageModel[] = indices.map((index) => {
    const s = byStage.get(index)!;
    // Everything in this stage and every stage above it is still attached.
    const massAtIgnition = indices
      .filter((j) => j >= index)
      .reduce((sum, j) => sum + stageMass(j), 0);
    const massAtBurnout = massAtIgnition - s.propMass;

    const ispVac = effectiveIsp(s.thrustVac, s.vacFlowTerm);
    const ispSL = effectiveIsp(s.thrustSL, s.slFlowTerm);
    const ratio = massAtBurnout > 0 ? massAtIgnition / massAtBurnout : 1;
    const hasThrust = s.thrustVac > 0 && s.propMass > 0;

    return {
      index,
      dryMass: s.dryMass,
      propMass: s.propMass,
      thrustSL: s.thrustSL,
      thrustVac: s.thrustVac,
      ispSL,
      ispVac,
      massAtIgnition,
      massAtBurnout,
      deltaVVac: hasThrust ? ispVac * G0 * Math.log(ratio) : 0,
      deltaVSL: hasThrust ? ispSL * G0 * Math.log(ratio) : 0,
      burnTimeVac: hasThrust ? (s.propMass * ispVac * G0) / s.thrustVac : 0,
    };
  });

  return {
    stages,
    totalMass: indices.reduce((sum, i) => sum + stageMass(i), 0),
    totalDeltaV: stages.reduce((sum, s) => sum + s.deltaVVac, 0),
    area: area || 1,
  };
}

/** Thrust and Isp for a stage at a given altitude, interpolated on pressure. */
export function enginePerformance(
  stage: StageModel,
  world: World,
  altitude: number,
): { thrust: number; isp: number } {
  const p = pressureRatio(world, altitude);
  return {
    thrust: stage.thrustVac + (stage.thrustSL - stage.thrustVac) * p,
    isp: stage.ispVac + (stage.ispSL - stage.ispVac) * p,
  };
}

/** Thrust-to-weight at liftoff, using this world's surface gravity. */
export const liftoffTWR = (model: FlightModel, world: World): number => {
  const first = model.stages[0];
  if (!first) return 0;
  return first.thrustSL / (model.totalMass * world.config.surfaceGravity);
};
