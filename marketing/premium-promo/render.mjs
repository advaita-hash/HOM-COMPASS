// Render film.html to PNG frames with Playwright.
//   node render.mjs <out dir> frames      every frame, 30 fps, 10 s
//   node render.mjs <out dir> beats       one frame per beat (for the contact sheet)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('playwright');

const [out, mode = 'frames'] = process.argv.slice(2);
const FPS = 30, DURATION = 10, BEAT = 0.5;

// the app's own logo and the Lucide icons it uses (same package, same version)
function icon(name) {
  const src = fs.readFileSync(path.join(root, 'node_modules/lucide-react/dist/esm/icons', `${name}.js`), 'utf8');
  const nodes = Function(`return ${src.match(/createLucideIcon\("[^"]+", (\[[\s\S]*\])\);/)[1]}`)();
  const kids = nodes.map(([tag, attrs]) =>
    `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${kids}</svg>`;
}
let html = fs.readFileSync(path.join(here, 'film.html'), 'utf8')
  .replace('__LOGO__', fs.readFileSync(path.join(root, 'public/compass.svg'), 'utf8'));
for (const name of ['sparkles', 'calendar-check', 'list-tree', 'crown']) html = html.replace(`__ICON_${name}__`, icon(name));
fs.mkdirSync(out, { recursive: true });
const page_ = path.join(out, 'film.built.html');
fs.writeFileSync(page_, html);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto('file://' + page_);
await page.evaluate(() => document.fonts.ready);
const times = mode === 'beats'
  ? Array.from({ length: DURATION / BEAT + 1 }, (_, i) => Math.min(i * BEAT, DURATION - 1 / FPS))
  : Array.from({ length: FPS * DURATION }, (_, i) => i / FPS);
for (const [i, t] of times.entries()) {
  await page.evaluate((t) => window.seek(t), t);
  await page.screenshot({ path: path.join(out, `f${String(i).padStart(4, '0')}.png`) });
}
await browser.close();
console.log(`${times.length} frames → ${out}`);
