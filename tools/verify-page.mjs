/**
 * Runs the demo page's own script headlessly and flies it with an autopilot,
 * so the shipped code is verified rather than a separate port of it.
 */

import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

const noop = () => {};
const elementStub = () => ({
  textContent: '', innerHTML: '', style: {},
  classList: { add: noop, remove: noop, toggle: noop },
  addEventListener: noop, removeEventListener: noop, setPointerCapture: noop,
  getAttribute: () => null,
  querySelector: () => elementStub(),
  clientWidth: 1200, clientHeight: 800,
  getContext: () => ctxStub,
  width: 0, height: 0,
});
const ctxStub = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    setTransform: noop, canvas: { width: 0, height: 0 },
  },
  { get: (t, k) => (k in t ? t[k] : noop) },
);

const sandbox = {
  document: { getElementById: () => elementStub(), querySelector: () => elementStub() },
  window: { devicePixelRatio: 1 },
  addEventListener: noop,
  requestAnimationFrame: noop,
  performance: { now: () => 0 },
  console,
  Math,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);

new vm.Script(code, { filename: 'demo-inline.js' }).runInContext(context);

// Drive the page's own physics with an autopilot following its own guide.
const result = vm.runInContext(
  `
(() => {
  reset();
  const dt = 0.02;
  let staged = null, orbitAt = null;
  for (let step = 0; step < 60000; step++) {
    const alt = altitudeOf(ship.pos);
    if (alt < -50) return { ok: false, reason: 'crashed', t: ship.time };

    // Steer onto the guide heading, then hold full throttle.
    ship.heading = guideHeading();
    ship.engineOn = true;

    const st = activeStage();
    if (st && st.prop <= 0 && ship.active < ship.stages.length - 1) {
      dropStage();
      if (staged === null) staged = { t: ship.time, alt };
    }

    const o = elementsFromState(ship.pos, ship.vel, WORLD.mu);
    const orbital = o.e < 1 && o.a > 0;
    if (orbital && apoapsis(o) >= WORLD.radius + WORLD.parkingAltitude) {
      // High point is set. Coast out of the air, then finish the job.
      if (alt < WORLD.atmosphereTop) ship.throttle = 0;
    }
    if (orbital && periapsis(o) - WORLD.radius > WORLD.atmosphereTop) {
      orbitAt = ship.time;
      return {
        ok: true, t: orbitAt, staged,
        peri: periapsis(o) - WORLD.radius,
        apo: apoapsis(o) - WORLD.radius,
        spent: ship.dvSpent,
        left: remainingDeltaV(),
        maxQ: ship.maxQ,
        dead: deadMassCarried(),
        mass: totalMass(),
      };
    }

    readInput(dt);   // derives throttle from the engine latch
    physicsStep(dt);
    if (ship.status === 'prelaunch' && ship.time > 30) {
      return { ok: false, reason: 'never left the pad', t: ship.time };
    }
    const last = ship.stages[ship.stages.length - 1];
    if (last.prop <= 0 && ship.active === ship.stages.length - 1 && !orbitAt) {
      const o2 = elementsFromState(ship.pos, ship.vel, WORLD.mu);
      if (!(o2.e < 1 && o2.a > 0 && periapsis(o2) - WORLD.radius > WORLD.atmosphereTop)) {
        return {
          ok: false, reason: 'out of propellant', t: ship.time,
          spent: ship.dvSpent,
          apo: o2.e < 1 && o2.a > 0 ? apoapsis(o2) - WORLD.radius : null,
        };
      }
    }
  }
  return { ok: false, reason: 'timeout' };
})()
  `,
  context,
);

// Also confirm the on-rails propagation inside the page is drift-free.
const railCheck = vm.runInContext(
  `
(() => {
  const r = WORLD.radius + WORLD.parkingAltitude;
  const v = Math.sqrt(WORLD.mu / r);
  const el = elementsFromState({x: r, y: 0}, {x: 0, y: v * 1.2}, WORLD.mu);
  const T = periodOf(el);
  const after = stateFromElements(propagate(el, T * 2000));
  const drift = Math.hypot(after.pos.x - stateFromElements(el).pos.x,
                           after.pos.y - stateFromElements(el).pos.y);
  return { periodMinutes: T / 60, driftMm: drift * 1000 };
})()
  `,
  context,
);

console.log('\nPAGE SCRIPT, FLOWN HEADLESS');
if (result.ok) {
  console.log(`  ORBIT reached at ${Math.round(result.t)} s`);
  console.log(`  orbit            ${(result.peri / 1000).toFixed(1)} km by ${(result.apo / 1000).toFixed(1)} km`);
  console.log(`  staging          ${result.staged ? `${Math.round(result.staged.t)} s at ${(result.staged.alt / 1000).toFixed(1)} km` : 'none'}`);
  console.log(`  budget spent     ${Math.round(result.spent)} m/s`);
  console.log(`  budget left      ${Math.round(result.left)} m/s`);
  console.log(`  worst air load   ${Math.round(result.maxQ)} Pa`);
  console.log(`  mass in orbit    ${Math.round(result.mass)} kg, of which ${Math.round(result.dead)} kg is empty hardware`);
} else {
  console.log(`  FAILED: ${result.reason} at ${Math.round(result.t ?? 0)} s`);
  if (result.spent) console.log(`  spent ${Math.round(result.spent)} m/s, high point ${result.apo ? (result.apo / 1000).toFixed(1) + ' km' : 'n/a'}`);
}
console.log('\nON-RAILS COASTING INSIDE THE PAGE');
console.log(`  lap time         ${railCheck.periodMinutes.toFixed(1)} min`);
console.log(`  drift after 2000 laps  ${railCheck.driftMm.toFixed(3)} mm`);
console.log('');
