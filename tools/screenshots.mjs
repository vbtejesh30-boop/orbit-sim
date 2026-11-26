import { pathToFileURL } from 'node:url';
/**
 * Renders the real page in headless Chrome at a set of flight states and saves
 * screenshots, so visual bugs are checked by looking rather than by reasoning
 * about coordinates. Every visual bug so far (invisible planet, corner drawing,
 * mirrored ground, map wedge) passed a numeric check before someone saw it.
 *
 *   node tools/screenshots.mjs [page.html] [outdir]
 */
import { createRequire } from 'node:module';

// Playwright is not a project dependency, deliberately. This tool uses it when
// the machine has it installed somewhere require() can find, and says so
// plainly when it does not.
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.log('screenshots need Playwright: npm install -g playwright, then rerun');
  process.exit(0);
}
import path from 'node:path';
import fs from 'node:fs';

const page_ = path.resolve(process.argv[2] || 'docs/index.html');
const outDir = path.resolve(process.argv[3] || '/tmp/shots');
fs.mkdirSync(outDir, { recursive: true });

// Each state is evaluated inside the page. `place(altMetres, angleDeg, orbital)`
// positions the ship; the loop is frozen so the frame is deterministic.
const STATES = [
  ['01-pad',            `place(0, 0, false); ship.mapView = false;`],
  ['02-flight-5km',     `place(5000, 0, false); ship.mapView = false;`],
  ['03-flight-13km',    `place(13000, 0, false); ship.mapView = false;`],
  ['04-flight-40km',    `place(40000, 0, false); ship.mapView = false;`],
  ['05-flight-orbit',   `place(70000, 0, true); ship.mapView = false;`],
  ['06-flight-zoomout', `place(70000, 0, true); ship.mapView = false; ship.zoom = 0.05;`],
  ['07-map-z1',         `place(70000, 0, true); ship.mapView = true; ship.mapZoom = 1;`],
  ['08-map-z20',        `place(70000, 0, true); ship.mapView = true; ship.mapZoom = 20;`],
  ['09-map-z80',        `place(70000, 0, true); ship.mapView = true; ship.mapZoom = 80;`],
  ['10-map-z80-90deg',  `place(70000, 90, true); ship.mapView = true; ship.mapZoom = 80;`],
  ['11-map-z80-200deg', `place(70000, 200, true); ship.mapView = true; ship.mapZoom = 80;`],
  ['12-map-pad-z40',    `place(0, 0, false); ship.mapView = true; ship.mapZoom = 40;`],
  ['13-map-z2',         `place(70000, 0, true); ship.mapView = true; ship.mapZoom = 2;`],
  ['14-map-z4',         `place(70000, 30, true); ship.mapView = true; ship.mapZoom = 4;`],
  ['15-flight-steered', `place(20000, 0, false); ship.mapView = false; ship.heading = 0.7;`],
  ['16-map-lost-arrow', `place(70000, 30, true); ship.mapView = true; ship.mapZoom = 6; ship.pan = { x: -900, y: 500 };`],
];

const chrome = ['/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  .find((p) => fs.existsSync(p));
const browser = await chromium.launch({
  ...(chrome ? { executablePath: chrome } : {}),
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(page_).href);
await page.waitForTimeout(300);

// Freeze the simulation so each screenshot shows exactly the state we set.
await page.evaluate(() => {
  advance = () => {};
  readInput = () => {};
  window.place = (alt, deg, orbital) => {
    reset();
    const a = (deg * Math.PI) / 180;
    const r = WORLD.radius + alt;
    ship.pos = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    if (orbital) {
      const v = Math.sqrt(WORLD.mu / r);
      const dr = downrange(norm(ship.pos));
      ship.vel = { x: dr.x * v, y: dr.y * v };
      ship.status = 'flying';
    } else {
      ship.vel = { x: 0, y: 0 };
    }
    showBanner('', '');
  };
});

for (const [name, setup] of STATES) {
  await page.evaluate(setup);
  await page.waitForTimeout(120);       // let a couple of real frames render
  await page.screenshot({ path: path.join(outDir, name + '.png') });
}
await browser.close();
console.log(`saved ${STATES.length} screenshots to ${outDir}`);
if (errors.length) console.log('PAGE ERRORS:\n  ' + errors.join('\n  '));
