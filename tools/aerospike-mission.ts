/**
 * Can a mission be built that only the aerospike can fly?
 *
 * The comparison is kept at constant propellant (all kerolox) so the lesson is
 * about nozzle shape and not about hydrogen. A bell nozzle must be optimised for
 * one ambient pressure:
 *   - a sea-level bell has a small nozzle: fine low down, wasteful in vacuum
 *   - a vacuum bell has a huge nozzle: excellent in vacuum, feeble at sea level,
 *     so it needs a far bigger and heavier engine to lift off at all
 *   - an aerospike gets near-vacuum expansion without the sea-level penalty,
 *     at the cost of extra engine mass
 *
 * The question is whether there is a payload window where the aerospike closes a
 * single stage to orbit and neither bell can.
 */

import { type AscentVehicle, simulateAscent } from '../src/flight.ts';
import { PRESETS, buildWorld } from '../src/world.ts';

interface EngineType {
  name: string;
  ispSL: number;
  ispVac: number;
  /** Sea-level thrust as a fraction of vacuum thrust. */
  thrustRatio: number;
  /** Newtons of vacuum thrust per kg of engine. Lower means a heavier engine. */
  specificThrust: number;
  costPerKg: number;
  /** 1 = fixed bell nozzle. Above 1 = altitude compensating. */
  curve?: number;
}

const ENGINES: EngineType[] = [
  // Figures follow Merlin 1D: 282/311 s, 845/981 kN.
  {
    name: 'sea-level bell',
    ispSL: 282,
    ispVac: 311,
    thrustRatio: 0.86,
    specificThrust: 1000,
    costPerKg: 20,
  },
  // Follows Merlin Vacuum's 348 s. A 165:1 nozzle is badly over-expanded at sea
  // level, so both thrust and Isp collapse down low.
  {
    name: 'vacuum bell',
    ispSL: 200,
    ispVac: 348,
    thrustRatio: 0.55,
    specificThrust: 1000,
    costPerKg: 20,
  },
  // An intermediate nozzle, roughly 40:1. The compromise a sensible engineer
  // would reach for, and the real competition the aerospike has to beat.
  {
    name: 'mid-altitude bell',
    ispSL: 265,
    ispVac: 330,
    thrustRatio: 0.7,
    specificThrust: 1000,
    costPerKg: 20,
  },
  // Honest aerospike: matches the sea-level bell at sea level and the vacuum
  // bell in vacuum, beating neither at its own optimum. Its whole advantage is
  // the curve in between, which is what altitude compensation actually means.
  // Heavier engine for the same thrust, which is the real trade.
  {
    name: 'aerospike n=2',
    ispSL: 282,
    ispVac: 348,
    thrustRatio: 0.8,
    specificThrust: 700,
    costPerKg: 32,
    curve: 2,
  },
  {
    name: 'aerospike n=3',
    ispSL: 282,
    ispVac: 348,
    thrustRatio: 0.8,
    specificThrust: 700,
    costPerKg: 32,
    curve: 3,
  },
];

const world = buildWorld(PRESETS.s10_g1);
const POD_MASS = 800;
const TANK_FRACTION = 0.14; // tier 1 tanks
const LIFTOFF_TWR = 1.4;

/**
 * Builds a single-stage vehicle for a payload, sizing the engine so it achieves
 * the required thrust-to-weight at sea level. A vacuum bell therefore pays for a
 * much larger engine than it would need in space.
 */
function buildSSTO(
  engine: EngineType,
  payload: number,
  propMass: number,
): AscentVehicle & { cost: number; engineMass: number } {
  const tank = TANK_FRACTION * propMass;
  // Iterate because engine mass depends on total mass, which includes the engine.
  let engineMass = 500;
  let thrustSL = 0;
  for (let i = 0; i < 60; i++) {
    const total = payload + POD_MASS + tank + propMass + engineMass;
    thrustSL = LIFTOFF_TWR * total * world.config.surfaceGravity;
    const thrustVac = thrustSL / engine.thrustRatio;
    engineMass = thrustVac / engine.specificThrust;
  }
  const thrustVac = thrustSL / engine.thrustRatio;
  return {
    dryMass: payload + POD_MASS + tank + engineMass,
    propMass,
    thrustSL,
    thrustVac,
    ispSL: engine.ispSL,
    ispVac: engine.ispVac,
    ispCurveExponent: engine.curve ?? 1,
    area: 10,
    dragCoefficient: 0.3,
    engineMass,
    cost: engineMass * engine.costPerKg + tank * 10 + propMass * 0.005,
  };
}

/**
 * Largest payload this engine can put in orbit with one stage and one stack.
 * With tank fraction and thrust-to-weight fixed, mass ratio rises monotonically
 * with propellant, so a full stack is always the best case and is the only load
 * worth testing.
 */
function maxPayload(engine: EngineType, stackLimit: number): number {
  const reaches = (payload: number): boolean =>
    simulateAscent(world, buildSSTO(engine, payload, stackLimit), { dt: 0.05 })
      .success;

  if (!reaches(0)) return -1;
  let lo = 0;
  let hi = 30_000;
  while (hi - lo > 25) {
    const mid = (lo + hi) / 2;
    if (reaches(mid)) lo = mid;
    else hi = mid;
  }
  return Math.round(lo / 25) * 25;
}

const STACK_LIMIT = 20_000;

console.log('\nSINGLE STAGE TO ORBIT AT 1:10, TIER 1 TANKS, 20 t STACK LIMIT');
console.log('  all engines burn the same propellant, so only the nozzle differs\n');
console.log(
  '  engine'.padEnd(20) +
    'Isp SL/vac'.padStart(13) +
    'curve'.padStart(7) +
    'SL thrust %'.padStart(13) +
    'max payload'.padStart(14),
);
console.log('  ' + '-'.repeat(60));

const results = ENGINES.map((e) => {
  const payload = maxPayload(e, STACK_LIMIT);
  console.log(
    `  ${e.name}`.padEnd(20) +
      `${e.ispSL}/${e.ispVac}`.padStart(13) +
      `n=${e.curve ?? 1}`.padStart(7) +
      `${(e.thrustRatio * 100).toFixed(0)}%`.padStart(13) +
      `${payload} kg`.padStart(14),
  );
  return { engine: e, payload };
});

// --- Is there a window only the aerospike can fly? -----------------------

const spike = results.find((r) => r.engine.name === 'aerospike n=2')!;
const bells = results.filter((r) => !r.engine.name.startsWith('aerospike'));
const bestBell = bells.reduce((a, b) => (a.payload > b.payload ? a : b));

console.log('\nAEROSPIKE-ONLY WINDOW');
if (spike.payload > bestBell.payload) {
  console.log(
    `  payloads from ${bestBell.payload + 50} kg to ${spike.payload} kg are reachable by the aerospike alone`,
  );
  console.log(
    `  (best bell is the ${bestBell.engine.name} at ${bestBell.payload} kg)`,
  );
  const target = Math.round((bestBell.payload + spike.payload) / 2 / 50) * 50;
  console.log(`  suggested mission payload: ${target} kg, mid-window`);

  // Show what happens at that payload for every engine, with a full stack.
  console.log('\n  at the suggested payload, with a full 20 t stack:');
  for (const e of ENGINES) {
    const v = buildSSTO(e, target, STACK_LIMIT);
    const r = simulateAscent(world, v, { dt: 0.05 });
    console.log(
      `    ${e.name.padEnd(18)} engine ${(v.engineMass / 1000).toFixed(2)} t, ` +
        `needs ${r.totalDeltaV.toFixed(0)} m/s, ` +
        `${r.success ? 'REACHES ORBIT' : 'falls short'}`,
    );
  }
} else {
  console.log(
    `  none: the ${bestBell.engine.name} matches or beats the aerospike (${bestBell.payload} vs ${spike.payload} kg)`,
  );
  console.log('  the aerospike needs a bigger Isp advantage or a lighter engine');
}
console.log('');
