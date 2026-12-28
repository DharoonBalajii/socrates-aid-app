// Passwords, sign-in tokens and accounts.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Problem } from './http.mjs';

const scrypt = promisify(crypto.scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const HOUR = 3600;
const REFRESH_DAYS = 60;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(password, salt, 32, COST)).toString('base64')}`;
}

async function passwordMatches(password, stored) {
  const [, salt, hash] = stored.split('$');
  return crypto.timingSafeEqual(await scrypt(password, Buffer.from(salt, 'base64'), 32, COST), Buffer.from(hash, 'base64'));
}
// Checked when the email is unknown, so that takes as long as a wrong password.
const nobody = await hashPassword(crypto.randomBytes(16).toString('hex'));

const sha256 = (text) => crypto.createHash('sha256').update(text).digest();
const sameSecret = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const sign = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('base64url');

export function makeToken(userId, secret, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: userId, aud: 'authenticated', role: 'authenticated', iat, exp: iat + HOUR })}`;
  return `${body}.${sign(body, secret)}`;
}

export function readToken(header, secret, now = Date.now()) {
  const [head, claims, signature, extra] = (header ?? '').replace(/^Bearer /, '').split('.');
  if (!signature || extra !== undefined || !sameSecret(signature, sign(`${head}.${claims}`, secret))) return null;
  const { sub, exp } = JSON.parse(Buffer.from(claims, 'base64url').toString());
  return exp > now / 1000 ? sub : null;
}

const publicUser = (u) => ({
  id: u.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: u.email,
  app_metadata: { provider: 'email' },
  user_metadata: u.raw_user_meta_data,
  identities: [],
  created_at: u.created_at,
});

async function session(sql, user, secret) {
  const refresh = crypto.randomBytes(32).toString('base64url');
  await sql(
    `INSERT INTO auth.refresh_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${REFRESH_DAYS} days')`,
    [sha256(refresh).toString('hex'), user.id],
  );
  return {
    access_token: makeToken(user.id, secret),
    token_type: 'bearer',
    expires_in: HOUR,
    expires_at: Math.floor(Date.now() / 1000) + HOUR,
    refresh_token: refresh,
    user: publicUser(user),
  };
}

const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export async function signUp(db, secret, { email, password, data }, { teacher = false } = {}) {
  if (!isText(email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Problem(400, 'validation_failed', 'Enter a real email address.');
  if (!isText(password, 200) || password.length < 8) throw new Problem(422, 'weak_password', 'Use a password of 8 characters or more.');
  const details = {
    full_name: String(data?.full_name ?? '').slice(0, 200),
    class_number: String(data?.class_number ?? '').slice(0, 200),
    subjects: Array.isArray(data?.subjects) ? data.subjects.slice(0, 5).map((s) => String(s).slice(0, 100)) : [],
  };
  const hash = await hashPassword(password);
  return db.tx(null, async (sql) => {
    // The trigger from the migrations makes the profile (always a student) and saves the subjects.
    const { rows } = await sql(
      'INSERT INTO auth.users (email, password_hash, raw_user_meta_data) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING *',
      [email.trim().toLowerCase(), hash, JSON.stringify(details)],
    );
    if (!rows[0]) throw new Problem(422, 'user_already_exists', 'That email already has an account.');
    if (teacher) await sql('SELECT public.make_teacher($1)', [rows[0].id]);
    return session(sql, rows[0], secret);
  });
}

export async function signIn(db, secret, { email, password }) {
  if (!isText(email, 254) || !isText(password, 200)) throw new Problem(400, 'validation_failed', 'Enter your email and password.');
  const { rows } = await db.tx(null, (sql) => sql('SELECT * FROM auth.users WHERE email = $1', [email.trim().toLowerCase()]));
  const good = await passwordMatches(password, rows[0]?.password_hash ?? nobody);
  if (!rows[0] || !good) throw new Problem(400, 'invalid_credentials', 'That email and password do not match.');
  return db.tx(null, (sql) => session(sql, rows[0], secret));
}

export const refresh = (db, secret, { refresh_token: token }) =>
  db.tx(null, async (sql) => {
    const hash = sha256(String(token ?? '')).toString('hex');
    const { rows } = await sql(
      'SELECT u.* FROM auth.refresh_tokens t JOIN auth.users u ON u.id = t.user_id WHERE t.token_hash = $1 AND t.expires_at > now()',
      [hash],
    );
    if (!rows[0]) throw new Problem(400, 'refresh_token_not_found', 'Sign in again.');
    // The old one lasts a minute more, for a browser that lost the answer or has two tabs open.
    await sql("UPDATE auth.refresh_tokens SET expires_at = least(expires_at, now() + interval '1 minute') WHERE token_hash = $1", [hash]);
    await sql('DELETE FROM auth.refresh_tokens WHERE expires_at < now()');
    return session(sql, rows[0], secret);
  });

export async function whoIs(db, userId) {
  const { rows } = await db.tx(null, (sql) => sql('SELECT * FROM auth.users WHERE id = $1', [userId]));
  if (!rows[0]) throw new Problem(401, 'user_not_found', 'Sign in again.');
  return publicUser(rows[0]);
}

export const signOut = (db, userId) => db.tx(null, (sql) => sql('DELETE FROM auth.refresh_tokens WHERE user_id = $1', [userId]));
