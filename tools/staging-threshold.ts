/**
 * Finds the world configurations where a single stage physically cannot reach
 * orbit, so staging is forced by the world rather than by mission constraints.
 *
 * Sweeps planet scale against atmosphere thickness. Atmosphere is expressed as a
 * fraction of planet radius, since that is what drives the climb:
 *   real Earth  ~1.6% of radius
 *   KSP Kerbin  ~11.7% of radius
 *
 * A single stage has a ceiling no amount of propellant beats, because more
 * propellant needs more tank. That ceiling depends on the quality of the parts
 * the player has, so the boundary is swept against part quality too.
 */

import { G0 } from '../src/vec2.ts';
import { type WorldConfig, buildWorld, EARTH_RADIUS } from '../src/world.ts';
import { type AscentVehicle, simulateAscent } from '../src/flight.ts';
import { circularSpeed } from '../src/orbit.ts';

const POD_MASS = 800; // kg
const ENGINE_SPECIFIC_THRUST = 1000; // N per kg of engine, typical of real engines
const LIFTOFF_TWR = 1.4;

interface PartTier {
  name: string;
  /** Tank dry mass as a fraction of the propellant it holds. */
  tankFraction: number;
  /** Effective specific impulse over the climb, in s. */
  isp: number;
}

const TIERS: PartTier[] = [
  { name: 'early parts', tankFraction: 0.14, isp: 285 },
  { name: 'mid parts', tankFraction: 0.1, isp: 300 },
  { name: 'best parts', tankFraction: 0.06, isp: 340 },
];

/** Best speed budget any single stage can reach with a given tier of parts. */
function singleStageCeiling(tier: PartTier, surfaceGravity: number): number {
  const prop = 5_000_000; // large enough to approach the asymptote
  const tank = tier.tankFraction * prop;
  // The engine is sized for liftoff thrust, which itself scales with total mass.
  const k = (LIFTOFF_TWR * surfaceGravity) / ENGINE_SPECIFIC_THRUST;
  const m0 = (POD_MASS + tank + prop) / (1 - k);
  return tier.isp * G0 * Math.log(m0 / (m0 - prop));
}

/** A vehicle with far more propellant than any real design, used as a probe. */
function probeVehicle(surfaceGravity: number): AscentVehicle {
  const dryMass = 2_000;
  const propMass = 98_000;
  const thrustSL = LIFTOFF_TWR * (dryMass + propMass) * surfaceGravity;
  return {
    dryMass,
    propMass,
    thrustSL,
    thrustVac: thrustSL * 1.09,
    ispSL: 282,
    ispVac: 311,
    area: 10,
    dragCoefficient: 0.3,
  };
}

const makeConfig = (
  scaleDivisor: number,
  surfaceGravity: number,
  atmFraction: number,
): WorldConfig => {
  const atmosphereTop = (atmFraction * EARTH_RADIUS) / scaleDivisor;
  return {
    id: `s${scaleDivisor}_atm${(atmFraction * 100).toFixed(0)}`,
    label: '',
    scaleDivisor,
    surfaceGravity,
    atmosphereScaleHeight: atmosphereTop / 12,
    atmosphereTop,
    surfaceDensity: 1.225,
    moonSurfaceGravity: surfaceGravity / 6,
  };
};

function measure(scaleDivisor: number, surfaceGravity: number, atmFraction: number) {
  const world = buildWorld(makeConfig(scaleDivisor, surfaceGravity, atmFraction));
  const r = simulateAscent(world, probeVehicle(surfaceGravity), { dt: 0.05 });
  return {
    dv: r.totalDeltaV,
    minutes: r.timeToOrbit / 60,
    orbitSpeed: circularSpeed(world.mu, world.radius + world.parkingOrbitAltitude),
    orbitAltKm: world.parkingOrbitAltitude / 1000,
    radiusKm: world.radius / 1000,
    ok: r.success,
  };
}

const g = 9.81;

// --- Validation against the real world ------------------------------------

const real = measure(1, g, 0.0157);
console.log('\nMODEL CHECK AGAINST REAL EARTH');
console.log(
  `  ascent cost ${real.dv.toFixed(0)} m/s, climb ${real.minutes.toFixed(1)} min  (published: 9300 to 9700 m/s, 8 to 9 min)`,
);

console.log('\nSINGLE-STAGE CEILING BY PART QUALITY');
for (const t of TIERS) {
  console.log(
    `  ${t.name.padEnd(12)} tank ${t.tankFraction.toFixed(2)} of propellant, Isp ${t.isp} s  ->  ceiling ${singleStageCeiling(t, g).toFixed(0)} m/s`,
  );
}

// --- The sweep ------------------------------------------------------------

const scales = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const atmFractions = [0.016, 0.05, 0.1, 0.15, 0.2, 0.3];

console.log('\nASCENT COST (m/s), SCALE vs ATMOSPHERE THICKNESS');
console.log('  blank = the probe vehicle could not reach orbit at all\n');
const head =
  '  scale'.padEnd(9) +
  atmFractions.map((f) => `atm ${(f * 100).toFixed(1)}%`.padStart(11)).join('');
console.log(head);
console.log('  ' + '-'.repeat(head.length - 2));
for (const s of scales) {
  const cells = atmFractions.map((f) => {
    const r = measure(s, g, f);
    return (r.ok ? r.dv.toFixed(0) : '-').padStart(11);
  });
  console.log(`  1:${s}`.padEnd(9) + cells.join(''));
}

// --- Boundary per part tier ----------------------------------------------

console.log('\nBOUNDARY: SMALLEST WORLD THAT STILL FORCES ONE STAGING EVENT');
console.log('  (a single stage cannot reach orbit at or above this scale)\n');
const bHead =
  '  atmosphere'.padEnd(16) + TIERS.map((t) => t.name.padStart(14)).join('');
console.log(bHead);
console.log('  ' + '-'.repeat(bHead.length - 2));

for (const f of atmFractions) {
  const cells = TIERS.map((t) => {
    const ceiling = singleStageCeiling(t, g);
    let found: number | null = null;
    for (let s = 1; s <= 12; s += 0.25) {
      const r = measure(s, g, f);
      if (!r.ok) {
        found = s; // too demanding even for the probe, so certainly forced
        continue;
      }
      if (r.dv > ceiling) found = s;
      else break;
    }
    return (found === null ? 'never' : `1:${found.toFixed(2)}`).padStart(14);
  });
  console.log(`  ${(f * 100).toFixed(1)}% of radius`.padEnd(16) + cells.join(''));
}

// --- Playability of the worlds that force staging ------------------------

console.log('\nPLAYABILITY OF WORLDS THAT FORCE STAGING (mid parts)');
const midCeiling = singleStageCeiling(TIERS[1], g);
const candidates: Array<[number, number]> = [
  [1, 0.016],
  [2, 0.05],
  [2.5, 0.1],
  [3, 0.1],
  [3.5, 0.15],
  [4, 0.2],
  [5, 0.3],
];
console.log(
  '  world'.padEnd(18) +
    'R km'.padStart(8) +
    'ascent'.padStart(9) +
    'climb min'.padStart(11) +
    'orbit km'.padStart(10) +
    'orbit m/s'.padStart(11) +
    '  verdict',
);
console.log('  ' + '-'.repeat(75));
for (const [s, f] of candidates) {
  const r = measure(s, g, f);
  console.log(
    `  1:${s}, atm ${(f * 100).toFixed(0)}%`.padEnd(18) +
      r.radiusKm.toFixed(0).padStart(8) +
      (r.ok ? r.dv.toFixed(0) : '>10400').padStart(9) +
      (r.ok ? r.minutes.toFixed(1) : '-').padStart(11) +
      r.orbitAltKm.toFixed(0).padStart(10) +
      r.orbitSpeed.toFixed(0).padStart(11) +
      `  ${!r.ok || r.dv > midCeiling ? 'FORCED' : 'optional'}`,
  );
}
console.log('');
