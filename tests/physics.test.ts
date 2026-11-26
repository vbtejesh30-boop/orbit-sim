/**
 * Physics test suite. These exist so that the numbers the game shows can be
 * trusted, and so a player who checks the maths by hand agrees with the game.
 */

import { type Vec2, len, sub, G0, TAU } from '../src/vec2.ts';
import {
  apoapsis,
  circularSpeed,
  elementsFromState,
  hohmann,
  period,
  periapsis,
  propagate,
  specificEnergy,
  speedAtRadius,
  stateFromElements,
  timeToApoapsis,
} from '../src/orbit.ts';
import {
  energyDrift,
  gravityAccel,
  stepRK4,
  stepVerlet,
} from '../src/flight.ts';
import { type PartDef, compile } from '../src/rocket.ts';
import { PRESETS, buildWorld } from '../src/world.ts';

let passed = 0;
const failures: string[] = [];

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) {
    passed++;
  } else {
    failures.push(`${name}${detail ? ` -- ${detail}` : ''}`);
  }
}

function close(
  name: string,
  actual: number,
  expected: number,
  tolerance: number,
): void {
  const err =
    expected === 0 ? Math.abs(actual) : Math.abs((actual - expected) / expected);
  check(
    name,
    err <= tolerance,
    `got ${actual.toPrecision(10)}, expected ${expected.toPrecision(10)}, rel err ${err.toExponential(2)}`,
  );
}

const world = buildWorld(PRESETS.s10_g1);
const mu = world.mu;
const r0 = world.radius + world.parkingOrbitAltitude;

// --- Orbit shape ----------------------------------------------------------

{
  const position: Vec2 = { x: r0, y: 0 };
  const velocity: Vec2 = { x: 0, y: circularSpeed(mu, r0) };
  const el = elementsFromState(position, velocity, mu);
  close('circular: eccentricity is zero', el.e, 0, 1e-9);
  close('circular: semi-major axis equals radius', el.a, r0, 1e-12);
  close(
    'circular: period matches 2*pi*sqrt(a^3/mu)',
    period(el),
    TAU * Math.sqrt(r0 ** 3 / mu),
    1e-12,
  );
  check('circular: orbit is prograde', el.retrograde === false);
}

// --- Round trips between state vectors and elements -----------------------

for (const [label, velFactor, retro] of [
  ['elliptical prograde', 1.25, false],
  ['elliptical retrograde', 1.25, true],
  ['near-circular prograde', 1.001, false],
] as const) {
  const position: Vec2 = { x: r0, y: 0 };
  const vy = circularSpeed(mu, r0) * velFactor * (retro ? -1 : 1);
  const velocity: Vec2 = { x: 0, y: vy };
  const el = elementsFromState(position, velocity, mu);
  const back = stateFromElements(el);
  close(`${label}: position round trip`, len(sub(back.position, position)), 0, 1e-6);
  close(`${label}: velocity round trip`, len(sub(back.velocity, velocity)), 0, 1e-6);
  check(`${label}: retrograde flag`, el.retrograde === retro);
}

// --- On-rails propagation is exact over long spans ------------------------

{
  const position: Vec2 = { x: r0, y: 0 };
  const velocity: Vec2 = { x: 0, y: circularSpeed(mu, r0) * 1.3 };
  const el = elementsFromState(position, velocity, mu);
  const T = period(el);

  const oneLap = stateFromElements(propagate(el, T));
  close('on-rails: returns to start after one period', len(sub(oneLap.position, position)), 0, 1e-6);

  // Time warp can cover thousands of orbits. Position error is measured against
  // the orbit's own size, since an absolute metre figure means nothing on its own.
  const manyLaps = stateFromElements(propagate(el, T * 5000));
  const driftFraction = len(sub(manyLaps.position, position)) / r0;
  check(
    'on-rails: no meaningful drift after 5000 periods',
    driftFraction < 1e-9,
    `drift ${(driftFraction * r0 * 1000).toFixed(3)} mm, ${driftFraction.toExponential(2)} of orbit radius`,
  );

  const e0 = specificEnergy(position, velocity, mu);
  const e1 = specificEnergy(manyLaps.position, manyLaps.velocity, mu);
  close('on-rails: energy is exactly conserved', e1, e0, 1e-12);
}

// --- Vis-viva and apsides ------------------------------------------------

{
  const position: Vec2 = { x: r0, y: 0 };
  const velocity: Vec2 = { x: 0, y: circularSpeed(mu, r0) * 1.2 };
  const el = elementsFromState(position, velocity, mu);
  const rp = periapsis(el);
  const ra = apoapsis(el);
  // Angular momentum is conserved, so r*v is equal at both apsides.
  const vp = speedAtRadius(el, rp);
  const va = speedAtRadius(el, ra);
  close('apsides: angular momentum matches at both ends', rp * vp, ra * va, 1e-9);
  close('periapsis: launch point is the periapsis', rp, r0, 1e-9);

  const atApo = stateFromElements(propagate(el, timeToApoapsis(el)));
  close('timeToApoapsis: lands on apoapsis radius', len(atApo.position), ra, 1e-7);
  close('timeToApoapsis: equals half the period', timeToApoapsis(el), period(el) / 2, 1e-9);
}

// --- Transfer orbits -----------------------------------------------------

{
  const r1 = world.radius + world.parkingOrbitAltitude;
  const r2 = world.moonOrbitRadius;
  const h = hohmann(mu, r1, r2);

  // Apply the first impulse and confirm the resulting orbit actually reaches r2.
  const position: Vec2 = { x: r1, y: 0 };
  const velocity: Vec2 = { x: 0, y: circularSpeed(mu, r1) + h.first };
  const el = elementsFromState(position, velocity, mu);
  close('hohmann: transfer apoapsis reaches the target radius', apoapsis(el), r2, 1e-9);
  close('hohmann: flight time matches half the transfer period', h.flightTime, period(el) / 2, 1e-9);

  // Arriving speed plus the second impulse must equal circular speed at r2.
  const arrival = speedAtRadius(el, r2);
  close('hohmann: second burn circularises exactly', arrival + h.second, circularSpeed(mu, r2), 1e-9);
}

// --- Integrator behaviour ------------------------------------------------

{
  const verlet = energyDrift(mu, r0, 100, 400, stepVerlet);
  const rk4 = energyDrift(mu, r0, 100, 400, stepRK4);
  check(
    'integrator: Verlet keeps energy error bounded over 100 orbits',
    verlet < 1e-3,
    `max relative energy error ${verlet.toExponential(2)}`,
  );
  check(
    'integrator: RK4 energy error recorded',
    Number.isFinite(rk4),
    `max relative energy error ${rk4.toExponential(2)}`,
  );
  console.log(
    `  note: over 100 orbits at 400 steps/orbit, Verlet energy error ${verlet.toExponential(2)}, RK4 ${rk4.toExponential(2)}; on-rails is exact`,
  );
}

// --- The rocket equation -------------------------------------------------

{
  // No gravity, no drag: a pure burn must reproduce Isp * g0 * ln(mass ratio).
  const isp = 320;
  const dryMass = 5_000;
  const propMass = 20_000;
  const thrust = 400_000;
  const ideal = isp * G0 * Math.log((dryMass + propMass) / dryMass);

  let position: Vec2 = { x: 0, y: 0 };
  let velocity: Vec2 = { x: 0, y: 0 };
  let propellant = propMass;
  const dt = 0.002;
  while (propellant > 0) {
    const mass = dryMass + propellant;
    const flow = thrust / (isp * G0);
    const step = Math.min(dt, propellant / flow);
    ({ position, velocity } = stepVerlet(
      position,
      velocity,
      () => ({ x: thrust / mass, y: 0 }),
      step,
    ));
    propellant -= flow * step;
  }
  close('rocket equation: simulated burn matches the analytic result', len(velocity), ideal, 1e-4);
}

// --- compile() is the single source of truth ------------------------------

{
  const parts: Record<string, PartDef> = {
    // Placeholder figures. Real engine data comes from the Week 1 data pass.
    pod: { id: 'pod', name: 'Capsule', kind: 'pod', dryMass: 800, area: 7 },
    tank_big: { id: 'tank_big', name: 'Large tank', kind: 'tank', dryMass: 2_000, propellant: 18_000, area: 10 },
    tank_small: { id: 'tank_small', name: 'Small tank', kind: 'tank', dryMass: 600, propellant: 5_400, area: 7 },
    eng_sl: {
      id: 'eng_sl', name: 'Workhorse', kind: 'engine', dryMass: 1_400,
      thrustSL: 700_000, thrustVac: 760_000, ispSL: 282, ispVac: 311, area: 10,
    },
    eng_vac: {
      id: 'eng_vac', name: 'Vacuum Specialist', kind: 'engine', dryMass: 500,
      thrustSL: 60_000, thrustVac: 180_000, ispSL: 180, ispVac: 348, area: 7,
    },
    sep: { id: 'sep', name: 'Separator', kind: 'separator', dryMass: 90 },
  };

  const design = {
    part: 'eng_sl',
    stage: 0,
    children: [
      {
        part: 'tank_big',
        stage: 0,
        children: [
          {
            part: 'sep',
            stage: 0,
            children: [
              {
                part: 'eng_vac',
                stage: 1,
                children: [
                  { part: 'tank_small', stage: 1, children: [{ part: 'pod', stage: 2 }] },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  const model = compile(design, parts);
  check('compile: produces three stages', model.stages.length === 3, `got ${model.stages.length}`);

  const expectedTotal =
    800 + 2_000 + 18_000 + 600 + 5_400 + 1_400 + 500 + 90;
  close('compile: total mass is the sum of the parts', model.totalMass, expectedTotal, 1e-12);

  // The headline check: every displayed stage figure must be reproducible by a
  // player with a calculator, using only the masses and Isp the game shows.
  for (const stage of model.stages) {
    if (stage.deltaVVac === 0) continue;
    const byHand =
      stage.ispVac * G0 * Math.log(stage.massAtIgnition / stage.massAtBurnout);
    close(`compile: stage ${stage.index} delta-v is hand-checkable`, stage.deltaVVac, byHand, 1e-12);
  }

  // Upper stages must be lighter than lower ones, since they carry less.
  const ignitionMasses = model.stages.map((s) => s.massAtIgnition);
  check(
    'compile: ignition mass decreases up the stack',
    ignitionMasses.every((m, i) => i === 0 || m < ignitionMasses[i - 1]),
    ignitionMasses.map((m) => Math.round(m)).join(' > '),
  );

  // Two identical engines must give twice the thrust at the same Isp.
  const one = compile({ part: 'eng_sl', stage: 0, children: [{ part: 'tank_big', stage: 0 }] }, parts);
  const two = compile(
    { part: 'eng_sl', stage: 0, children: [{ part: 'eng_sl', stage: 0 }, { part: 'tank_big', stage: 0 }] },
    parts,
  );
  close('compile: paired engines double the thrust', two.stages[0].thrustVac, one.stages[0].thrustVac * 2, 1e-12);
  close('compile: paired engines keep the same Isp', two.stages[0].ispVac, one.stages[0].ispVac, 1e-12);

  // Mixed engines: Isp must come from total flow, not a naive average.
  const mixed = compile(
    { part: 'eng_sl', stage: 0, children: [{ part: 'eng_vac', stage: 0 }, { part: 'tank_big', stage: 0 }] },
    parts,
  );
  const naiveAverage = (311 + 348) / 2;
  const flowCorrect = (760_000 + 180_000) / (760_000 / 311 + 180_000 / 348);
  close('compile: mixed engines use flow-weighted Isp', mixed.stages[0].ispVac, flowCorrect, 1e-12);
  check(
    'compile: flow-weighted Isp differs from a naive average',
    Math.abs(mixed.stages[0].ispVac - naiveAverage) > 1,
    `flow ${flowCorrect.toFixed(2)} vs average ${naiveAverage.toFixed(2)}`,
  );
}

// --- Gravity direction ---------------------------------------------------

{
  const a = gravityAccel({ x: world.radius, y: 0 }, mu);
  close('gravity: surface acceleration equals the configured value', len(a), world.config.surfaceGravity, 1e-12);
  check('gravity: points toward the centre', a.x < 0 && Math.abs(a.y) < 1e-9);
}

// --- Report --------------------------------------------------------------

console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const f of failures) console.log(`  FAIL ${f}`);
  process.exitCode = 1;
}
