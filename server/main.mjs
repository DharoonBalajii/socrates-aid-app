// Starts the server. Its settings come from /etc/stempal/settings on the VPS.
// PGHOST, PGUSER and PGDATABASE say where the database is.
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createApp } from './app.mjs';

const need = (key, length) => {
  const value = process.env[key] ?? '';
  if (value.length < length) throw new Error(`${key} must be set, with ${length} characters or more`);
  return value;
};
const settings = {
  tokenSecret: need('TOKEN_SECRET', 32),
  mailKey: process.env.RESEND_API_KEY ?? '',
  mailFrom: process.env.MAIL_FROM || 'StemPal <no-reply@socrates.dharoonbalajii.space>',
  siteUrl: 'https://socrates.dharoonbalajii.space',
  tutorKey: process.env.OPENROUTER_API_KEY ?? '',
  tutorModel: process.env.TUTOR_MODEL || undefined,
  questionsADay: Number(process.env.QUESTIONS_A_DAY ?? 50),
};

const pool = new pg.Pool({ max: 6, statement_timeout: 15_000 });
pool.on('error', (error) => console.error('database:', error.message));

const db = {
  // With a user id, the work runs as that person under the access rules. Without one, as the server.
  async tx(userId, work) {
    const client = await pool.connect();
    let broken;
    try {
      await client.query('BEGIN');
      if (userId) {
        await client.query("SELECT set_config('request.uid', $1, true)", [userId]);
        await client.query('SET LOCAL ROLE authenticated');
      }
      const result = await work((text, values) => client.query(text, values));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((e) => (broken = e));
      throw error;
    } finally {
      client.release(broken);
    }
  },
};

const server = createApp({ db, settings, site: fileURLToPath(new URL('../dist/', import.meta.url)) });
const port = Number(process.env.PORT ?? 8797);
server.listen(port, '127.0.0.1', () => console.log(`StemPal on 127.0.0.1:${port}`));
process.on('SIGTERM', () => {
  server.close(() => pool.end().then(() => process.exit(0)));
  server.closeIdleConnections();
});
