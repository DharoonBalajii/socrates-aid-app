// Quick look at any moments, without a render.   PW=... node tools/look.mjs <outfile.jpg> <cols> <t> <t> ...
import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const L = path.resolve(fileURLToPath(import.meta.url), '../..'); const { chromium } = createRequire(path.join(process.env.PW, 'x.js'))('playwright-core');
const [out, cols, ...ts] = process.argv.slice(2); const b = await chromium.launch({ channel: 'chrome' });
const N = Math.min(4, ts.length), shots = [];
await Promise.all(Array.from({ length: N }, async (_, n) => {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => m.type() === 'warning' && console.log(m.text()));
  await p.goto('file://' + L + '/index.html'); await p.evaluate(() => document.fonts.ready);
  for (let i = n; i < ts.length; i += N) {
    await p.evaluate((t) => { __timelines.main.time(t); document.querySelectorAll('.clip').forEach((c) => { const s = +c.dataset.start; c.style.visibility = t >= s && t < s + +c.dataset.duration ? 'visible' : 'hidden'; }); }, +ts[i]);
    await p.waitForTimeout(60); shots[i] = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64');
  }
}));
if (ts.length === 1) (await import('node:fs')).writeFileSync(out, Buffer.from(shots[0], 'base64'));
else { const w = +cols >= 3 ? 640 : 960, p = await b.newPage({ viewport: { width: w * cols, height: 100 } });
  await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);background:#888;gap:0">${shots.map((s, i) => `<div style="position:relative;line-height:0"><img width="${w}" src="data:image/jpeg;base64,${s}"><b style="position:absolute;left:4px;top:4px;font:14px/1.3 monospace;background:#000;color:#fff;padding:0 4px">${ts[i]}</b></div>`).join('')}`); await p.waitForTimeout(200); await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 }); }
await b.close();
