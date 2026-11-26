/**
 * Steering must agree with the drawing. The flight camera rotates the world, so
 * it is easy for the thrust vector and the rendered rocket to disagree about
 * which way is right, which is exactly what inverted the controls.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const noop = () => {};
const ctxStub = new Proxy({
  createRadialGradient: () => ({ addColorStop: noop }),
  createLinearGradient: () => ({ addColorStop: noop }),
}, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
const elementStub = () => ({
  textContent: '', innerHTML: '', style: {},
  classList: { add: noop, remove: noop, toggle: noop },
  querySelector: () => elementStub(), addEventListener: noop,
  setPointerCapture: noop, getAttribute: () => null,
  clientWidth: 1200, clientHeight: 800, getContext: () => ctxStub,
  width: 0, height: 0,
});
const sandbox = {
  document: { getElementById: () => elementStub() },
  window: { devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800 },
  addEventListener: noop, requestAnimationFrame: noop,
  performance: { now: () => 0 }, console, Math,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
new vm.Script(code, { filename: 'demo-inline.js' }).runInContext(context);

const result = vm.runInContext(`
(() => {
  const out = [];
  // Test from several points around the planet: the camera rotation differs at
  // each, so a sign error shows up at some angles and not others.
  for (const deg of [0, 45, 90, 180, 270, 315]) {
    const a = deg * Math.PI / 180;
    reset();
    ship.pos = { x: Math.cos(a) * (WORLD.radius + 20000), y: Math.sin(a) * (WORLD.radius + 20000) };
    ship.vel = { x: 0, y: 0 };

    const probe = (heading) => {
      ship.heading = heading;
      const cam = camera();
      const pr = makeProjector(cam);
      const t = pr.dir(thrustDirection());
      return { screenX: t.x, screenY: t.y };
    };

    const up = probe(0);
    const right = probe(0.6);     // tipped the way D tips it
    const left = probe(-0.6);     // tipped the way A tips it
    out.push({
      deg,
      upPointsUp: up.screenY < -0.95,
      rightGoesRight: right.screenX > 0.3,
      leftGoesLeft: left.screenX < -0.3,
    });
  }

  // And confirm the keys move heading in the directions those probes assume.
  reset();
  const h0 = ship.heading;
  keys.add('d'); readInput(0.1); keys.delete('d');
  const afterD = ship.heading;
  keys.add('a'); readInput(0.2); keys.delete('a');
  const afterA = ship.heading;
  return { out, dIncreases: afterD > h0, aDecreases: afterA < afterD };
})()
`, context);

console.log('\nSTEERING AGREEMENT');
console.log('  position   up is up   D tips right   A tips left');
console.log('  ' + '-'.repeat(52));
let ok = true;
for (const r of result.out) {
  const pass = r.upPointsUp && r.rightGoesRight && r.leftGoesLeft;
  ok = ok && pass;
  console.log(
    `  ${String(r.deg).padStart(3)}deg` +
    `${(r.upPointsUp ? 'yes' : 'NO').padStart(11)}` +
    `${(r.rightGoesRight ? 'yes' : 'NO').padStart(15)}` +
    `${(r.leftGoesLeft ? 'yes' : 'NO').padStart(14)}`,
  );
}
console.log(`\n  D increases heading: ${result.dIncreases ? 'yes' : 'NO'}`);
console.log(`  A decreases heading: ${result.aDecreases ? 'yes' : 'NO'}`);
ok = ok && result.dIncreases && result.aDecreases;

// --- Does the world move the right way? -----------------------------------
// The ship sits at screen centre, so the ground is the player's only cue that
// they are moving. A mirrored ground projection once made flying right look
// like flying left, which no thrust-direction check could catch.
const motion = vm.runInContext(
  fs.readFileSync(new URL('./verify-ground-probe.js', import.meta.url), 'utf8'),
  context,
);

console.log('\nWORLD MOTION');
console.log('  one identified ground point, followed across two frames');
console.log('  position   flying downrange      flying backwards');
console.log('  ' + '-'.repeat(52));
const byDeg = new Map();
for (const m of motion) {
  if (!byDeg.has(m.deg)) byDeg.set(m.deg, {});
  byDeg.get(m.deg)[m.sign > 0 ? 'fwd' : 'back'] = m;
}
let motionOk = true;
for (const [deg, pair] of byDeg) {
  motionOk = motionOk && pair.fwd.ok && pair.back.ok;
  const fmt = (m) => `${m.moved > 0 ? '+' : ''}${m.moved} px ${m.ok ? 'ok' : 'WRONG'}`;
  console.log(`  ${String(deg).padStart(3)}deg${fmt(pair.fwd).padStart(20)}${fmt(pair.back).padStart(22)}`);
}
console.log(motionOk
  ? '\n  the ground moves the correct way at every position\n'
  : '\n  GROUND MOVES THE WRONG WAY: the world is drawn mirrored\n');

// --- Does the drawn ground cover exactly the planet, in every view? --------
const views = vm.runInContext(
  fs.readFileSync(new URL('./verify-view-probe.js', import.meta.url), 'utf8'),
  context,
);
let viewOk = true, checkedTotal = 0, wrongTotal = 0, farthestAll = 0;
const failures = [];
for (const v of views) {
  checkedTotal += v.checked;
  wrongTotal += v.wrong;
  farthestAll = Math.max(farthestAll, v.farthest);
  if (v.wrong > 0 || v.farthest > 2000) {
    viewOk = false;
    failures.push(v);
  }
}
const kinds = {};
for (const v of views) kinds[v.kind] = (kinds[v.kind] || 0) + 1;
console.log('\nGROUND COVERAGE BY VIEW');
console.log(`  ${views.length / 2} views, planet and an air layer in each`);
console.log(`  section kinds seen: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`  ${checkedTotal} screen points checked against true geometry, ${wrongTotal} wrong`);
console.log(`  farthest polygon point from screen centre: ${farthestAll} px`);
for (const f of failures.slice(0, 8)) {
  console.log(`    FAIL ${f.label} [${f.name}, ${f.kind}]: ${f.wrong}/${f.checked} wrong, farthest ${f.farthest} px`);
}
console.log(viewOk
  ? '\n  the drawn ground matches the planet in every view\n'
  : '\n  DRAWN GROUND DOES NOT MATCH THE PLANET\n');

ok = ok && motionOk && viewOk;
console.log(ok ? '  steering, world motion and ground paths all correct\n' : '  FAILED\n');
process.exitCode = ok ? 0 : 1;
