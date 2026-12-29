// The server is used through the same library as the website. Run: npm test
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createApp } from './app.mjs';
import { makeToken } from './auth.mjs';
import { fakeOpenRouter, fakeResend, testDatabase } from './testing.mjs';

const settings = { tokenSecret: 'x'.repeat(40), tutorKey: 'g', questionsADay: 5 };
let url, pg, router, added, again;

before(async () => {
  let db;
  ({ db, pg, added, again } = await testDatabase());
  router = await fakeOpenRouter();
  settings.tutorUrl = router.url;
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'stempal-'));
  fs.writeFileSync(path.join(site, 'index.html'), '<title>site</title>');
  fs.mkdirSync(path.join(site, 'assets'));
  fs.writeFileSync(path.join(site, 'assets/a.js'), '1');
  fs.writeFileSync(path.join(site, 'assets/film.mp4'), '0123456789');
  const server = createApp({ db, settings, site });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}`;
});

const client = () => createClient(url, 'public', { auth: { persistSession: false, autoRefreshToken: false } });
const student = async (email, subjects = ['Mathematics']) => {
  const c = client();
  const { data, error } = await c.auth.signUp({ email, password: 'long enough', options: { data: { full_name: 'Meera', class_number: '10A', subjects, role: 'teacher' } } });
  assert.equal(error, null);
  return { c, id: data.user.id, session: data.session };
};
const teacher = async (email) => {
  const c = client();
  const { data, error } = await c.functions.invoke('teacher-signup', { body: { email, password: 'long enough', fullName: 'Anand', classNumber: '10A', subjects: ['Mathematics'] } });
  assert.equal(error, null);
  assert.equal((await c.auth.setSession(data.session)).error, null);
  return { c, id: data.session.user.id };
};
const reason = async (error) => (await error.context.json()).error;
const newClass = async (t, name = 'Maths 10A') => {
  const { data: room, error } = await t.c.functions.invoke('create-class', { body: { name, subject: 'Mathematics' } });
  assert.equal(error, null);
  return { room, code: (await t.c.from('class_invites').select('code').eq('class_id', room.id).single()).data.code };
};
const newChat = async (s) => (await s.c.from('chats').insert({ user_id: s.id, title: 'New Chat' }).select().single()).data;
const ask = (s, chat, message, more = {}) => s.c.functions.invoke('socrates-chat', { body: { message, chatId: chat.id, ...more } });

test('the migrations run as an ordinary database user, once', () => {
  assert.equal(added.length, 12);
  assert.equal(again.length, 0);
});

test('sign up, sign in, refresh, sign out', async () => {
  const s = await student('One@X.test');
  assert.equal((await s.c.from('profiles').select('*').eq('id', s.id).single()).data.role, 'student', 'a role in the sign-up data is ignored');
  assert.deepEqual((await s.c.from('subjects').select('name').eq('user_id', s.id)).data, [{ name: 'Mathematics' }]);
  const c = client();
  assert.match((await c.auth.signInWithPassword({ email: 'one@x.test', password: 'wrong one' })).error.message, /do not match/);
  assert.match((await c.auth.signInWithPassword({ email: 'nobody@x.test', password: 'wrong one' })).error.message, /do not match/);
  assert.match((await c.auth.signUp({ email: 'one@x.test', password: 'long enough' })).error.message, /already has an account/);
  assert.match((await c.auth.signUp({ email: 'two@x.test', password: 'short' })).error.message, /8 characters/);
  assert.equal((await c.auth.signInWithPassword({ email: 'ONE@x.test', password: 'long enough' })).error, null);
  const old = (await c.auth.getSession()).data.session;
  assert.equal((await c.auth.refreshSession()).error, null);
  assert.equal((await client().auth.refreshSession({ refresh_token: old.refresh_token })).error, null, 'works a minute more');
  assert.equal((await c.auth.getUser()).data.user.email, 'one@x.test');
  await c.auth.signOut();
  assert.ok((await client().auth.refreshSession({ refresh_token: old.refresh_token })).error);
  const stored = JSON.stringify((await pg.query('SELECT * FROM auth.users, auth.refresh_tokens')).rows);
  assert.ok(!stored.includes('long enough') && !stored.includes(s.session.refresh_token));
});

test('a made-up, changed or old token is refused', async () => {
  const s = await student('tok@x.test');
  const get = (token) => fetch(`${url}/rest/v1/profiles?select=*`, { headers: token ? { authorization: `Bearer ${token}` } : {} }).then((r) => r.status);
  assert.equal(await get(s.session.access_token), 200);
  const [h, , sig] = s.session.access_token.split('.');
  const none = Buffer.from('{"alg":"none"}').toString('base64url');
  const claims = Buffer.from(JSON.stringify({ sub: s.id, exp: 9e9 })).toString('base64url');
  for (const token of [null, 'public', `${h}.${claims}.${sig}`, `${none}.${claims}.`, makeToken(s.id, 'another secret'), makeToken(s.id, settings.tokenSecret, Date.now() - 2 * 3600e3)]) assert.equal(await get(token), 401);
});

test('people only reach their own things', async () => {
  const a = await student('a@x.test'), b = await student('b@x.test');
  const chat = await newChat(a);
  await a.c.from('messages').insert({ chat_id: chat.id, user_id: a.id, role: 'user', content: 'mine' }).select().single();
  assert.deepEqual((await b.c.from('messages').select('*')).data, []);
  assert.deepEqual((await b.c.from('chats').select('*').eq('user_id', a.id)).data, []);
  assert.deepEqual((await b.c.from('profiles').select('*').eq('id', a.id)).data, []);
  await b.c.from('chats').delete().eq('id', chat.id);
  assert.equal((await a.c.from('chats').select('*')).data.length, 1);
  assert.ok((await b.c.from('messages').insert({ chat_id: chat.id, user_id: b.id, role: 'user', content: 'x' })).error, 'not into someone else’s chat');
  assert.ok((await b.c.from('chats').insert({ user_id: a.id, title: 'x' })).error);
  assert.ok((await a.c.from('messages').insert({ chat_id: chat.id, user_id: a.id, role: 'assistant', content: 'x' })).error, 'the browser cannot write answers');
  assert.equal((await ask(b, chat, 'hi')).error.context.status, 403);
  assert.deepEqual((await a.c.from('student_query_log').select('*')).data.length, 0);
  for (const table of ['user_roles', 'tutor_usage', 'tutor_cost_by_day', 'student_struggles', 'schema_migrations']) assert.equal((await a.c.from(table).select('*')).status, 404, table);
  assert.ok((await a.c.from('user_roles').insert({ user_id: a.id, role: 'teacher' })).error);
  assert.ok((await a.c.from('profiles').update({ role: 'teacher' }).eq('id', a.id)).error);
  assert.ok((await a.c.from('student_query_log').insert({ student_id: a.id, student_name: 'x', topic: 'x', question: 'x' })).error);
  assert.ok((await a.c.from('teacher_resources').insert({ teacher_id: a.id, subject: 'x', title: 'x', document_url: 'x', document_name: 'x' })).error, 'only teachers add materials');
  assert.ok((await a.c.rpc('make_teacher', { _user_id: a.id })).error);
  assert.ok((await a.c.from('chats').delete()).error, 'nothing is deleted without saying which');
});

test('odd queries are refused, not run', async () => {
  const s = await student('odd@x.test');
  const get = (q) => fetch(`${url}/rest/v1/${q}`, { headers: { authorization: `Bearer ${s.session.access_token}` } }).then((r) => r.status);
  for (const q of ['chats?select=id";drop table chats;--', 'chats?id%22%3D1%3B--=eq.1', 'chats?order=id.desc;select 1', 'chats?limit=1;select 1', 'chats?select=*&id=neq.1', 'chats?id=eq.not-a-uuid']) assert.equal(await get(q), 400, q);
  assert.equal(await get("chats?title=eq.'; drop table chats; --"), 200);
  assert.equal(await get('constructor'), 404);
});

test('teachers sign up, and see questions', async () => {
  const again = await client().functions.invoke('teacher-signup', { body: { email: 'asked@x.test', password: 'short' } });
  assert.match(await reason(again.error), /8 characters/);
  const t = await teacher('t1@x.test');
  assert.equal((await t.c.from('profiles').select('*').eq('id', t.id).single()).data.role, 'teacher');
  // Anyone can be a teacher, so a new one must see nobody's questions, students or materials.
  for (const table of ['student_query_log', 'class_questions', 'class_topics', 'class_members', 'class_invites', 'classes', 'teacher_resources', 'messages', 'chats']) assert.deepEqual((await t.c.from(table).select('*')).data, [], table);
  assert.deepEqual((await t.c.from('profiles').select('id')).data, [{ id: t.id }]);
  const s = await student('asks@x.test');
  const { room, code } = await newClass(t);
  assert.equal((await s.c.functions.invoke('join-class', { body: { code } })).error, null);
  const added = await t.c.from('teacher_resources').insert({ teacher_id: t.id, class_id: room.id, subject: 'Mathematics', title: 'Parts sheet', description: null, document_url: 'data:application/pdf;base64,SECRET', document_name: 'parts.pdf' });
  assert.equal(added.error, null);
  assert.equal((await s.c.from('teacher_resources').select('*').order('created_at', { ascending: false })).data[0].title, 'Parts sheet');
  const chat = await newChat(s);
  const message = 'How do I solve integrals?';
  await s.c.from('messages').insert({ chat_id: chat.id, user_id: s.id, role: 'user', content: message, image_url: undefined }).select().single();
  const { data, error } = await ask(s, chat, message, { imageUrl: 'data:image/png;base64,AAAA' });
  assert.equal(error, null);
  assert.equal(data.response, router.next);
  const sent = JSON.stringify(router.asked.body);
  assert.ok(sent.includes('Parts sheet') && !sent.includes('SECRET'));
  const { model, messages, provider } = router.asked.body;
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user'], 'the question is sent once');
  assert.deepEqual(messages[1].content, [{ type: 'text', text: message }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }]);
  assert.equal(provider.data_collection, 'deny');
  assert.ok(router.asked.key === 'Bearer g' && model.startsWith('deepseek/'));
  assert.deepEqual((await s.c.from('messages').select('*').eq('chat_id', chat.id).order('created_at', { ascending: true })).data.map((m) => m.role), ['user', 'assistant']);
  assert.equal((await s.c.from('chats').select('*').eq('id', chat.id).single()).data.title, message);
  assert.equal((await t.c.from('student_query_log').select('*').order('created_at', { ascending: false }).limit(50)).data[0].question, message);
  const topics = (await t.c.from('class_topics').select('*').eq('class_id', room.id).order('student_count', { ascending: false }).limit(10)).data;
  assert.deepEqual([topics[0].topic, topics[0].student_count, topics[0].question_summary], ['Integrals', 1, message]);
  const [used] = (await pg.query('SELECT * FROM tutor_usage')).rows;
  assert.deepEqual([used.input_tokens, used.cached_tokens, used.output_tokens, used.thinking_tokens, Number(used.cost_usd)], [1000, 200, 40, 60, 0.0004]);
  assert.equal(Number((await pg.query('SELECT cost_usd FROM tutor_cost_by_student')).rows[0].cost_usd), 0.0004);
  assert.equal((await t.c.from('teacher_resources').delete().eq('title', 'Parts sheet')).error, null);
  assert.equal((await s.c.from('teacher_resources').select('*')).data.length, 0);
});

test('classes: only invited students get in, and nobody sees another class', async () => {
  const [t, other, s, outsider] = [await teacher('c-t@x.test'), await teacher('c-o@x.test'), await student('c-s@x.test', ['Physics']), await student('c-x@x.test')];
  const say = async (who, fn, body) => { const { data, error } = await who.c.functions.invoke(fn, { body }); return error ? reason(error) : data; };
  assert.match(await say(s, 'create-class', { name: 'x', subject: 'x' }), /Only teachers/);
  assert.match(await say(t, 'create-class', { name: '  ', subject: 'x' }), /name and a subject/);
  const { room, code } = await newClass(t);
  const far = await newClass(other, 'Other class');
  assert.match(code, /^[2-9a-hjkmnp-z]{8}$/);

  // Anyone with the link sees what it is for, and nothing more.
  assert.deepEqual(await say({ c: client() }, 'invite-info', { code: code.toUpperCase() }), { name: 'Maths 10A', subject: 'Mathematics', teacher_name: 'Anand' });
  for (const wrong of ['zzzzzzzz', '', undefined, { a: 1 }]) assert.match(await say({ c: client() }, 'invite-info', { code: wrong }), /does not work any more/);
  assert.equal((await client().functions.invoke('join-class', { body: { code } })).error.context.status, 401);
  assert.match(await say(other, 'join-class', { code }), /signed in as a teacher/);

  // A question from before joining stays private. One from after is the teacher's to see.
  const chat = await newChat(s);
  assert.equal((await ask(s, chat, 'My old question about integrals')).error, null);
  const tick = () => new Promise((done) => setTimeout(done, 5)); // the test database counts whole milliseconds
  await tick();
  assert.equal((await say(s, 'join-class', { code })).id, room.id);
  assert.equal((await say(s, 'join-class', { code })).id, room.id, 'joining twice is fine');
  await tick();
  assert.equal((await ask(s, chat, 'My new question about integrals')).error, null);
  const seen = async (who, id = room.id) => (await who.c.from('class_questions').select('*').eq('class_id', id)).data.map((q) => q.question);
  assert.deepEqual(await seen(t), ['My new question about integrals']);
  assert.deepEqual((await t.c.from('student_query_log').select('question').eq('student_id', s.id)).data, [{ question: 'My new question about integrals' }]);
  for (const who of [other, outsider]) {
    assert.deepEqual(await seen(who), []);
    for (const table of ['classes', 'class_members', 'class_invites', 'class_topics', 'student_query_log']) {
      assert.ok(!JSON.stringify((await who.c.from(table).select('*')).data).includes(table === 'student_query_log' ? 'My ' : room.id), table);
    }
  }
  assert.deepEqual((await s.c.from('class_members').select('student_name')).data, [{ student_name: 'Meera' }]);
  assert.deepEqual((await s.c.from('class_invites').select('*')).data, [], 'students cannot read the code');

  // Materials stay in their class.
  const sheet = (who, class_id) => who.c.from('teacher_resources').insert({ teacher_id: who.id, class_id, subject: 'Mathematics', title: 'Class sheet', document_url: 'data:,x', document_name: 'a.pdf' });
  assert.equal((await sheet(t, room.id)).error, null);
  assert.ok((await sheet(t, far.room.id)).error);
  assert.ok((await sheet(t, undefined)).error);
  assert.ok((await sheet(s, room.id)).error);
  assert.equal((await s.c.from('teacher_resources').select('title')).data.length, 1);
  assert.equal((await outsider.c.from('teacher_resources').select('title')).data.length, 0);
  await ask(s, chat, 'again');
  assert.ok(JSON.stringify(router.asked.body).includes('Class sheet'), 'the tutor knows the materials of the class');
  await ask(outsider, await newChat(outsider), 'hello');
  assert.ok(!JSON.stringify(router.asked.body).includes('Class sheet'));

  // A new link ends the old one, and only the teacher can make it.
  assert.match(await say(other, 'reset-invite', { classId: room.id }), /not yours/);
  assert.match(await say(s, 'reset-invite', { classId: room.id }), /not yours/);
  const { code: fresh } = await say(t, 'reset-invite', { classId: room.id });
  assert.match(await say(outsider, 'join-class', { code }), /does not work any more/);
  assert.equal((await say(outsider, 'join-class', { code: fresh })).id, room.id);

  // Others cannot remove anyone. Students leave, teachers remove, and then it is all out of reach.
  await other.c.from('class_members').delete().eq('class_id', room.id);
  await other.c.from('classes').delete().eq('id', room.id);
  await s.c.from('classes').delete().eq('id', room.id);
  await s.c.from('class_members').delete().eq('class_id', room.id).eq('student_id', outsider.id);
  assert.equal((await t.c.from('class_members').select('*').eq('class_id', room.id)).data.length, 2);
  await outsider.c.from('class_members').delete().eq('class_id', room.id).eq('student_id', outsider.id);
  await t.c.from('class_members').delete().eq('class_id', room.id).eq('student_id', s.id);
  assert.equal((await t.c.from('class_members').select('*').eq('class_id', room.id)).data.length, 0);
  assert.deepEqual([await seen(t), (await s.c.from('teacher_resources').select('id')).data], [[], []]);
  assert.equal((await t.c.from('classes').delete().eq('id', room.id)).error, null);
  assert.match(await say(outsider, 'invite-info', { code: fresh }), /does not work any more/);
  assert.equal((await t.c.from('teacher_resources').select('id')).data.length, 0, 'its materials go with it');
});

test('the tutor says what went wrong, and stops at the daily limit', async () => {
  const s = await student('limit@x.test');
  const chat = await newChat(s);
  router.status = 500;
  assert.match(await reason((await ask(s, chat, 'one')).error), /could not answer just now/);
  router.status = 200;
  router.error = { code: 402, message: 'Insufficient credits' };
  assert.match(await reason((await ask(s, chat, 'one')).error), /could not answer just now/);
  router.error = undefined;
  const text = router.next;
  router.next = null;
  assert.match(await reason((await ask(s, chat, 'two')).error), /another way/);
  router.next = text;
  for (let i = 0; i < 4; i++) assert.equal((await ask(s, chat, 'again')).error, null);
  assert.match(await reason((await ask(s, chat, 'too many')).error), /asked 5 questions today/);
  const key = settings.tutorKey;
  settings.tutorKey = '';
  assert.match(await reason((await ask(s, chat, 'x')).error), /not switched on/);
  settings.tutorKey = key;
});

test('the site', async () => {
  const get = async (p, o) => { const r = await fetch(url + p, o); return [r.status, r.headers.get('content-type'), await r.text()]; };
  assert.deepEqual(await get('/student'), [200, 'text/html; charset=utf-8', '<title>site</title>']);
  assert.equal((await get('/assets/a.js'))[2], '1');
  assert.deepEqual(await get('/health'), [200, 'application/json', '{"status":"ok"}']);
  const plain = await fetch(`${url}/auth?new=student`, { headers: { 'x-forwarded-proto': 'http' }, redirect: 'manual' });
  assert.deepEqual([plain.status, plain.headers.get('location')], [308, `${url.replace('http:', 'https:')}/auth?new=student`]);
  for (const p of ['/assets/missing.js', '/../app.mjs', '/%2e%2e/app.mjs', '/.env', '/auth/v1/admin/users', '/realtime/v1/websocket']) assert.equal((await get(p))[0], 404, p);
  assert.equal((await get('/auth/v1/signup', { method: 'POST', body: 'nonsense' }))[0], 400);
  assert.equal((await get('/auth/v1/signup', { method: 'POST', body: `{"a":"${'x'.repeat(30_000)}"}` }))[0], 413);
});

test('a video can be asked for in parts', async () => {
  const get = async (range, o) => {
    const r = await fetch(`${url}/assets/film.mp4`, { ...o, headers: { ...(range && { range }), ...o?.headers } });
    return [r.status, r.headers.get('content-range'), r.headers.get('content-length'), await r.text()];
  };
  const whole = [200, null, '10', '0123456789'];
  assert.deepEqual(await get(), whole);
  assert.deepEqual(await get('bytes=0-1'), [206, 'bytes 0-1/10', '2', '01']);
  assert.deepEqual(await get('bytes=4-'), [206, 'bytes 4-9/10', '6', '456789']);
  assert.deepEqual(await get('bytes=8-500'), [206, 'bytes 8-9/10', '2', '89']);
  assert.deepEqual(await get('bytes=-3'), [206, 'bytes 7-9/10', '3', '789']);
  assert.deepEqual((await get('bytes=10-')).slice(0, 2), [416, 'bytes */10']);
  assert.deepEqual((await get('bytes=-0')).slice(0, 2), [416, 'bytes */10']);
  for (const odd of ['bytes=5-2', 'bytes=0-1,4-5', 'bytes=-', 'lines=1-2']) assert.deepEqual(await get(odd), whole, odd);
  assert.deepEqual(await get('bytes=0-1', { headers: { 'if-range': '"other"' } }), whole);
  assert.deepEqual(await get('bytes=0-1', { method: 'HEAD' }), [200, null, '10', '']);
  const { headers } = await fetch(`${url}/assets/film.mp4`);
  assert.deepEqual([headers.get('content-type'), headers.get('accept-ranges')], ['video/mp4', 'bytes']);
});

async function withMail() {
  const { db, pg } = await testDatabase();
  const mail = await fakeResend();
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'stempal-'));
  fs.writeFileSync(path.join(site, 'index.html'), '');
  const server = createApp({ db, site, settings: { ...settings, mailKey: 're_test', mailUrl: mail.url, mailFrom: 'StemPal <no-reply@x.test>', siteUrl: 'https://x.test' } });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const open = () => createClient(`http://127.0.0.1:${server.address().port}`, 'public', { auth: { persistSession: false, autoRefreshToken: false } });
  const c = open();
  const call = async (fn, body) => { const { data, error } = await c.functions.invoke(fn, { body }); return error ? reason(error) : data; };
  return { pg, mail, c, open, call, last: () => mail.sent.at(-1), later: () => pg.query("UPDATE auth.email_codes SET sent_at = now() - interval '2 minutes'") };
}
const wrong = (code) => (code === '000000' ? '111111' : '000000');

test('with a Resend key, new accounts confirm their email with a code', async () => {
  const { pg, mail, c, call, last, later } = await withMail();
  const password = 'long enough';
  const join = (email, pass = password) => c.auth.signUp({ email, password: pass, options: { data: { full_name: 'Visit evil.test', class_number: '1', subjects: ['Mathematics'] } } });

  // Signing up sends one email and signs nobody in.
  const { data, error } = await join('New@x.test');
  assert.deepEqual([error, data.session, mail.sent.length], [null, null, 1]);
  assert.deepEqual([last().key, last().from, last().to], ['Bearer re_test', 'StemPal <no-reply@x.test>', ['new@x.test']]);
  assert.match(last().code, /^\d{6}$/);
  for (const part of [last().html, last().text]) assert.ok(part.includes(last().code) && part.includes('student account') && !part.includes('evil'));
  assert.ok(!JSON.stringify(data).includes(last().code));
  assert.ok(!JSON.stringify((await pg.query('SELECT * FROM auth.email_codes')).rows).includes(last().code), 'only a hash is kept');
  assert.equal((await c.auth.signInWithPassword({ email: 'new@x.test', password })).error.code, 'email_not_confirmed');
  assert.match((await c.auth.signInWithPassword({ email: 'new@x.test', password: 'not the one' })).error.message, /do not match/);

  // Not without the password, not with a wrong code, and right with the right one.
  assert.match(await call('confirm-email', { email: 'new@x.test', password: 'not the one', code: last().code }), /do not match/);
  assert.match(await call('confirm-email', { email: 'new@x.test', password, code: wrong(last().code) }), /not the code/);
  const { session } = await call('confirm-email', { email: 'new@x.test', password, code: ` ${last().code.slice(0, 3)} ${last().code.slice(3)}` });
  assert.equal((await c.auth.setSession(session)).error, null);
  assert.equal((await c.from('profiles').select('*').single()).data.role, 'student');
  assert.equal((await c.auth.signInWithPassword({ email: 'new@x.test', password })).error, null);
  assert.match((await join('new@x.test')).error.message, /already has an account/);
  assert.match(await call('send-code', { email: 'new@x.test', password }), /is confirmed/);

  // Five tries, then even the right code is refused. A new one works, after a minute.
  await join('five@x.test');
  const first = last().code;
  for (let i = 0; i < 5; i++) assert.match(await call('confirm-email', { email: 'five@x.test', password, code: wrong(first) }), /not the code/);
  assert.match(await call('confirm-email', { email: 'five@x.test', password, code: first }), /does not work any more/);
  const asked = await call('send-code', { email: 'five@x.test', password });
  assert.ok(!asked.sent && asked.wait > 50 && asked.wait <= 60);
  await later();
  assert.deepEqual(await call('send-code', { email: 'five@x.test', password }), { sent: true, wait: 60 });
  await pg.query("UPDATE auth.email_codes SET expires_at = now() - interval '1 second'");
  assert.match(await call('confirm-email', { email: 'five@x.test', password, code: last().code }), /does not work any more/);
  await later();
  await call('send-code', { email: 'five@x.test', password });
  assert.ok((await call('confirm-email', { email: 'five@x.test', password, code: last().code })).session);

  // A stranger who signed up first with someone's address gets nothing when the owner signs up.
  await join('owner@x.test', 'the stranger one');
  const strangers = last().code;
  await join('owner@x.test');
  assert.match(await call('confirm-email', { email: 'owner@x.test', password: 'the stranger one', code: last().code }), /do not match/);
  if (strangers !== last().code) assert.match(await call('confirm-email', { email: 'owner@x.test', password, code: strangers }), /not the code/);
  assert.ok((await call('confirm-email', { email: 'owner@x.test', password, code: last().code })).session);

  // Teachers too.
  assert.deepEqual(await call('teacher-signup', { email: 't@x.test', password, fullName: 'T', classNumber: '1', subjects: ['Mathematics'] }), { session: null });
  assert.ok(last().text.includes('teacher account'));
  const teaching = await call('confirm-email', { email: 't@x.test', password, code: last().code });
  await c.auth.setSession(teaching.session);
  assert.equal((await c.from('profiles').select('*').eq('id', teaching.session.user.id).single()).data.role, 'teacher');

  // When the email cannot be sent they are told, and can try again.
  mail.status = 403;
  assert.match((await join('later@x.test')).error.message, /could not send your code/);
  mail.status = 200;
  assert.equal((await join('later@x.test')).error, null);
  for (let i = 0; i < 4; i++) await join('later@x.test');
  const sent = mail.sent.length;
  assert.equal((await join('Later@x.test ')).error.status, 429, 'one address gets six emails an hour');
  assert.equal(mail.sent.length, sent);
});

test('a forgotten password is reset with a code', async () => {
  const { pg, mail, c, open, call, last, later } = await withMail();
  const [old, fresh] = ['the old password', 'the new password'];
  await c.auth.signUp({ email: 'f@x.test', password: old });
  const { session } = await call('confirm-email', { email: 'f@x.test', password: old, code: last().code });
  const elsewhere = open();
  await elsewhere.auth.signInWithPassword({ email: 'f@x.test', password: old });

  // Nobody learns whether there is an account, and strangers get no email.
  const before = mail.sent.length;
  assert.deepEqual(await call('forgot-password', { email: 'nobody@x.test' }), { wait: 60 });
  assert.equal(mail.sent.length, before);
  assert.deepEqual(await call('forgot-password', { email: ' F@x.test' }), { wait: 60 });
  assert.equal(mail.sent.length, before + 1);
  assert.deepEqual(last().to, ['f@x.test']);
  assert.match(last().subject, /password reset code$/);
  for (const part of [last().html, last().text]) assert.ok(part.includes(last().code) && part.includes('Reset your password') && part.includes('Your password stays the same'));
  assert.deepEqual(await call('forgot-password', { email: 'f@x.test' }), { wait: 60 });
  assert.equal(mail.sent.length, before + 1, 'not twice in a minute');

  // Asking changes nothing by itself. A short password does not use up a try, a wrong code does.
  assert.equal((await open().auth.signInWithPassword({ email: 'f@x.test', password: old })).error, null);
  assert.match(await call('reset-password', { email: 'f@x.test', code: last().code, password: 'short' }), /8 characters/);
  assert.match(await call('reset-password', { email: 'f@x.test', code: wrong(last().code), password: fresh }), /not the code/);
  assert.match(await call('reset-password', { email: 'nobody@x.test', code: last().code, password: fresh }), /not the code/);
  const code = last().code;
  const done = await call('reset-password', { email: 'f@x.test', code, password: fresh });
  assert.equal(done.session.user.id, session.user.id);
  assert.match(await call('reset-password', { email: 'f@x.test', code, password: 'another password' }), /does not work any more/, 'once only');
  assert.match((await open().auth.signInWithPassword({ email: 'f@x.test', password: old })).error.message, /do not match/);
  assert.equal((await open().auth.signInWithPassword({ email: 'f@x.test', password: fresh })).error, null);
  assert.ok((await elsewhere.auth.refreshSession()).error, 'other devices are signed out');

  // Five tries for each code.
  await call('forgot-password', { email: 'f@x.test' });
  for (let i = 0; i < 5; i++) assert.match(await call('reset-password', { email: 'f@x.test', code: wrong(last().code), password: old }), /not the code/);
  assert.match(await call('reset-password', { email: 'f@x.test', code: last().code, password: old }), /does not work any more/);

  // A code for one thing does not work for the other. A reset also confirms the address.
  await c.auth.signUp({ email: 'g@x.test', password: old });
  assert.match(await call('reset-password', { email: 'g@x.test', code: last().code, password: fresh }), /not the code/);
  await later();
  await call('forgot-password', { email: 'g@x.test' });
  assert.match(await call('confirm-email', { email: 'g@x.test', password: old, code: last().code }), /not the code/);
  assert.ok((await call('reset-password', { email: 'g@x.test', code: last().code, password: fresh })).session);
  assert.equal((await open().auth.signInWithPassword({ email: 'g@x.test', password: fresh })).error, null);

  // These are the only two kinds of email.
  const kinds = new Set(mail.sent.map((m) => m.subject.slice(7)));
  assert.deepEqual([...kinds].sort(), ['is your StemPal code', 'is your StemPal password reset code']);
  assert.equal((await pg.query('SELECT count(*)::int AS n FROM auth.email_codes')).rows[0].n, 1, 'used codes are gone');
});

test('guessing passwords is slowed down', async () => {
  let last;
  for (let i = 0; i < 12; i++) last = (await client().auth.signInWithPassword({ email: 'a@x.test', password: `guess number ${i}` })).error;
  assert.equal(last.status, 429);
});
