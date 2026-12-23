// films.mjs : takes the two films back out of the built launch page, as wide.mp4 and near.mp4.
// They are kept only inside the page, so this repository does not hold them twice.
import { readFileSync, writeFileSync } from 'node:fs';

const page = readFileSync(new URL('../effects-launch.html', import.meta.url), 'latin1');
for (const name of ['wide', 'near']) {
  const start = page.indexOf('"data":"', page.indexOf(`${name}: { x:`)) + 8;
  const bytes = Buffer.from(page.slice(start, page.indexOf('"', start)), 'base64');
  writeFileSync(`${name}.mp4`, bytes);
  console.log(`${name}.mp4`, bytes.length, 'bytes');
}
