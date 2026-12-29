// `npm run demo`: the whole app on this machine with sample data. No account, no keys, nothing sent anywhere.
// It is the real server (server/) on a database in memory. Only the tutor's replies are written by hand (see SCRIPT).
// Sign in as meera@stempal.test (student) or anand@stempal.test (teacher). The password is demo-password.
// First time: npm install && (cd server && npm install)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { signUp } from '../server/auth.mjs';
import { createClass, joinClass } from '../server/classes.mjs';
import { fakeResend, testDatabase } from '../server/testing.mjs';

const PORT = Number(process.env.DEMO_PORT ?? 54399);
const REPLY_MS = Number(process.env.DEMO_REPLY_MS ?? 1400);
const settings = { tokenSecret: 'only-for-the-demo-on-this-machine', tutorKey: 'demo', questionsADay: 1000 };

const SCRIPT = [
  "Two things are multiplied together here: \\( x \\) and \\( \\cos x \\).\n\nWhich one gets simpler when you differentiate it?",
  'Good. So let \\( u = x \\) and \\( dv = \\cos x \\, dx \\).\n\nWhat do you get for \\( du \\) and \\( v \\)?',
  'Now put them into\n\n\\[ \\int u \\, dv = uv - \\int v \\, du \\]\n\nWhich integral is left for you to solve?',
  'You found it yourself.\n\n\\[ \\int x \\cos x \\, dx = x \\sin x + \\cos x + C \\]\n\nHow could you check this without looking it up?',
];
const FALLBACK = "Let's slow down and look at one step.\n\nWhat do you already know that could help here?";

const tutor = http.createServer(async (req, res) => {
  let text = '';
  for await (const part of req) text += part;
  const { model, messages } = JSON.parse(text);
  const asked = messages.filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : m.content[0].text));
  const content = (asked.some((q) => /x cos x/i.test(q)) && SCRIPT[asked.length - 1]) || FALLBACK;
  await new Promise((done) => setTimeout(done, REPLY_MS));
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ model, choices: [{ message: { content } }], usage: { prompt_tokens: 900, completion_tokens: 90, cost: 0 } }));
});
await new Promise((done) => tutor.listen(0, '127.0.0.1', done));
// Emails go nowhere. The code for a new account is printed here.
const mail = await fakeResend(({ to, code }) => console.log(`Code for ${to[0]}: ${code}`));
Object.assign(settings, { mailKey: 'demo', mailUrl: mail.url, mailFrom: 'demo', siteUrl: 'http://127.0.0.1:8080' });
settings.tutorUrl = `http://127.0.0.1:${tutor.address().port}`;

const { db } = await testDatabase();
const run = (text, values) => db.tx(null, (sql) => sql(text, values));
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const DAY = 60 * 24;

const account = async (full_name, class_number, subjects, options) =>
  (await signUp(db, settings.tokenSecret, { email: `${full_name.split(' ')[0].toLowerCase()}@stempal.test`, password: 'demo-password', data: { full_name, class_number, subjects } }, options)).session.user.id;
const teacher = await account('Anand Raghavan', 'CSE-A, CSE-B', ['Mathematics'], { teacher: true });
const students = {};
for (const name of ['Meera Krishnan', 'Rohan Iyer', 'Fatima Sheikh', 'Kabir Menon', 'Ishita Bose', 'Arjun Nair', 'Divya Pillai']) {
  students[name] = await account(name, 'CSE-A', ['Mathematics', 'Engineering Physics', 'Data Structures and Algorithm']);
}
const meera = students['Meera Krishnan'];

const maths = await createClass(db, teacher, { name: 'CSE-A Maths', subject: 'Mathematics' });
const physics = await createClass(db, teacher, { name: 'CSE-A Physics', subject: 'Engineering Physics' });
await run("UPDATE public.class_invites SET code = CASE class_id WHEN $1 THEN 'mathscse' ELSE 'physcsea' END", [maths.id]);
for (const [i, id] of Object.values(students).entries()) await joinClass(db, id, { code: 'mathscse' }).then(() => run('UPDATE public.class_members SET joined_at = $2 WHERE student_id = $1', [id, ago(DAY * 30 - i * 60)]));
await joinClass(db, meera, { code: 'physcsea' });
await run('UPDATE public.classes SET created_at = CASE id WHEN $1 THEN $2::timestamptz ELSE $3::timestamptz END', [maths.id, ago(DAY * 31), ago(DAY * 30)]);

const question = (name, topic, text, minutes) =>
  run('INSERT INTO public.student_query_log (student_id, student_name, topic, question, created_at) VALUES ($1, $2, $3, $4, $5)', [students[name], name, topic, text, ago(minutes)]);
const recent = [
  ['Meera Krishnan', 'Integrals', 'How do I integrate x cos x? My exam is tomorrow.', 4],
  ['Rohan Iyer', 'Integrals', 'I tried substitution on x e^x and it got worse. What now?', 19],
  ['Fatima Sheikh', 'Thermodynamics', 'Why is the work done zero when the volume stays constant?', 38],
  ['Kabir Menon', 'Matrices', 'My determinant is zero. Does that mean I made a mistake?', 95],
  ['Ishita Bose', 'Integrals', 'How do I choose u and dv?', 140],
  ['Arjun Nair', 'Probability', 'Two dice: do I add the chances or multiply them?', 60 * 5],
  ['Divya Pillai', 'Thermodynamics', 'What is the difference between heat and internal energy?', 60 * 7],
  ['Rohan Iyer', 'Vectors', 'The cross product came out as zero. What does that tell me?', 60 * 22],
  ['Fatima Sheikh', 'Limits', 'Why can I not just put zero into sin x over x?', 60 * 30],
];
for (const q of recent) await question(...q);
const names = Object.keys(students);
const older = { Integrals: [20, 'Which part do I call u?'], Thermodynamics: [15, 'When is a process adiabatic?'], Matrices: [11, 'When does a matrix have no inverse?'], Probability: [8, 'When do I add and when do I multiply?'], Vectors: [5, 'What is a unit vector for?'], Limits: [3, 'What does 0/0 mean?'] };
for (const [topic, [count, text]] of Object.entries(older)) for (let i = 0; i < count; i++) await question(names[i % names.length], topic, text, DAY * 3 + i * 97);

for (const [room, title, description, name, minutes] of [
  [maths, 'Integration by parts, worked slowly', 'Six problems from the unit 3 lecture, with the choice of u explained each time.', 'unit-3-integration-by-parts.pdf', 60 * 20],
  [physics, 'First law of thermodynamics', 'Lecture notes with the four processes drawn as PV diagrams.', 'first-law-notes.pdf', 60 * 49],
  [maths, 'Matrices: inverse and rank', null, 'matrices-tutorial-sheet.docx', DAY * 5],
]) {
  await run('INSERT INTO public.teacher_resources (teacher_id, class_id, subject, title, description, document_url, document_name, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [teacher, room.id, room.subject, title, description, 'data:application/pdf;base64,', name, ago(minutes)]);
}

for (const [title, minutes, lines] of [
  ['Why does a binary search need a sorted list?', 60 * 5, [
    'Why does a binary search need a sorted list?',
    'Say you look at the middle item and it is **40**. You want **25**.\n\nIf the list is not sorted, which half can you throw away?',
    'neither, it could be anywhere',
    'Right, and throwing away half is the whole trick.\n\nSo how many looks would a sorted list of 1,000 items need at most?']],
  ['Work done by a gas at constant temperature', 60 * 26, [
    'How do I find the work done by a gas at constant temperature?',
    'Start with \\( W = \\int P \\, dV \\).\n\nIf \\( T \\) is fixed, how does \\( P \\) depend on \\( V \\)?']],
  ['Finding eigenvalues of a 2 by 2 matrix', 60 * 50, [
    'How do I find eigenvalues of a 2 by 2 matrix?',
    'An eigenvector keeps its direction: \\( A v = \\lambda v \\).\n\nWhat happens if you move everything to one side?']],
  ['Limits when both sides go to zero', DAY * 6, [
    'What do I do when both sides go to zero?',
    'Try \\( \\frac{\\sin x}{x} \\) at \\( x = 0.1 \\) first.\n\nWhat number do you get?']],
]) {
  const chat = (await run('INSERT INTO public.chats (user_id, title, created_at, updated_at) VALUES ($1, $2, $3, $3) RETURNING id', [meera, title, ago(minutes)])).rows[0].id;
  for (const [i, line] of lines.entries()) {
    await run('INSERT INTO public.messages (chat_id, user_id, role, content, created_at) VALUES ($1, $2, $3, $4, $5)', [chat, meera, i % 2 ? 'assistant' : 'user', line, ago(minutes - i)]);
  }
}

// Vite serves the pages (see vite.config.ts), so the server's own site is empty.
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'stempal-demo-'));
fs.writeFileSync(path.join(empty, 'index.html'), '');
createApp({ db, settings, site: empty }).listen(PORT, '127.0.0.1');

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', ...process.argv.slice(2)], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  env: { ...process.env, DEMO_PORT: String(PORT), VITE_SUPABASE_URL: 'http://127.0.0.1:8080', VITE_SUPABASE_PUBLISHABLE_KEY: 'demo' },
  stdio: 'inherit',
});
vite.on('exit', () => process.exit());
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => vite.kill());
