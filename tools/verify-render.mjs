/**
 * Flies the demo and watches every coordinate the renderer sends to the canvas.
 *
 * The bug this exists to catch: a planet radius of 1.5 million pixels. Browsers
 * silently draw nothing for paths that large and raise no error, so the only way
 * to notice is to measure what is being asked for.
 */

import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Anything past this is beyond what canvas implementations reliably rasterise.
const LIMIT = 100_000;

let worst = { value: 0, op: '', alt: 0, view: '' };
let drawCalls = 0;
const probe = { alt: 0, view: 'flight' };

const noop = () => {};
const track = (op, nums) => {
  drawCalls++;
  for (const n of nums) {
    if (typeof n !== 'number') continue;
    if (!Number.isFinite(n)) {
      worst = { value: Infinity, op, alt: probe.alt, view: probe.view };
      return;
    }
    if (Math.abs(n) > Math.abs(worst.value)) {
      worst = { value: n, op, alt: probe.alt, view: probe.view };
    }
  }
};

const geometryOps = new Set([
  'arc', 'moveTo', 'lineTo', 'rect', 'fillRect', 'strokeRect',
  'createRadialGradient', 'createLinearGradient', 'translate',
]);

const ctxStub = new Proxy({}, {
  get: (_t, k) => {
    if (k === 'canvas') return { width: 1200, height: 800 };
    if (k === 'createRadialGradient' || k === 'createLinearGradient') {
      return (...a) => { track(k, a); return { addColorStop: noop }; };
    }
    if (k === 'setLineDash') return noop;
    if (geometryOps.has(k)) return (...a) => track(k, a);
    if (typeof k === 'string' && /^(fill|stroke|line|font|global|save|restore|begin|close|clear|rotate|scale|setTransform|measure|text)/.test(k)) {
      return noop;
    }
    return noop;
  },
  set: () => true,
});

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

const sandbox = {
  document: { getElementById: () => elementStub() },
  window: { devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800 },
  addEventListener: noop,
  requestAnimationFrame: noop,
  performance: { now: () => 0 },
  console, Math,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
new vm.Script(code, { filename: 'demo-inline.js' }).runInContext(context);
context.__probe = probe;

const result = vm.runInContext(`
(() => {
  reset();
  const samples = [];
  const dt = 1 / 60;
  let orbitAt = null;

  for (let step = 0; step < 40000; step++) {
    const alt = altitudeOf(ship.pos);
    __probe.alt = alt;

    ship.heading = guideHeading();
    ship.engineOn = true;

    const st = activeStage();
    if (st && st.prop <= 0 && ship.active < ship.stages.length - 1) dropStage();

    const o = elementsFromState(ship.pos, ship.vel, WORLD.mu);
    const orbital = o.e < 1 && o.a > 0;
    if (orbital && apoapsis(o) >= WORLD.radius + WORLD.parkingAltitude && alt < WORLD.atmosphereTop) {
      ship.engineOn = false;
    }
    if (orbital && periapsis(o) - WORLD.radius > WORLD.atmosphereTop) { orbitAt = ship.time; break; }

    readInput(dt);
    advance(dt);

    // Render both views at every sampled altitude, across the zoom range. Zooming
    // in reduces metres-per-pixel, which is exactly what inflates coordinates.
    if (step % 45 === 0) {
      for (const z of [0.05, 0.5, 1, 8, 60]) {
        ship.zoom = z; ship.mapZoom = z;
        __probe.view = 'flight z=' + z; ship.mapView = false; render();
        __probe.view = 'map z=' + z;    ship.mapView = true;  render();
      }
      ship.zoom = 1; ship.mapZoom = 1; ship.mapView = false;
      samples.push(Math.round(alt));
    }
    if (ship.status === 'crashed' || ship.status === 'landed') break;
  }
  return { orbitAt, status: ship.status, samples: samples.length,
           maxAlt: Math.round(Math.max(...samples)) };
})()
`, context);

console.log('\nRENDER COORDINATE AUDIT');
console.log(`  flew to ${result.orbitAt ? 'orbit at ' + Math.round(result.orbitAt) + ' s' : result.status}`);
console.log(`  altitudes sampled   ${result.samples} (up to ${(result.maxAlt / 1000).toFixed(1)} km), both views each`);
console.log(`  draw calls audited  ${drawCalls.toLocaleString()}`);
console.log(`  largest coordinate  ${Math.round(worst.value).toLocaleString()} px`);
console.log(`     from ${worst.op}() at ${(worst.alt / 1000).toFixed(1)} km in ${worst.view} view`);
console.log(
  Math.abs(worst.value) > LIMIT
    ? `  FAIL: exceeds the ${LIMIT.toLocaleString()} px rasterisation limit`
    : `  PASS: within the ${LIMIT.toLocaleString()} px rasterisation limit`,
);
console.log('');
process.exitCode = Math.abs(worst.value) > LIMIT ? 1 : 0;
