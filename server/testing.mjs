// A real Postgres in memory, set up like the VPS: the server's own role is not a superuser.
import { PGlite } from '@electric-sql/pglite';
import { migrate } from './migrate.mjs';

export async function testDatabase() {
  const pg = new PGlite();
  await pg.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE stempal LOGIN; GRANT anon, authenticated, service_role TO stempal;
    ALTER SCHEMA public OWNER TO stempal; GRANT CREATE ON DATABASE postgres TO stempal; SET SESSION AUTHORIZATION stempal;`);
  const added = await migrate(pg);
  const again = await migrate(pg);
  const db = {
    tx: (userId, work) => pg.transaction(async (t) => {
      if (userId) {
        await t.query("SELECT set_config('request.uid', $1, true)", [userId]);
        await t.query('SET LOCAL ROLE authenticated');
      }
      return work((text, values) => t.query(text, values));
    }),
  };
  return { db, pg, added, again };
}

// Stands in for Resend, and keeps what it was sent.
export async function fakeResend(got = () => {}) {
  const { createServer } = await import('node:http');
  const fake = { status: 200, sent: [] };
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    const email = { key: req.headers.authorization, ...JSON.parse(text) };
    email.code = email.subject.slice(0, 6);
    if (fake.status === 200) { fake.sent.push(email); got(email); }
    res.writeHead(fake.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(fake.status === 200 ? { id: 'x' } : { name: 'validation_error', message: 'The domain is not verified.' }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  fake.url = `http://127.0.0.1:${server.address().port}`;
  return fake;
}

// Stands in for OpenRouter. `next` is what it says; `asked` is what it was sent.
export async function fakeOpenRouter() {
  const { createServer } = await import('node:http');
  const fake = { next: 'What do you know about integrals?', status: 200, error: undefined, asked: null };
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    fake.asked = { key: req.headers.authorization, body: JSON.parse(text) };
    res.writeHead(fake.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(fake.error ? { error: fake.error } : {
      model: fake.asked.body.model,
      choices: [{ message: { role: 'assistant', content: fake.next, reasoning: 'private thoughts' } }],
      usage: { prompt_tokens: 1000, completion_tokens: 100, cost: 0.0004, prompt_tokens_details: { cached_tokens: 200 }, completion_tokens_details: { reasoning_tokens: 60 } },
    }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  fake.url = `http://127.0.0.1:${server.address().port}`;
  return fake;
}
