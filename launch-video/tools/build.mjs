// Puts the captured app screens, the film's styles and its timeline into index.html.   node tools/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const L = path.resolve(fileURLToPath(import.meta.url), '../..'), f = (n) => fs.readFileSync(`${L}/film/${n}`, 'utf8');
const katex = createRequire(path.resolve(L, '../package.json'))('katex');
const tex = (s, id = '', cls = '') => `<span${id && ` id="${id}"`}${cls && ` class="${cls}"`}>${katex.renderToString('\\displaystyle ' + s, { output: 'html' })}</span>`;
const screen = (n, id) => `<div class="screen font-sans text-foreground antialiased" id="${id}">${f(`screens/${n}.html`).replace(/<section aria-label="Notifications[^>]*><\/section>/, '')}</div>`;
const words = (s) => s.split(' ').map((w, i, a) => `<span class="w">${w}${i < a.length - 1 ? ' ' : ''}</span>`).join('');
const title = (id, s, cls = '') => `<h2 class="title ${cls}" id="${id}">${s.split('/').map(words).join('<br>')}</h2>`;
const think = f('screens/thinking.html').match(/<div class="flex\s+items-center gap-3\.5" role="status">.*?Thinking of a question<\/span><\/div>/s)[0].replace('<div', '<div id="think"').replace('animate-think', '');
const clip = (id, start, end, cls, body, z = 1) => `<div id="${id}" class="clip scene ${cls}" data-start="${start}" data-duration="${+(end - start).toFixed(3)}" data-track-index="${z}" style="z-index:${z}">${body}</div>`;
const SHEET = '<div id="sheet"><img src="assets/img/page.jpg" alt=""></div>';

const scenes = [
  clip('hook', 0, 4, 'board', title('t1', 'Anyone can copy the answer.', 'on-board') + title('t2', 'Then comes the next one.', 'on-board')
    + `<div class="eq" id="eq1">${tex('\\int x\\cos x\\,dx', 'q1')}<span class="gap"></span>${tex('= x\\sin x+\\cos x+C', 'a1')}</div>`
    + `<div class="eq" id="eq2">${tex('\\int x\\,e^{x}\\,dx')}<span class="gap"></span>${tex('=')}</div><div id="pen"></div>`),
  clip('app', 4, 30, 'paper', `<div class="cam" id="cam1">${screen('empty', 'sEmpty')}${screen('chat', 'sChat')}</div>` + title('lead', 'StemPal won’t tell you. It asks.')),
  clip('found', 30, 38, 'board', title('t3', 'You found it yourself.', 'on-board') + title('t4', 'So the next one is yours too.', 'on-board')
    + `<div class="eq" id="eq3">${tex('\\int x\\cos x\\,dx')}<span class="gap"></span>${tex('=', 'e0')}<span class="gap"></span>${tex('x\\sin x', 'e1')}<span class="gap"></span>${tex('+\\,\\cos x', 'e2')}<span class="gap"></span>${tex('+\\,C', 'e3')}</div>`
    + `<div class="eq" id="eq4">${tex('\\int x\\,e^{x}\\,dx')}<span class="gap"></span>${tex('=')}<span class="gap"></span>${tex('x\\,e^{x}', 'g1')}<span class="gap"></span>${tex('-\\,e^{x}', 'g2')}<span class="gap"></span>${tex('+\\,C', 'g3')}</div><div id="caret2"></div>`),
  clip('photo', 38, 42, 'paper', `<div class="cam" id="cam2">${screen('photo', 'sPhoto')}</div>${SHEET}` + title('stuck', 'Stuck on/paper?') + '<div id="zoomer"></div>'),
  clip('teacher', 45.5, 53.5, 'paper', `<div class="cam" id="cam3">${screen('teacher', 'sTeach')}${screen('integrals', 'sInt')}${screen('materials', 'sMat')}</div>`),
  clip('marks', 42, 46.5, '', `<div class="fill board" id="marksbg"></div>` + title('where', 'Your teacher sees/where the class is stuck.') + `<div id="pile">${'<div class="mark"><i></i><b>?</b></div>'.repeat(71)}</div>`, 2),
  clip('class', 53.5, 56, 'paper', `<div class="cam" id="cam4">${screen('class', 'sClass')}</div><div class="fill board" id="toGreen"></div>`),
  clip('end', 56, 66, 'board', `<svg id="endmark" viewBox="0 0 32 32"><circle id="dot" cx="16" cy="25.4" r="2.15" fill="#ffd83d"/><path id="hook1" d="M10.6 12.1a5.5 5.5 0 1 1 8.5 4.6c-2 1.3-3.1 2.2-3.1 4.1" fill="none" stroke="#fff" stroke-width="3.3" stroke-linecap="round" pathLength="100"/></svg>`
    + `<div id="wordbox"><p id="word">StemPal</p></div><h2 class="title" id="tag">${words('The tutor that answers with')} <mark><span class="w">a </span><span class="w">question.</span></mark></h2>`),
  clip('wipe', 3.4, 4.6, '', '<div id="stroke"></div>', 5),
  clip('pointer', 7.5, 56, '', '<svg id="cursor" viewBox="0 0 24 24"><path d="M2.2 1.4v18.2l4.7-4.5 3 7 3.3-1.4-3-6.9h6.6z" fill="#0f2319" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>', 6),
];
const audio = ['music', 'voice', 'effects'].filter((n) => fs.existsSync(`${L}/assets/audio/${n}.wav`)).map((n, i) => `<audio id="${n}" src="assets/audio/${n}.wav" data-start="0" data-duration="66" data-track-index="${20 + i}" data-volume="1"></audio>`);
const rects = fs.existsSync(`${L}/film/rects.json`) ? f('rects.json') : 'null';
fs.writeFileSync(`${L}/index.html`, `<!doctype html>
<!-- Built by tools/build.mjs from film/. Edit those files, not this one. -->
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1920, height=1080"><title>StemPal launch film</title>
<script src="assets/lib/gsap.min.js"></script>
<style>${f('app.css').replace(/font-family:[^;}]*mono[^;}]*/gi, 'font-family:monospace')}</style>
<style>${f('film.css')}</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="66" data-width="1920" data-height="1080" data-fps="60">
${scenes.join('\n').replace('<!--think-->', think)}
${audio.join('\n')}
</div>
<template id="thinkT">${think}</template>
<script>const R = ${rects}; const CUES = ${JSON.stringify(Object.fromEntries(JSON.parse(f('cues.json')).lines.map((l) => [l.id, { at: l.at, end: +(l.at + l.out - l.in).toFixed(3), w: l.words.map((w) => +(l.at + w - l.in).toFixed(3)) }])))};
${f('film.js')}</script></body></html>
`);
console.log('index.html', fs.statSync(`${L}/index.html`).size);
