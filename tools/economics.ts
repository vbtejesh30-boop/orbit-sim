/**
 * Does staging actually save money, and where?
 *
 * Staging wins in reality because the required mass ratio (about 24 on Earth) is
 * far beyond what one stage can hold. When the required ratio is small, the extra
 * engine and separator can cost more than they save. This works out which.
 */

import { type PartTier, bestDesign } from '../src/sizing.ts';

const TIERS: PartTier[] = [
  { name: 'early', tankFraction: 0.14, isp: 285 },
  { name: 'mid', tankFraction: 0.1, isp: 300 },
  { name: 'best', tankFraction: 0.06, isp: 340 },
];

const g = 9.81;
const PAYLOAD = 2_000; // kg to orbit

const SCENARIOS: Array<{ label: string; dv: number }> = [
  { label: '1:10 orbit', dv: 3603 },
  { label: '1:10 Moon landing + return', dv: 7400 },
  { label: '1:5 orbit', dv: 4925 },
  { label: '1:3 orbit (10% atm)', dv: 6749 },
  { label: 'real Earth orbit', dv: 9862 },
];

console.log(`\nCOST OF REACHING ORBIT, ${PAYLOAD} kg PAYLOAD`);
console.log('Engines 20/kg, tanks 10/kg, propellant 0.005/kg.\n');

for (const tier of TIERS) {
  console.log(`  ${tier.name} parts (tank ${tier.tankFraction}, Isp ${tier.isp} s)`);
  console.log(
    '    scenario'.padEnd(32) +
      '1 stage'.padStart(12) +
      '2 stages'.padStart(12) +
      '3 stages'.padStart(12) +
      '   cheapest  saving',
  );
  console.log('    ' + '-'.repeat(84));

  for (const sc of SCENARIOS) {
    const designs = [1, 2, 3].map((n) => bestDesign(sc.dv, n, PAYLOAD, tier, g));
    const cells = designs.map((d) =>
      (d ? Math.round(d.cost).toLocaleString() : 'impossible').padStart(12),
    );
    const viable = designs
      .map((d, i) => ({ d, n: i + 1 }))
      .filter((x) => x.d !== null) as Array<{
      d: NonNullable<(typeof designs)[0]>;
      n: number;
    }>;
    const cheapest = viable.reduce((a, b) => (a.d.cost < b.d.cost ? a : b));
    const single = designs[0];
    const saving = single
      ? `${(((single.cost - cheapest.d.cost) / single.cost) * 100).toFixed(0)}%`
      : 'n/a';
    console.log(
      `    ${sc.label}`.padEnd(32) +
        cells.join('') +
        `   ${cheapest.n} stage${cheapest.n > 1 ? 's' : ''}`.padEnd(11) +
        saving.padStart(6),
    );
  }
  console.log('');
}

console.log('CHEAPEST TWO-STAGE SPLIT (mid parts)');
const mid = TIERS[1];
for (const sc of SCENARIOS) {
  const two = bestDesign(sc.dv, 2, PAYLOAD, mid, g);
  if (!two) continue;
  console.log(
    `  ${sc.label.padEnd(30)} booster takes ${((two.split[0] / sc.dv) * 100).toFixed(0)}% of the speed budget`,
  );
}
console.log('');
