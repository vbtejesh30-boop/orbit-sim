/**
 * Flies the demo's preset rocket with an autopilot that follows the same
 * steering guide the demo draws. If this cannot reach orbit, no player will.
 */

import { G0 } from '../src/vec2.ts';

const W = {
  radius: 637_100,
  g: 9.81,
  atmTop: 60_000,
  H: 5_000,
  rho0: 1.225,
};
const MU = W.g * W.radius * W.radius;
const PAYLOAD = 700;
const AREA = 5.0;
const CD = 0.3;

interface Stage {
  name: string;
  dryMass: number;
  prop: number;
  thrustSL: number;
  thrustVac: number;
  ispSL: number;
  ispVac: number;
}

const stages = (): Stage[] => [
  { name: 'Booster', dryMass: 900, prop: 4000, thrustSL: 105_000, thrustVac: 116_000, ispSL: 282, ispVac: 311 },
  { name: 'Upper', dryMass: 350, prop: 900, thrustSL: 11_000, thrustVac: 20_000, ispSL: 200, ispVac: 348 },
];

const pr = (alt: number) => (alt >= W.atmTop ? 0 : Math.exp(-Math.max(alt, 0) / W.H));
const rho = (alt: number) => (alt >= W.atmTop ? 0 : W.rho0 * pr(alt));

function fly(verbose: boolean, pitchEnd = W.atmTop, exponent = 0.5) {
  const st = stages();
  let active = 0;
  let pos = { x: W.radius, y: 0 };
  let vel = { x: 0, y: 0 };
  let t = 0;
  let dvSpent = 0;
  let maxQ = 0;
  const dt = 0.02;
  const targetR = W.radius + W.atmTop + 10_000;
  let staged = -1;

  const mass = () => {
    let m = PAYLOAD;
    for (let i = active; i < st.length; i++) m += st[i].dryMass + st[i].prop;
    return m;
  };

  for (; t < 1200; t += dt) {
    const r = Math.hypot(pos.x, pos.y);
    const alt = r - W.radius;
    if (alt < -50) return { ok: false, reason: 'crashed', t, dvSpent, maxQ, alt };

    // Autopilot: the demo's own guide curve.
    const frac = Math.min(1, Math.max(0, (alt - 0.004 * W.radius) / (pitchEnd - 0.004 * W.radius)));
    const pitch = (Math.PI / 2) * Math.pow(frac, exponent);
    const up = { x: pos.x / r, y: pos.y / r };
    const east = { x: -up.y, y: up.x };
    const dir = {
      x: up.x * Math.cos(pitch) + east.x * Math.sin(pitch),
      y: up.y * Math.cos(pitch) + east.y * Math.sin(pitch),
    };

    // Drop a spent stage as soon as it is dry.
    if (st[active].prop <= 0 && active < st.length - 1) {
      active++;
      staged = t;
      if (verbose) console.log(`  staged at t=${t.toFixed(0)}s, alt ${(alt / 1000).toFixed(1)} km`);
    }

    const s = st[active];
    const p = pr(alt);
    const thrust = s.prop > 0 ? s.thrustVac + (s.thrustSL - s.thrustVac) * p : 0;
    const isp = s.ispVac + (s.ispSL - s.ispVac) * p;
    const m = mass();

    // Stop burning once the high point is where we want it.
    const v2 = vel.x * vel.x + vel.y * vel.y;
    const energy = v2 / 2 - MU / r;
    const a = -MU / (2 * energy);
    const hMom = pos.x * vel.y - pos.y * vel.x;
    const ecc = Math.sqrt(Math.max(0, 1 + (2 * energy * hMom * hMom) / (MU * MU)));
    // A stationary vehicle on the pad has eccentricity 1 and an infinite high
    // point, which is mathematically true and useless here. Treat anything that
    // is not a sensible ellipse as "not yet orbital" so the engine keeps firing.
    const orbital = a > 0 && ecc < 1 && Number.isFinite(a);
    const apo = orbital ? a * (1 + ecc) : 0;
    const peri = orbital ? a * (1 - ecc) : 0;

    let burn = thrust;
    if (apo >= targetR && peri >= W.radius + W.atmTop) {
      return {
        ok: true, reason: 'orbit', t, dvSpent, maxQ,
        periAlt: peri - W.radius, apoAlt: apo - W.radius,
        dvLeft: leftover(st, active, PAYLOAD), staged,
      };
    }
    // Coast if the high point is set but we are still climbing to it.
    if (apo >= targetR && alt < W.atmTop) burn = 0;

    const d = rho(alt);
    const speed = Math.sqrt(v2);
    maxQ = Math.max(maxQ, 0.5 * d * v2);

    const grav = -MU / (r * r * r);
    let ax = pos.x * grav + (burn * dir.x) / m;
    let ay = pos.y * grav + (burn * dir.y) / m;
    if (d > 0 && speed > 0) {
      const dragA = (0.5 * d * v2 * CD * AREA) / m;
      ax -= (vel.x / speed) * dragA;
      ay -= (vel.y / speed) * dragA;
    }

    if (t < 1 && r <= W.radius && burn / m < W.g) {
      // Still on the pad.
      if (burn > 0) s.prop = Math.max(0, s.prop - (burn / (isp * G0)) * dt);
      continue;
    }

    pos = { x: pos.x + vel.x * dt + 0.5 * ax * dt * dt, y: pos.y + vel.y * dt + 0.5 * ay * dt * dt };
    vel = { x: vel.x + ax * dt, y: vel.y + ay * dt };

    if (burn > 0) {
      s.prop = Math.max(0, s.prop - (burn / (isp * G0)) * dt);
      dvSpent += (burn / m) * dt;
    }
    if (s.prop <= 0 && active === st.length - 1 && apo < targetR) {
      return { ok: false, reason: 'out of fuel', t, dvSpent, maxQ, apoAlt: apo - W.radius, alt };
    }
  }
  return { ok: false, reason: 'timeout', t, dvSpent, maxQ, alt: 0 };
}

function leftover(st: Stage[], active: number, payload: number): number {
  let carried = payload;
  let dv = 0;
  for (let i = st.length - 1; i >= active; i--) {
    const m1 = carried + st[i].dryMass;
    const m0 = m1 + st[i].prop;
    if (st[i].prop > 0) dv += st[i].ispVac * G0 * Math.log(m0 / m1);
    carried = m0;
  }
  return dv;
}

// Ideal budget the vehicle carries, for reference.
const fresh = stages();
const totalIdeal = leftover(fresh, 0, PAYLOAD);
const grossMass = PAYLOAD + fresh.reduce((s, x) => s + x.dryMass + x.prop, 0);
const twr = fresh[0].thrustSL / (grossMass * W.g);

console.log('\nDEMO PRESET ROCKET');
console.log(`  gross mass        ${grossMass.toLocaleString()} kg`);
console.log(`  liftoff push/weight ${twr.toFixed(2)}`);
console.log(`  speed budget      ${totalIdeal.toFixed(0)} m/s (vacuum, both stages)`);
console.log(`  orbit speed       ${Math.sqrt(MU / (W.radius + W.atmTop + 10_000)).toFixed(0)} m/s`);

console.log('\nTUNING THE STEERING GUIDE');
console.log('  pitch-over ends at'.padEnd(24) + 'exponent'.padStart(10) + 'orbit'.padStart(22) + 'spent'.padStart(10) + 'left'.padStart(9));
for (const [pe, ex] of [[60000,0.5],[50000,0.5],[45000,0.5],[40000,0.5],[35000,0.5],[45000,0.6],[45000,0.4],[40000,0.6]] as Array<[number,number]>) {
  const t = fly(false, pe, ex);
  const desc = t.ok
    ? `${(t.periAlt!/1000).toFixed(1)} x ${(t.apoAlt!/1000).toFixed(1)} km`
    : `FAILED (${t.reason})`;
  console.log(`  ${(pe/1000).toFixed(0)} km`.padEnd(24) + ex.toFixed(1).padStart(10) + desc.padStart(22)
    + (t.ok ? t.dvSpent.toFixed(0).padStart(10) + t.dvLeft!.toFixed(0).padStart(9) : ''));
}

console.log('\nAUTOPILOT FLIGHT (follows the on-screen guide)');
const r = fly(true, 45000, 0.5);
if (r.ok) {
  console.log(`  ORBIT at t=${r.t.toFixed(0)}s`);
  console.log(`  orbit             ${(r.periAlt! / 1000).toFixed(1)} km by ${(r.apoAlt! / 1000).toFixed(1)} km`);
  console.log(`  spent             ${r.dvSpent.toFixed(0)} m/s`);
  console.log(`  left over         ${r.dvLeft!.toFixed(0)} m/s`);
  console.log(`  worst air load    ${r.maxQ.toFixed(0)} Pa`);
  const margin = (r.dvLeft! / totalIdeal) * 100;
  console.log(`  margin remaining  ${margin.toFixed(0)}% of the vehicle's budget`);
} else {
  console.log(`  FAILED: ${r.reason} at t=${r.t.toFixed(0)}s`);
  console.log(`  spent ${r.dvSpent.toFixed(0)} m/s, high point ${((r.apoAlt ?? 0) / 1000).toFixed(1)} km`);
}
console.log('');
