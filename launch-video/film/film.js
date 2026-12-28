// StemPal launch film: 66 s, 1080p60, 120 BPM, so a beat is 0.5 s and a bar is 2 s. All times are film seconds.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const chat = $('#sChat'), empty = $('#sEmpty'), photo = $('#sPhoto');
const msgs = $$('[data-message]', chat), list = msgs[0].parentElement;
const [u1, r1, u2, r2, u3, r3, u4, r4] = msgs;
const bubble = (m) => m.firstElementChild;

// The app's own "Thinking of a question" row, on the line where the first reply will be.
const think = $('#thinkT').content.firstElementChild.cloneNode(true);
list.style.position = 'relative'; Object.assign(think.style, { position: 'absolute', left: 0 }); list.append(think);

// Typing: every character is laid out from the start, so nothing shifts as it appears.
const typed = (screen, text) => {
  const field = $('[data-field]', screen); let box = $('[data-typed]', field);
  Object.assign($('[data-placeholder]', field).style, { position: 'absolute', left: 0 });
  box.innerHTML = [...text].map((c) => `<span class="ch">${c}</span>`).join('');
  const caret = document.createElement('div'); caret.className = 'caret'; field.append(caret);
  return { field, chars: $$('.ch', box), hint: $('[data-placeholder]', field), caret, send: $('[aria-label=Send]', screen) };
};
const T1 = typed(empty, 'How do I integrate x cos x? My exam is tomorrow.');
const T4 = typed(chat, 'sin x, and that is −cos x');
const T5 = typed(photo, 'It keeps getting worse. Why?');

// Where things are, in the app's 1440x810 screen and in the film frame (saved by tools/measure.mjs).
window.__measure = () => {
  const inScreen = (el, scr) => { const s = scr.getBoundingClientRect(), k = s.width / 1440, r = el.getBoundingClientRect(); return [(r.x - s.x) / k, (r.y - s.y) / k, r.width / k, r.height / k].map((v) => +v.toFixed(2)); };
  const inFrame = (el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => +v.toFixed(2)); };
  const ends = (t) => t.chars.map((c) => +(c.offsetLeft + c.offsetWidth).toFixed(2));
  const tabs = $$('#sTeach [role=tab]');
  return {
    t1: ends(T1), t4: ends(T4), t5: ends(T5), field1: inScreen(T1.field, empty), send1: inScreen(T1.send, empty), comp1: inScreen($('[data-composer]', empty), empty),
    field4: inScreen(T4.field, chat), send4: inScreen(T4.send, chat), comp4: inScreen($('[data-composer]', chat), chat),
    m: msgs.map((m) => inScreen(m, chat)), b: [u1, u2, u3, u4].map((m) => inScreen(bubble(m), chat)), q: msgs.map((m) => { const q = $('mark', m); return q && inScreen(q, chat); }),
    list: inScreen(list, chat), img: inScreen($('img', photo), photo), sendP: inScreen(T5.send, photo), compP: inScreen($('[data-composer]', photo), photo),
    bars: $$('#sTeach [data-bar]').map((b) => inScreen(b, $('#sTeach'))), tabMat: inScreen(tabs[1], $('#sTeach')), rows: $$('#sInt section li').map((r) => inScreen(r, $('#sInt'))),
    matRow: inScreen($$('#sMat main li, #sMat tbody tr')[0] ?? $('#sMat main h3'), $('#sMat')), clsRow: inScreen($$('#sClass main li')[0], $('#sClass')), dl: inScreen($$('#sClass main li a')[0], $('#sClass')),
    logo: inScreen($('svg', $('#sClass')), $('#sClass')),
    eq1: inFrame($('#eq1')), q1: inFrame($('#q1')), eq2: inFrame($('#eq2').lastElementChild), eq3: inFrame($('#eq3')), g: ['g1', 'g2', 'g3'].map((i) => inFrame($('#' + i))), eq4b: inFrame($('#eq4').children[2]), word: inFrame($('#word')), tag: inFrame($('#tag')),
  };
};

if (R) {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  const set = (t, el, v) => tl.set(el, v, t);
  const go = (t, el, from, to, d, ease = 'power3.out', extra = {}) => tl.fromTo(el, from, { ...to, duration: d, ease, immediateRender: false, ...extra }, t);
  const start = (el, v) => gsap.set(el, v);

  // --- helpers ---
  const at = {}; // the camera's last position per scene
  const place = ({ x, y, s }) => ({ x: 960 - x * s, y: 540 - y * s, scale: s });
  const cam = (t, id, to, d = 0, ease = 'power3.inOut') => { const p = place(to); if (!at[id]) start(id, p); if (d) go(t, id, at[id], p, d, ease); else if (at[id]) set(t, id, p); at[id] = p; };
  const frame = (id, x, y) => [at[id].x + x * at[id].scale, at[id].y + y * at[id].scale]; // app point -> film frame
  const words = (id, times, out) => { // each word lands as it is spoken, then holds still
    const w = $$(id + ' .w'); start(w, { opacity: 0, filter: 'blur(10px)' });
    w.forEach((el, i) => go(times[i] ?? times.at(-1) + (i - times.length + 1) * 0.09, el, { opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0px)' }, 0.2, 'power2.out'));
    if (out) go(out, id, { opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(8px)' }, 0.16, 'power2.in');
  };
  const type = (T, ends, times, from, till) => {
    start(T.chars, { opacity: 0 }); start(T.caret, { x: -1, opacity: 0 });
    set(from, T.caret, { opacity: 1 }); set(times[0], T.hint, { opacity: 0 });
    times.forEach((t, i) => { set(t, T.chars[i], { opacity: 1 }); go(t, T.caret, { x: i ? ends[i - 1] : -1 }, { x: ends[i] }, 0.05, 'power1.out'); });
    set(till, T.caret, { opacity: 0 });
  };
  const spread = (text, w, end) => { // character times that follow the spoken words
    const out = []; let k = 0; const parts = text.split(' ');
    parts.forEach((p, i) => { const a = w[i], b = Math.min(w[i + 1] ?? end, a + 0.42), n = p.length + (i < parts.length - 1 ? 1 : 0); for (let j = 0; j < n; j++) out[k++] = +(a + ((b - a) * 0.92 * j) / n).toFixed(3); });
    return out;
  };
  const press = (t, el) => { go(t - 0.07, el, { scale: 1 }, { scale: 0.88 }, 0.07, 'power2.in'); go(t, el, { scale: 0.88 }, { scale: 1 }, 0.3, 'back.out(2)'); };
  const mark = (t, q, d, ease = 'sine.inOut', h = 92) => go(t, q, { backgroundSize: `0% ${h}%` }, { backgroundSize: `100% ${h}%` }, d, ease);
  const arrive = (t, els, d = 0.32) => { start(els, { opacity: 0 }); $$els(els).forEach((el, i) => go(t + i * 0.12, el, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, d, 'expo.out')); };
  const $$els = (e) => (Array.isArray(e) ? e : [e]);
  const pop = (t, m) => { const b = bubble(m); start(b, { opacity: 0, transformOrigin: '100% 100%' }); go(t, b, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }, 0.38, 'back.out(1.35)'); };
  let hand = null; // cursor
  const cur = (t, x, y, d, ease = 'power3.inOut') => { const to = { x: x - 6, y: y - 4 }; if (hand) go(t, '#cursor', hand, to, d, ease); else start('#cursor', to); hand = to; };
  const jump = (t, x, y) => { hand = { x: x - 6, y: y - 4 }; set(t, '#cursor', hand); };
  const tap = (t) => { go(t - 0.08, '#cursor', { scale: 1 }, { scale: 0.84 }, 0.08, 'power2.in'); go(t, '#cursor', { scale: 0.84 }, { scale: 1 }, 0.28, 'power3.out'); };
  const show = (t, on) => set(t, '#cursor', { opacity: on ? 1 : 0 });

  // --- 0 to 4: the copied answer, then the next problem ---
  words('#t1', CUES.n1.w); words('#t2', CUES.n2.w);
  start('#t2', { opacity: 0 }); start('#eq2', { opacity: 0 });
  start('#a1', { opacity: 0 }); go(1.0, '#a1', { opacity: 0, scale: 1.16, filter: 'blur(8px)', transformOrigin: '0% 50%' }, { opacity: 1, scale: 1, filter: 'blur(0px)' }, 0.22, 'expo.out');
  set(2, ['#t1', '#eq1'], { opacity: 0 }); set(2, ['#t2', '#eq2'], { opacity: 1 });
  const penX = R.eq2[0] + R.eq2[2] + 34, penY = R.eq2[1] + R.eq2[3] / 2 - 75;
  start('#pen', { x: penX, y: penY, opacity: 0 }); [2, 3].forEach((t) => { set(t, '#pen', { opacity: 1 }); set(t + 0.5, '#pen', { opacity: 0 }); }); set(3.4, '#pen', { opacity: 0 });
  // The empty space after "=" becomes the highlighter, and the highlighter becomes the frame.
  const box = (x, y, w, h) => ({ x, y, scaleX: w / 1920, scaleY: h / 1080 });
  start('#stroke', box(penX, penY, 8, 150));
  go(3.4, '#stroke', box(penX, penY, 8, 150), box(penX, penY, 1920 - penX, 150), 0.3, 'power3.in');
  go(3.7, '#stroke', box(penX, penY, 1920 - penX, 150), box(0, 0, 1920, 1080), 0.3, 'power3.inOut');
  go(4.0, '#stroke', box(0, 0, 1920, 1080), box(1920, 0, 1920, 1080), 0.5, 'power3.inOut');

  // --- 4 to 9: she asks ---
  start(chat, { opacity: 0 });
  cam(0, '#cam1', { x: 720, y: 405, s: 1920 / 1440 });
  cam(4.45, '#cam1', { x: 848, y: 372, s: 2.12 }, 0.85);
  const m1 = 'How do I integrate x cos x? My exam is tomorrow.';
  type(T1, R.t1, spread(m1, [...CUES.m1a.w, ...CUES.m1b.w], CUES.m1b.end), 4.7, 9);
  const green = { backgroundColor: '#12402f', color: '#ffffff' }, grey = { backgroundColor: '#e8eeea', color: '#4f675d' };
  start([T1.send, T4.send], grey); go(CUES.m1a.w[0], T1.send, grey, green, 0.15);
  const [sx, sy] = frame('#cam1', R.send1[0] + 21, R.send1[1] + 22);
  jump(0, 1780, 1130); show(0, true); cur(8.1, sx, sy, 0.7, 'power2.inOut'); tap(9); press(9, T1.send);
  cur(9.12, 1990, 1000, 0.4, 'power2.in'); show(9.55, false);

  // --- 9 to 12: her words fly up and become the first message; Socrates thinks ---
  set(9, chat, { opacity: 1 }); start($$(':scope > *', chat), {});
  go(9.0, empty, { opacity: 1 }, { opacity: 0 }, 0.18, 'power1.out'); start(empty, { zIndex: 2, backgroundColor: 'transparent' });
  set(9, T1.field, { opacity: 0 });
  const b1 = bubble(u1), fx = R.field1[0] - (R.b[0][0] + 16), fy = R.field1[1] + 8 - (R.b[0][1] + 10);
  go(9.0, b1, { x: fx, y: fy, backgroundColor: 'rgba(224,233,228,0)' }, { x: 0, y: 0, backgroundColor: 'rgba(224,233,228,1)' }, 0.6, 'power3.inOut');
  cam(9.0, '#cam1', { x: 848, y: 300, s: 2.12 }, 0.65);
  start(think, { opacity: 0, top: R.m[1][1] - R.list[1] }); go(9.55, think, { opacity: 0, y: 10 }, { opacity: 1, y: 0 }, 0.35, 'expo.out');
  const pulse = $('.bg-highlight.h-3', think); start(pulse, { transformOrigin: '0 50%' });
  [9.6, 10.1, 10.6, 11.1].forEach((t) => { go(t, pulse, { scaleX: 0.25 }, { scaleX: 1 }, 0.25, 'sine.inOut'); go(t + 0.25, pulse, { scaleX: 1 }, { scaleX: 0.25 }, 0.25, 'sine.inOut'); });
  words('#lead', [...CUES.n3a.w, ...CUES.n3b.w], 11.86);

  // --- 12 to 29.6: one question at a time. The highlighter moves with the voice. ---
  const parts = (r) => [$('svg', r), ...$('.tutor-prose', r).children];
  [r1, r2, r3, r4].forEach((r) => start(parts(r), { opacity: 0 }));
  set(11.5, think, { opacity: 0 }); arrive(11.5, parts(r1));
  const mid = (q) => [q[0] + q[2] / 2, q[1] + q[3] / 2];
  const [q1x, q1y] = mid(R.q[1]); cam(11.6, '#cam1', { x: q1x, y: q1y - 8, s: 4.15 }, 0.6); mark(12.05, $('mark', r1), CUES.n4.end - 12.15);
  cam(14.72, '#cam1', { x: 868, y: R.b[1][1] + 26, s: 2.3 }, 0.55); pop(CUES.m2a.at, u2);
  arrive(16.75, parts(r2)); const [q2x, q2y] = mid(R.q[3]);
  cam(17, '#cam1', { x: q2x + 26, y: q2y - 22, s: 4.3 }); mark(17.12, $('mark', r2), 1.1);
  cam(19.6, '#cam1', { x: 868, y: R.b[2][1] - 40, s: 2.3 }, 0.5); pop(CUES.m3a.at, u3);
  arrive(23.0, parts(r3)); const [q3x, q3y] = mid(R.q[5]);
  cam(23, '#cam1', { x: q3x + 30, y: q3y - 46, s: 3.5 }); mark(24.1, $('mark', r3), 1.0);
  const f3 = parts(r3)[2]; go(23.1, f3, { clipPath: 'inset(-10% 100% -10% 0%)' }, { clipPath: 'inset(-10% 0% -10% 0%)' }, 0.7, 'power2.inOut');
  // She types the last step herself.
  const up = R.q[5][1] - 560; go(25.75, list, { y: 0 }, { y: -up }, 0.6, 'power3.inOut'); cam(25.75, '#cam1', { x: 848, y: 632, s: 2.3 }, 0.6);
  // the camera sees list content through the app's own scroll box, so it stays level with the question while both move
  const m4 = 'sin x, and that is −cos x', w4 = CUES.m4a.w, v4 = CUES.m4b.w;
  type(T4, R.t4, spread(m4, [w4[0], w4[1], v4[0], v4[1], v4[1] + 0.3, v4[2] + 0.1, v4[4]], CUES.m4b.end - 0.2), 25.9, 29.55);
  go(w4[0], T4.send, grey, green, 0.15); set(29.55, T4.chars, { opacity: 0 }); set(29.55, T4.hint, { opacity: 1 }); go(29.55, T4.send, green, grey, 0.12);
  start(bubble(u4), { opacity: 0, transformOrigin: '100% 100%' }); // it is sent as the film cuts to the board

  // --- 30 to 38: the strongest hit in the song. The same board as the opening, but now she has earned it. ---
  words('#t3', CUES.n7.w); words('#t4', CUES.n8.w); start(['#t4', '#eq4'], { opacity: 0 });
  const stamp = (t, el) => { start(el, { opacity: 0 }); go(t, el, { opacity: 0, scale: 1.3, filter: 'blur(10px)', transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, filter: 'blur(0px)' }, 0.26, 'expo.out'); };
  stamp(30, '#e1'); stamp(30.5, '#e2'); stamp(31, '#e3');
  set(34, ['#t3', '#eq3'], { opacity: 0 }); set(34, ['#t4', '#eq4'], { opacity: 1 });
  const cy = R.eq2[1] + R.eq2[3] / 2 - 75; start('#caret2', { x: penX, y: cy, opacity: 0 });
  set(34, '#caret2', { opacity: 1 }); set(34.5, '#caret2', { opacity: 0 }); set(35, '#caret2', { opacity: 1 });
  ['g1', 'g2', 'g3'].forEach((g, i) => { const t = 35.5 + i * 0.5, r = R.g[i], was = i ? R.g[i - 1][0] + R.g[i - 1][2] + 34 : penX; start('#' + g, { clipPath: 'inset(-20% 100% -20% -5%)' });
    go(t, '#' + g, { clipPath: 'inset(-20% 100% -20% -5%)' }, { clipPath: 'inset(-20% -8% -20% -5%)' }, 0.34, 'power2.out'); go(t, '#caret2', { x: was }, { x: r[0] + r[2] + 34 }, 0.34, 'power2.out'); });
  set(37, '#caret2', { opacity: 0 });

  // --- 38 to 42: the page itself becomes the attachment ---
  words('#stuck', CUES.n9a.w, 39.42);
  cam(0, '#cam2', { x: 848, y: 330, s: 2.12 });
  const [ix, iy] = frame('#cam2', R.img[0], R.img[1]), iw = R.img[2] * 2.12, k = iw / 1920, ih = R.img[3] * 2.12, crop = (1200 - ih / k) / 2;
  start($('img', photo), { opacity: 0 });
  go(39.5, '#sheet', { x: 0, y: 0, scale: 1, borderRadius: 0 }, { x: ix, y: iy + 60 - 0 - 0, scale: k, borderRadius: 8 * 2.12 / k }, 0.7, 'power3.inOut');
  set(40.25, $('img', photo), { opacity: 1 }); set(40.25, '#sheet', { opacity: 0 });
  type(T5, R.t5, [...'It keeps getting worse. Why?'].map((_, i) => +(40.3 + i * 0.032).toFixed(3)), 40.2, 41.6); start(T5.send, green);
  const [px, py] = frame('#cam2', R.sendP[0] + 21, R.sendP[1] + 22);
  jump(40.2, 2000, 1010); show(40.2, true); cur(40.6, px, py, 0.75, 'power2.inOut'); tap(41.5); press(41.5, T5.send); show(41.62, false);
  const bs = 40 * 2.12, [zx, zy] = frame('#cam2', R.sendP[0], R.sendP[1]);
  start('#zoomer', { width: bs, height: bs, x: zx, y: zy, borderRadius: 12 * 2.12, opacity: 0, backgroundColor: '#12402f' }); set(41.6, '#zoomer', { opacity: 1 });
  go(41.6, '#zoomer', { scale: 1, borderRadius: 25 }, { scale: 48, borderRadius: 10 }, 0.4, 'power3.in'); go(41.75, '#zoomer', { backgroundColor: '#12402f' }, { backgroundColor: '#10392c' }, 0.25);

  // --- 42 to 46: 71 questions sort themselves into the teacher's chart ---
  words('#where', CUES.n10.w, 44.86);
  const counts = [23, 17, 12, 9, 6, 4], topic = counts.flatMap((n, r) => Array.from({ length: n }, (_, c) => [r, c]));
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const deal = topic.map((_, i) => i); for (let i = 70; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deal[i], deal[j]] = [deal[j], deal[i]]; }
  cam(0, '#cam3', { x: 720, y: 405, s: 1920 / 1440 });
  const S = 1920 / 1440, bar = (r) => R.bars[r].map((v) => v * S), cell = bar(0)[2] / 23;
  $$('.mark').forEach((el, i) => {
    const [r, c] = topic[deal[i]], col = i % 18, row = Math.floor(i / 18), b = bar(r), g = { x: 172 + col * 92.6, y: 530 + row * 124 }, to = { x: b[0] + cell * (c + 0.5), y: b[1] + b[3] / 2 };
    const [box, q] = el.children, t0 = 42.05 + col * 0.045 + row * 0.09, t1 = 44.95 + (c / 23) * 0.32 + r * 0.035;
    if (r === 0) el.classList.add('top');
    start(el, g); start(q, { opacity: 0 }); start(box, { opacity: 0 });
    go(t0, q, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }, 0.3, 'back.out(1.6)');
    go(t1, el, g, to, 0.55, 'power3.inOut'); go(t1, q, { scale: 1 }, { scale: 0.42 }, 0.5, 'power3.inOut');
    go(t1 + 0.38, box, { opacity: 1, scaleY: 0.1, scaleX: 0.5 }, { scaleY: 1, scaleX: 1.02 }, 0.24, 'expo.out'); go(t1 + 0.38, q, { color: '#ffffff' }, { color: '#0f2319' }, 0.12);
    go(46.0, q, { opacity: 1 }, { opacity: 0 }, 0.16);
  });
  go(45.98, '#marksbg', { opacity: 1 }, { opacity: 0 }, 0.3, 'power2.inOut'); go(46.22, '#pile', { opacity: 1 }, { opacity: 0 }, 0.18);

  // --- 46 to 53.5: her teacher's side ---
  start(['#sInt', '#sMat'], { opacity: 0 });
  const hm = ['#sTeach', '#sInt'].map((s) => $(s + ' h1 mark')); start(hm[1], { backgroundSize: '100% 76%' }); mark(47.6, hm[0], 0.5, 'power2.inOut', 76);
  cam(46.6, '#cam3', { x: 420, y: 250, s: 2.3 }, 0.8);
  const [bx, by] = frame('#cam3', 560, R.bars[0][1] + 40); jump(47, 1990, 1000); show(47, true); cur(47.75, bx, by, 0.7, 'power2.inOut'); tap(48.6);
  set(48.6, '#sInt', { opacity: 1 }); set(48.6, '#sTeach', { opacity: 0 });
  cur(48.8, 1700, 1160, 0.5, 'power2.in'); show(49.3, false);
  cam(48.8, '#cam3', { x: 1040, y: 440, s: 2.35 }, 0.65);
  $$('#sInt section li').forEach((r, i) => { start(r, { opacity: 0 }); go(48.95 + i * 0.12, r, { opacity: 0, x: 40 }, { opacity: 1, x: 0 }, 0.5, 'expo.out'); });
  cam(51, '#cam3', { x: 508, y: 287, s: 1.9 }); const [tx, ty] = frame('#cam3', R.tabMat[0] + 45, R.tabMat[1] + 22);
  jump(51, tx + 520, ty + 640); show(51, true); cur(51.05, tx, ty, 0.5, 'power2.inOut'); tap(51.7);
  set(51.7, '#sMat', { opacity: 1 }); set(51.7, '#sInt', { opacity: 0 }); cur(51.9, tx + 300, 1180, 0.55, 'power2.in'); show(52.5, false);
  $$('#sMat main li').forEach((r, i) => { start(r, { opacity: 0 }); go(51.75 + i * 0.09, r, { opacity: 0, y: 26 }, { opacity: 1, y: 0 }, 0.5, 'expo.out'); });
  cam(52.0, '#cam3', { x: 520, y: 300, s: 2.15 }, 0.7);

  // --- 53.5 to 56: and back to Meera ---
  cam(0, '#cam4', { x: 848, y: 330, s: 2.1 }); const [dx, dy] = frame('#cam4', R.dl[0] + R.dl[2] / 2, R.dl[1] + R.dl[3] / 2);
  jump(53.5, dx + 330, dy + 560); show(53.5, true); cur(53.6, dx, dy, 0.6, 'power2.inOut'); tap(54.5); press(54.5, $('#sClass main li a')); show(55.0, false);
  start('#toGreen', { opacity: 0 }); cam(54.8, '#cam4', { x: 190, y: 106, s: 5.1 }, 0.6); cam(55.42, '#cam4', { x: 21.5, y: 41, s: 150 }, 0.56, 'expo.in'); go(55.86, '#toGreen', { opacity: 0 }, { opacity: 1 }, 0.11);

  // --- 56 to 66: the mark. The dot that finishes the question lands on the song's last hit. ---
  start('#hook1', { strokeDasharray: 100, strokeDashoffset: 100, opacity: 0 }); set(56.05, '#hook1', { opacity: 1 }); go(56.05, '#hook1', { strokeDashoffset: 100 }, { strokeDashoffset: 0 }, 0.95, 'power2.inOut');
  const big = { x: 640, y: 170, scale: 1.0 }, lock = { x: 224, y: 262, scale: 0.72 };
  start('#endmark', big); go(57.3, '#endmark', big, lock, 0.6, 'power4.inOut');
  start('#word', { x: -990 }); go(57.62, '#word', { x: -990 }, { x: 0 }, 0.7, 'expo.out');
  words('#tag', CUES.n13.w); mark(CUES.n13.w[5] - 0.05, $('#tag mark'), 0.6, 'power2.inOut', 82); go(CUES.n13.w[5] + 0.05, '#tag mark', { color: '#ffffff' }, { color: '#0f2319' }, 0.35);
  start('#dot', { opacity: 0, transformOrigin: '50% 100%' }); set(63.1, '#dot', { opacity: 1 });
  go(63.1, '#dot', { y: -46, scaleY: 1.12, scaleX: 0.94 }, { y: 0, scaleY: 1.12, scaleX: 0.94 }, 0.4, 'power2.in');
  go(63.5, '#dot', { scaleY: 0.66, scaleX: 1.26 }, { scaleY: 1, scaleX: 1 }, 0.5, 'elastic.out(1, 0.55)');
  tl.set({}, {}, 66);
  window.__timelines = window.__timelines || {}; window.__timelines.main = tl;
}
