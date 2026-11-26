/**
 * Where does a single stage stop working?
 *
 * The design goal is that reaching orbit is achievable with one stage early on,
 * and that a rising payload pushes the player into staging without ever telling
 * them they must. This finds the payload at which that happens, which sets both
 * the mission payloads and a hard requirement on the parts catalogue.
 */

import {
  type PartTier,
  bestDesign,
  propellantPerDeadMass,
} from '../src/sizing.ts';

const TIERS: PartTier[] = [
  { name: 'tier 1-2 (early)', tankFraction: 0.14, isp: 285 },
  { name: 'tier 2 (improved)', tankFraction: 0.1, isp: 300 },
  { name: 'tier 3+ (best)', tankFraction: 0.06, isp: 340 },
];

const g = 9.81;
const ORBIT_DV = 3603; // measured by the ascent simulation at 1:10, 1 g
const POD_MASS = 800;

console.log('\nPROPELLANT NEEDED PER KG OF DEAD MASS, SINGLE STAGE TO ORBIT');
console.log(`  at 1:10 scale, 1 g, ascent cost ${ORBIT_DV} m/s\n`);
for (const t of TIERS) {
  const k = propellantPerDeadMass(ORBIT_DV, t);
  console.log(
    `  ${t.name.padEnd(20)} propellant >= ${k.toFixed(2)} x (payload + pod + engine)`,
  );
}

console.log('\nSINGLE-STAGE SIZE BY PAYLOAD (1:10 orbit)');
const payloads = [250, 500, 1_000, 2_000, 3_500, 5_000, 8_000, 12_000];

for (const tier of TIERS) {
  console.log(`\n  ${tier.name}`);
  console.log(
    '    payload kg'.padEnd(16) +
      'propellant t'.padStart(14) +
      'gross t'.padStart(10) +
      '2-stage gross t'.padStart(18) +
      '  single stage',
  );
  console.log('    ' + '-'.repeat(72));
  for (const payload of payloads) {
    const total = payload + POD_MASS;
    const one = bestDesign(ORBIT_DV, 1, total, tier, g);
    const two = bestDesign(ORBIT_DV, 2, total, tier, g);
    console.log(
      `    ${payload}`.padEnd(16) +
        (one ? (one.stages[0].propMass / 1000).toFixed(1) : '-').padStart(14) +
        (one ? (one.grossMass / 1000).toFixed(1) : '-').padStart(10) +
        (two ? (two.grossMass / 1000).toFixed(1) : '-').padStart(18) +
        (one ? '  yes' : '  NO, must stage'),
    );
  }
}

// --- Translating that into a tank catalogue requirement ------------------

console.log('\nWHAT A SINGLE STACK MUST HOLD FOR SSTO TO BE POSSIBLE');
console.log('  If the largest buildable stack holds less than this, staging is forced.\n');
console.log(
  '  payload kg'.padEnd(16) +
    TIERS.map((t) => t.name.split(' ')[0].padStart(12)).join('') +
    '   (tonnes of propellant)',
);
console.log('  ' + '-'.repeat(60));
for (const payload of payloads) {
  const cells = TIERS.map((tier) => {
    const one = bestDesign(ORBIT_DV, 1, payload + POD_MASS, tier, g);
    return (one ? (one.stages[0].propMass / 1000).toFixed(1) : 'n/a').padStart(12);
  });
  console.log(`  ${payload}`.padEnd(16) + cells.join(''));
}

// --- The ramp, expressed as mission payloads -----------------------------

console.log('\nSUGGESTED PAYLOAD RAMP, ASSUMING A 20 t SINGLE-STACK LIMIT');
const STACK_LIMIT = 20_000;
for (const tier of TIERS) {
  // Find the payload at which a single stage needs more propellant than a stack holds.
  let limit = 0;
  for (let p = 100; p <= 30_000; p += 50) {
    const one = bestDesign(ORBIT_DV, 1, p + POD_MASS, tier, g);
    if (!one || one.stages[0].propMass > STACK_LIMIT) break;
    limit = p;
  }
  console.log(
    `  ${tier.name.padEnd(20)} single stage works up to about ${(limit / 1000).toFixed(1)} t of payload`,
  );
}
console.log('');
