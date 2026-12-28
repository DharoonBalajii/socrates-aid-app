// Saves the real app's screens (its own DOM and CSS) for the film.
//   npm run demo && npm run build   in the app, then: PW=<folder with playwright-core> node tools/capture.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const L = path.resolve(fileURLToPath(import.meta.url), '../..'), app = path.resolve(L, '..');
const { chromium } = createRequire(path.join(process.env.PW, 'x.js'))('playwright-core');
const U = 'http://127.0.0.1:8080', out = L + '/film/screens'; fs.mkdirSync(out, { recursive: true });

const b = await chromium.launch({ channel: 'chrome' });
const open = async (email) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); p.setDefaultTimeout(9000);
  await p.goto(U + '/auth'); await p.fill('#email', email); await p.fill('#password', 'demo'); await p.click('button[type=submit]'); await p.waitForURL(/student|teacher/); await p.waitForTimeout(700); return p;
};
const save = async (p, name, sel = '#root') => {
  await p.mouse.move(1439, 809);
  const html = await p.evaluate((sel) => {
    const src = document.querySelector(sel), c = src.cloneNode(true);
    const a = src.querySelectorAll('textarea'), t = c.querySelectorAll('textarea');
    t.forEach((x, i) => { const d = document.createElement('div'); d.className = x.className; d.setAttribute('data-field', ''); d.style.cssText = x.style.cssText; const v = a[i].value; d.innerHTML = '<span data-typed></span><span data-placeholder class="text-muted-foreground"></span>'; d.children[0].textContent = v; d.children[1].textContent = v ? '' : a[i].placeholder; x.replaceWith(d); });
    c.querySelectorAll('script,input[type=file],[data-sonner-toaster],[role=region]').forEach((e) => e.remove());
    c.querySelectorAll('.animate-arrive').forEach((e) => e.classList.remove('animate-arrive'));
    c.querySelectorAll('[data-fresh]').forEach((e) => e.setAttribute('data-fresh', 'false'));
    c.querySelectorAll('*').forEach((e) => { for (const n of ['id', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'for', 'tabindex']) e.removeAttribute(n); });
    return c.innerHTML;
  }, sel).then((h) => h.replace(/src="data:image[^"]*"/g, 'src="assets/img/page.jpg"'));
  fs.writeFileSync(`${out}/${name}.html`, html);
  await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, html.length);
};

const s = await open('meera@stempal.test');
await s.getByRole('button', { name: 'New question', exact: true }).first().click(); await s.getByText('What are you stuck on').waitFor(); await s.waitForTimeout(300); await save(s, 'empty');
const send = async (t) => { await s.getByLabel('Message Socrates').fill(t); await s.keyboard.press('Enter'); };
await send('How do I integrate x cos x? My exam is tomorrow.'); await s.getByText('Thinking of a question').waitFor(); await s.waitForTimeout(200); await save(s, 'thinking');
await s.getByText('Which one gets simpler').waitFor(); await send('x, it just becomes 1'); await s.getByText('What do you get for').waitFor(); await send('du = dx and v = sin x'); await s.getByText('Which integral is left').waitFor();
await send('sin x, and that is −cos x'); await s.getByText('You found it yourself').waitFor(); await s.waitForTimeout(1200); await save(s, 'chat');
await s.getByRole('button', { name: 'New question', exact: true }).first().click(); await s.getByText('What are you stuck on').waitFor();
await s.locator('input[type=file]').setInputFiles(L + '/assets/img/page.jpg'); await s.getByAltText('Your photo').waitFor(); await s.getByLabel('Message Socrates').fill('It keeps getting worse. Why?'); await s.waitForTimeout(300); await save(s, 'photo');

const t = await open('anand@stempal.test'); await t.getByText('Latest questions').waitFor(); await save(t, 'teacher');
await t.getByRole('button', { name: /^Integrals/ }).click(); await t.getByText('Asked about Integrals').waitFor(); await t.waitForTimeout(300); await save(t, 'integrals');
await t.getByRole('tab', { name: 'Materials' }).click(); await t.waitForTimeout(400); await save(t, 'materials');
const m = await open('meera@stempal.test'); await m.getByRole('button', { name: 'Class materials' }).click(); await m.getByText('Integration by parts, worked slowly').waitFor(); await m.waitForTimeout(300); await save(m, 'class');
await b.close();

// The app's own stylesheet, with viewport heights tied to the 1440x810 screen instead of the film frame.
const A = app + '/dist/assets'; let css = fs.readFileSync(A + '/' + fs.readdirSync(A).find((f) => /^index-.*\.css$/.test(f)), 'utf8');
css = css.replace(/(\d*\.?\d+)(?:svh|dvh|lvh|vh)\b(?!\\)/g, (_, n) => `calc(var(--vh)*${n})`);
const used = new Set();
css = css.replace(/@font-face\{[^}]*\}/g, (f) => (f.includes('data:') ? f : f.replace(/src:[^;}]*/, (src) => { const m = src.match(/url\(([^)]*\.woff2)\)/)[1].split('/').pop(); used.add(m); return `src:url(assets/fonts/${m}) format("woff2")`; }).replace(/font-display:\w+/, 'font-display:block')));
for (const f of used) fs.copyFileSync(`${A}/${f}`, `${L}/assets/fonts/${f}`);
fs.writeFileSync(L + '/film/app.css', css); console.log('css', css.length, 'fonts', used.size);
