/**
 * Asks whether staging is forced by physics in a scaled world, or whether a
 * single stack can reach orbit. This decides how mission 2 ("Drop the Dead
 * Weight") has to be built.
 *
 * A single stage has a hard ceiling no amount of propellant can beat. Adding
 * propellant also adds tank, so with tank dry mass a fraction f of propellant:
 *
 *   dv_max = Isp * g0 * ln(1 + 1/f)
 */

import { G0 } from '../src/vec2.ts';

const REQUIRED: Record<string, number> = {
  's10_g1': 3603,
  's10_g07': 3024,
  's10_thin': 3343,
  's20_g1': 2651,
  's20_g07': 2226,
  's5_g1': 4925,
  'real Earth': 9400,
};

const singleStageCeiling = (isp: number, tankFraction: number): number =>
  isp * G0 * Math.log(1 + 1 / tankFraction);

console.log('\nSINGLE-STAGE CEILING vs ASCENT REQUIREMENT');
console.log('Tank dry mass as a fraction of its propellant (real tanks: 0.05 to 0.12)\n');

const fractions = [0.05, 0.1, 0.15, 0.25, 0.42];
const isp = 300;
console.log(
  '  tank f'.padEnd(10) +
    'ceiling'.padStart(10) +
    fractions.map(() => '').join('') ,
);
for (const f of fractions) {
  console.log(
    `  ${f.toFixed(2).padEnd(8)}${singleStageCeiling(isp, f).toFixed(0).padStart(8)} m/s`,
  );
}

console.log('\n  world         required   ceiling(f=0.10)   single stage?');
console.log('  ' + '-'.repeat(58));
for (const [world, required] of Object.entries(REQUIRED)) {
  const ceiling = singleStageCeiling(isp, 0.1);
  const possible = ceiling > required;
  console.log(
    `  ${world.padEnd(14)}${required.toFixed(0).padStart(8)}${ceiling.toFixed(0).padStart(18)}   ${possible ? 'YES, comfortably' : 'no'}`,
  );
}

console.log('\nWHAT IT WOULD TAKE TO FORCE STAGING BY PHYSICS ALONE');
for (const [world, required] of Object.entries(REQUIRED)) {
  // Solve Isp * g0 * ln(1 + 1/f) = required for f.
  const needed = 1 / (Math.exp(required / (isp * G0)) - 1);
  const ispNeeded = required / (G0 * Math.log(1 + 1 / 0.1));
  console.log(
    `  ${world.padEnd(14)} tanks would need f > ${needed.toFixed(2)} (real: ~0.08), or Isp capped at ${ispNeeded.toFixed(0)} s`,
  );
}
console.log('');
