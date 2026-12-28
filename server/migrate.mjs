// Brings the database up to date: base.sql once, then each file in supabase/migrations once.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export async function migrate(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS public.schema_migrations (name text PRIMARY KEY, done_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query('SELECT name FROM public.schema_migrations')).rows.map((r) => r.name));
  const folder = here('../supabase/migrations/');
  const files = [['base.sql', here('./base.sql')], ...fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort().map((f) => [f, folder + f])];
  const added = [];
  for (const [name, path] of files) {
    if (done.has(name)) continue;
    try {
      await db.exec(`BEGIN;\n${fs.readFileSync(path, 'utf8')}\n;INSERT INTO public.schema_migrations (name) VALUES ('${name}');\nCOMMIT;`);
    } catch (error) {
      await db.exec('ROLLBACK');
      throw new Error(`${name}: ${error.message}`);
    }
    added.push(name);
  }
  return added;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { default: pg } = await import('pg');
  const client = new pg.Client();
  await client.connect();
  const added = await migrate({ exec: (sql) => client.query(sql), query: (sql) => client.query(sql) });
  console.log(added.length ? `added ${added.join(', ')}` : 'database is up to date');
  await client.end();
}
