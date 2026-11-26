import { fileURLToPath } from 'node:url';
/**
 * The rocket must always be findable.
 *
 * A player once lost the rocket for good: dragging the map shifted the view by
 * a fixed number of pixels that nothing ever undid, so it stayed off screen at
 * every zoom. This flies a climb while throwing random zooms, map toggles and
 * drags at the page, sent through its real keyboard and pointer handlers, and
 * every time the rocket leaves the screen it checks, from that exact state:
 *
 *   - the edge arrow pointing to it is drawn,
 *   - zooming in all the way brings it back,
 *   - pressing F brings it back,
 *   - leaving and re-entering the map brings it back.
 *
 * It also asserts the rocket is always on screen in the flight view, and on the
 * map whenever there is no pan, at every zoom, through the whole climb.
 *
 *   node tools/verify-findable.mjs [page.html]
 */
import fs from 'node:fs';
import vm from 'node:vm';

const file = process.argv[2] || fileURLToPath(new URL('../docs/index.html', import.meta.url));
const code = fs.readFileSync(file, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

const noop = () => {};
const ctxStub = new Proxy({
  createRadialGradient: () => ({ addColorStop: noop }),
  createLinearGradient: () => ({ addColorStop: noop }),
  measureText: () => ({ width: 100 }),
}, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });

// Keep the page's real event handlers so the test presses the actual controls.
const windowHandlers = {};
const canvasHandlers = {};
const on = (bag) => (type, fn) => { (bag[type] ||= []).push(fn); };
const canvas = {
  clientWidth: 1280, clientHeight: 800, width: 0, height: 0, style: {},
  getContext: () => ctxStub,
  addEventListener: on(canvasHandlers), setPointerCapture: noop,
};
const elementStub = () => ({
  textContent: '', innerHTML: '', style: {},
  classList: { add: noop, remove: noop, toggle: noop },
  querySelector: () => elementStub(), addEventListener: noop, getAttribute: () => null,
});
const sandbox = {
  document: { getElementById: (id) => (id === 'c' ? canvas : elementStub()) },
  window: { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800 },
  addEventListener: on(windowHandlers),
  requestAnimationFrame: noop, performance: { now: () => 0 }, console, Math,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
new vm.Script(code, { filename: 'page.js' }).runInContext(context);
vm.runInContext('syncSize()', context);

const fire = (bag, type, ev) => (bag[type] || []).forEach((h) => h(ev));
const press = (key) => {
  fire(windowHandlers, 'keydown', { key, preventDefault: noop });
  fire(windowHandlers, 'keyup', { key });
};
const drag = (dx, dy) => {
  fire(canvasHandlers, 'pointerdown', { pointerId: 7, clientX: 600, clientY: 400 });
  fire(canvasHandlers, 'pointermove', { pointerId: 7, clientX: 600 + dx, clientY: 400 + dy });
  fire(canvasHandlers, 'pointerup', { pointerId: 7 });
};
const js = (src) => vm.runInContext(src, context);

const visible = () => js(`(() => {
  const p = makeProjector(camera()).point(ship.pos);
  return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
})()`);
const indicatorDraws = () => js(`typeof drawOffscreenIndicator === 'function'
  ? drawOffscreenIndicator(camera(), makeProjector(camera())) : false`);
const snapshot = () => js(`({ pan: { ...ship.pan }, mapZoom: ship.mapZoom, zoom: ship.zoom, mapView: ship.mapView })`);
const restore = (s) => js(`ship.pan = ${JSON.stringify(s.pan)}; ship.mapZoom = ${s.mapZoom};
  ship.zoom = ${s.zoom}; ship.mapView = ${s.mapView};`);

let seed = 2468;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const tally = { runs: 0, lost: 0, arrow: 0, zoomIn: 0, findKey: 0, reenter: 0, flightLost: 0 };
for (let run = 0; run < 120; run++) {
  js('reset(); ship.engineOn = true;');
  for (let step = 0; step < 900; step++) {
    js(`ship.heading = guideHeading();
        { const st = activeStage(); if (st && st.prop <= 0 && ship.active < ship.stages.length - 1) dropStage(); }
        readInput(1 / 30); advance(1 / 30);`);

    if (rand() < 0.12) {
      const r = rand();
      if (r < 0.3) press('=');
      else if (r < 0.6) press('-');
      else if (r < 0.75) press('m');
      else drag((rand() - 0.5) * 500, (rand() - 0.5) * 500);
    }

    const mapView = js('ship.mapView');
    if (!visible()) {
      if (!mapView) { tally.flightLost++; continue; }
      tally.lost++;
      const s = snapshot();
      if (indicatorDraws()) tally.arrow++;
      for (let i = 0; i < 40; i++) press('=');
      if (visible()) tally.zoomIn++;
      restore(s); press('f');
      if (visible()) tally.findKey++;
      restore(s); press('m'); press('m');
      if (visible()) tally.reenter++;
      restore(s);
    }
    if (js(`ship.status === 'crashed' || ship.status === 'landed'`)) break;
  }
  tally.runs++;
}

// With no pan, the rocket is on the map at every zoom, all the way up.
let sweepChecks = 0, sweepMisses = 0;
js('reset(); ship.engineOn = true;');
for (let step = 0; step < 9000; step++) {
  js(`ship.heading = guideHeading();
      { const st = activeStage(); if (st && st.prop <= 0 && ship.active < ship.stages.length - 1) dropStage(); }
      readInput(1 / 30); advance(1 / 30);`);
  if (step % 150 === 0) {
    for (let z = 0.12; z <= 80; z *= 1.6) {
      js(`ship.mapView = true; ship.pan = { x: 0, y: 0 }; ship.mapZoom = ${z};`);
      sweepChecks++;
      if (!visible()) sweepMisses++;
    }
    js('ship.mapView = false;');
  }
  if (js(`ship.status === 'crashed' || ship.status === 'landed'`)) break;
}

const pct = (n) => (tally.lost ? `${n}/${tally.lost}` : 'n/a');
console.log('\nFINDING THE ROCKET');
console.log(`  ${tally.runs} simulated sessions of climbing while zooming, toggling and dragging`);
console.log(`  times the rocket left the screen on the map: ${tally.lost}`);
console.log(`    edge arrow pointed to it      ${pct(tally.arrow)}`);
console.log(`    zooming in found it           ${pct(tally.zoomIn)}`);
console.log(`    pressing F found it           ${pct(tally.findKey)}`);
console.log(`    leaving and re-entering map   ${pct(tally.reenter)}`);
console.log(`  times it left the screen in the flight view: ${tally.flightLost}`);
console.log(`  map with no pan, every zoom, through the climb: ${sweepChecks - sweepMisses}/${sweepChecks} on screen`);

const ok = tally.flightLost === 0 && sweepMisses === 0 &&
  tally.arrow === tally.lost && tally.zoomIn === tally.lost &&
  tally.findKey === tally.lost && tally.reenter === tally.lost;
console.log(ok ? '\n  the rocket can always be found\n' : '\n  THE ROCKET CAN BE LOST\n');
process.exitCode = ok ? 0 : 1;
