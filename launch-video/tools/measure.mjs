// Saves where everything sits, so the camera and cursor hit real targets.   PW=... node tools/measure.mjs   (then build again)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const L = path.resolve(fileURLToPath(import.meta.url), '../..'); const { chromium } = createRequire(path.join(process.env.PW, 'x.js'))('playwright-core');
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.goto('file://' + L + '/index.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
const r = await p.evaluate(() => __measure()); fs.writeFileSync(L + '/film/rects.json', JSON.stringify(r)); await b.close(); console.log(JSON.stringify(r).slice(0, 2600));
