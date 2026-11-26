/**
 * The canvas sizing bug: one measurement at startup is not enough. An embedded
 * viewport can report zero, or lay out late, leaving the backing store small
 * while CSS stretches the element, so the drawing ends up crammed in a corner.
 * This fakes exactly that sequence and checks the renderer recovers.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const noop = () => {};

// The canvas starts out reporting nothing at all, as an un-laid-out one does.
const canvas = {
  clientWidth: 0, clientHeight: 0, width: 0, height: 0,
  getContext: () => ctxStub, style: {},
  addEventListener: noop, removeEventListener: noop, setPointerCapture: noop,
};
let transform = null;
const ctxStub = new Proxy({
  setTransform: (...a) => { transform = a; },
  createRadialGradient: () => ({ addColorStop: noop }),
  createLinearGradient: () => ({ addColorStop: noop }),
}, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });

const elementStub = () => ({
  textContent: '', innerHTML: '', style: {},
  classList: { add: noop, remove: noop, toggle: noop },
  addEventListener: noop, removeEventListener: noop, setPointerCapture: noop,
  getAttribute: () => null,
  querySelector: () => elementStub(),
});

const sandbox = {
  document: { getElementById: (id) => (id === 'c' ? canvas : elementStub()) },
  window: { devicePixelRatio: 2, innerWidth: 0, innerHeight: 0 },
  addEventListener: noop, requestAnimationFrame: noop,
  performance: { now: () => 0 }, console, Math,
  ResizeObserver: undefined,
};
sandbox.globalThis = sandbox;
const context = vm.createContext(sandbox);
new vm.Script(code, { filename: 'demo-inline.js' }).runInContext(context);

const check = (label, w, h, dpr) => {
  canvas.clientWidth = w; canvas.clientHeight = h;
  sandbox.window.devicePixelRatio = dpr;
  vm.runInContext('render()', context);
  const expectW = Math.round(Math.max(1, w || 960) * Math.min(2, dpr));
  const expectH = Math.round(Math.max(1, h || 600) * Math.min(2, dpr));
  const ok = canvas.width === expectW && canvas.height === expectH
    && transform && transform[0] === Math.min(2, dpr);
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(30)} measured ${w}x${h} @${dpr}x`
    + ` -> buffer ${canvas.width}x${canvas.height}`
    + (ok ? '' : ` (expected ${expectW}x${expectH})`));
  return ok;
};

console.log('\nCANVAS SIZING');
let all = true;
all &= check('zero at first paint', 0, 0, 2);
all &= check('lays out late', 1440, 900, 2);
all &= check('panel narrowed', 520, 780, 2);
all &= check('dragged wider', 1920, 1080, 1);
all &= check('moved to a retina screen', 1920, 1080, 3);
all &= check('tiny embed', 320, 240, 1);
console.log(all ? '\n  all sizes recovered correctly\n' : '\n  SIZING BROKEN\n');
process.exitCode = all ? 0 : 1;
