/**
 * Measures what each world preset actually costs to fly, so the scale decision
 * rests on simulated numbers rather than on scaling real-world figures by hand.
 *
 * The same vehicle flies every world. Only thrust is adjusted, to hold the same
 * thrust-to-weight at liftoff, so differences come from the world alone.
 */

import { G0 } from '../src/vec2.ts';
import { PRESETS, atmosphereFraction, buildWorld } from '../src/world.ts';
import { type AscentVehicle, simulateAscent } from '../src/flight.ts';
import { circularSpeed, hohmann, period, elementsFromState } from '../src/orbit.ts';

const LIFTOFF_TWR = 1.4;
const DRY_MASS = 5_000;
const PROP_MASS = 45_000;
const REFERENCE_ISP = 300;

const vehicleFor = (surfaceGravity: number): AscentVehicle => {
  const thrustSL = LIFTOFF_TWR * (DRY_MASS + PROP_MASS) * surfaceGravity;
  return {
    dryMass: DRY_MASS,
    propMass: PROP_MASS,
    thrustSL,
    thrustVac: thrustSL * 1.09,
    ispSL: 282,
    ispVac: 311,
    area: 10,
    dragCoefficient: 0.3,
  };
};

const pad = (s: string, n: number) => s.padStart(n);
const row = (cells: string[], widths: number[]) =>
  cells.map((c, i) => pad(c, widths[i])).join('');

const widths = [22, 9, 9, 9, 9, 9, 10, 9, 9];
const header = [
  'preset',
  'R km',
  'atm %R',
  'orbit km',
  'vOrb',
  'lap min',
  'ascent dv',
  'losses',
  'massRat',
];

console.log('\nASCENT COST BY WORLD PRESET');
console.log(
  `same vehicle everywhere: ${DRY_MASS + PROP_MASS} kg, TWR ${LIFTOFF_TWR}, Isp ${282}/${311} s\n`,
);
console.log(row(header, widths));
console.log('-'.repeat(widths.reduce((a, b) => a + b, 0)));

interface Summary {
  id: string;
  ascent: number;
  orbitSpeed: number;
  losses: number;
  massRatio: number;
  moonDv: number;
  moonDays: number;
  lapMinutes: number;
  orbitAltKm: number;
}
const summaries: Summary[] = [];

for (const key of Object.keys(PRESETS)) {
  const world = buildWorld(PRESETS[key]);
  const result = simulateAscent(world, vehicleFor(world.config.surfaceGravity), {
    dt: 0.05,
  });

  const rPark = world.radius + world.parkingOrbitAltitude;
  const vOrb = circularSpeed(world.mu, rPark);
  const lap = (2 * Math.PI * rPark) / vOrb / 60;
  // Mass ratio a single stage would need to cover the measured ascent cost.
  const massRatio = Math.exp(result.totalDeltaV / (REFERENCE_ISP * G0));
  const toMoon = hohmann(world.mu, rPark, world.moonOrbitRadius);
  const moonPeriod =
    period(
      elementsFromState(
        { x: world.moonOrbitRadius, y: 0 },
        { x: 0, y: circularSpeed(world.mu, world.moonOrbitRadius) },
        world.mu,
      ),
    ) / 86_400;

  summaries.push({
    id: world.config.id,
    ascent: result.totalDeltaV,
    orbitSpeed: vOrb,
    losses: result.losses,
    massRatio,
    moonDv: toMoon.first,
    moonDays: toMoon.flightTime / 86_400,
    lapMinutes: lap,
    orbitAltKm: world.parkingOrbitAltitude / 1000,
  });

  console.log(
    row(
      [
        `${world.config.id}${result.success ? '' : ' (FAILED)'}`,
        (world.radius / 1000).toFixed(0),
        (atmosphereFraction(world) * 100).toFixed(1),
        (world.parkingOrbitAltitude / 1000).toFixed(0),
        vOrb.toFixed(0),
        lap.toFixed(1),
        result.totalDeltaV.toFixed(0),
        result.losses.toFixed(0),
        massRatio.toFixed(2),
      ],
      widths,
    ),
  );
}

console.log('\nMOON TRIP BY PRESET');
const w2 = [22, 12, 12, 14];
console.log(row(['preset', 'moon dv', 'trip days', 'moon lap days'], w2));
console.log('-'.repeat(w2.reduce((a, b) => a + b, 0)));
for (const key of Object.keys(PRESETS)) {
  const world = buildWorld(PRESETS[key]);
  const rPark = world.radius + world.parkingOrbitAltitude;
  const toMoon = hohmann(world.mu, rPark, world.moonOrbitRadius);
  const moonLap =
    (2 * Math.PI * Math.sqrt(world.moonOrbitRadius ** 3 / world.mu)) / 86_400;
  console.log(
    row(
      [
        world.config.id,
        toMoon.first.toFixed(0),
        (toMoon.flightTime / 86_400).toFixed(2),
        moonLap.toFixed(1),
      ],
      w2,
    ),
  );
}

console.log('\nSTAGING PRESSURE');
console.log(
  'Propellant fraction a single stage needs to reach orbit at Isp 300 s.',
);
console.log('Above roughly 0.85 staging is forced; below 0.7 it is optional.\n');
for (const s of summaries) {
  const fraction = 1 - 1 / s.massRatio;
  const verdict =
    fraction > 0.85 ? 'staging forced' : fraction > 0.7 ? 'staging rewarded' : 'single stage is easy';
  console.log(
    `  ${s.id.padEnd(12)} ascent ${s.ascent.toFixed(0).padStart(5)} m/s   propellant fraction ${fraction.toFixed(2)}   ${verdict}`,
  );
}

// Real Earth, for reference.
const realEarthDv = 9_400;
const realFraction = 1 - 1 / Math.exp(realEarthDv / (REFERENCE_ISP * G0));
console.log(
  `  ${'real Earth'.padEnd(12)} ascent ${realEarthDv} m/s   propellant fraction ${realFraction.toFixed(2)}   staging forced`,
);
console.log('');
