// Passwords, sign-in tokens and accounts.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { CODE_MINUTES } from './email.mjs';
import { Problem } from './http.mjs';

const scrypt = promisify(crypto.scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const HOUR = 3600;
const REFRESH_DAYS = 60;
const CODE_TRIES = 5;
const CODE_WAIT = 60; // seconds before another can be sent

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
  email_confirmed_at: u.email_confirmed_at,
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

// `use` is 'confirm' or 'reset'. A code for one does nothing for the other.
const codeHash = (secret, use, userId, code) => crypto.createHmac('sha256', secret).update(`${use} ${userId} ${code}`).digest('hex');

async function newCode(sql, secret, use, userId) {
  const code = String(crypto.randomInt(1_000_000)).padStart(6, '0');
  await sql(
    `INSERT INTO auth.email_codes (user_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '${CODE_MINUTES} minutes')
     ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0, sent_at = now()`,
    [userId, codeHash(secret, use, userId, code)],
  );
  return code;
}

// Counts the try. Gives back what is wrong, so that the caller can throw it after the count is saved.
async function codeProblem(sql, secret, use, userId, code) {
  const { rows } = await sql('UPDATE auth.email_codes SET tries = tries + 1 WHERE user_id = $1 RETURNING code_hash, tries, expires_at > now() AS fresh', [userId]);
  if (!rows[0]?.fresh || rows[0].tries > CODE_TRIES) return new Problem(400, 'code_expired', 'That code does not work any more. Send a new one.');
  if (!sameSecret(rows[0].code_hash, codeHash(secret, use, userId, String(code ?? '').replace(/\s/g, '')))) return new Problem(400, 'wrong_code', 'That is not the code. Check the newest email from us.');
  await sql('DELETE FROM auth.email_codes WHERE user_id = $1', [userId]);
}

const secondsToWait = async (sql, userId) =>
  (await sql(`SELECT ceil(${CODE_WAIT} - extract(epoch FROM now() - sent_at))::int AS wait FROM auth.email_codes WHERE user_id = $1`, [userId])).rows[0]?.wait ?? 0;

function checkNewPassword(password) {
  if (!isText(password, 200) || password.length < 8) throw new Problem(422, 'weak_password', 'Use a password of 8 characters or more.');
}

// With `mail`, the account waits for the code that is sent, and there is no session yet.
export async function signUp(db, secret, { email, password, data }, { teacher = false, mail } = {}) {
  if (!isText(email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Problem(400, 'validation_failed', 'Enter a real email address.');
  checkNewPassword(password);
  const details = {
    full_name: String(data?.full_name ?? '').slice(0, 200),
    class_number: String(data?.class_number ?? '').slice(0, 200),
    subjects: Array.isArray(data?.subjects) ? data.subjects.slice(0, 5).map((s) => String(s).slice(0, 100)) : [],
  };
  const hash = await hashPassword(password);
  const made = await db.tx(null, async (sql) => {
    // Whoever made an account that was never confirmed may not own the address, so it does not block the one who does.
    await sql('DELETE FROM auth.users WHERE email = $1 AND email_confirmed_at IS NULL', [email.trim().toLowerCase()]);
    // The trigger from the migrations makes the profile (always a student) and saves the subjects.
    const { rows } = await sql(
      'INSERT INTO auth.users (email, password_hash, raw_user_meta_data, email_confirmed_at) VALUES ($1, $2, $3, CASE WHEN $4 THEN NULL ELSE now() END) ON CONFLICT (email) DO NOTHING RETURNING *',
      [email.trim().toLowerCase(), hash, JSON.stringify(details), Boolean(mail)],
    );
    if (!rows[0]) throw new Problem(422, 'user_already_exists', 'That email already has an account.');
    if (teacher) await sql('SELECT public.make_teacher($1)', [rows[0].id]);
    if (mail) return { user: rows[0], code: await newCode(sql, secret, 'confirm', rows[0].id) };
    return { session: await session(sql, rows[0], secret) };
  });
  if (made.session) return made;
  await mail({ to: made.user.email, code: made.code, kind: teacher ? 'teacher' : 'student' });
  return { user: publicUser(made.user), session: null };
}

async function userWithPassword(db, { email, password }) {
  if (!isText(email, 254) || !isText(password, 200)) throw new Problem(400, 'validation_failed', 'Enter your email and password.');
  const { rows } = await db.tx(null, (sql) => sql('SELECT * FROM auth.users WHERE email = $1', [email.trim().toLowerCase()]));
  const good = await passwordMatches(password, rows[0]?.password_hash ?? nobody);
  if (!rows[0] || !good) throw new Problem(400, 'invalid_credentials', 'That email and password do not match.');
  return rows[0];
}

export async function signIn(db, secret, body) {
  const user = await userWithPassword(db, body);
  if (!user.email_confirmed_at) throw new Problem(400, 'email_not_confirmed', 'Confirm your email first.');
  return db.tx(null, (sql) => session(sql, user, secret));
}

// The password is asked for as well as the code. Otherwise a stranger could sign up with someone's
// address and wait for its owner to type in the code.
export async function confirmEmail(db, secret, { code, ...who }) {
  const user = await userWithPassword(db, who);
  const result = await db.tx(null, async (sql) => {
    if (user.email_confirmed_at) return session(sql, user, secret);
    const problem = await codeProblem(sql, secret, 'confirm', user.id, code);
    if (problem) return problem;
    const confirmed = await sql('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1 RETURNING *', [user.id]);
    return session(sql, confirmed.rows[0], secret);
  });
  if (result instanceof Problem) throw result;
  return result;
}

// Says how many seconds to wait before asking for another.
export async function sendCodeAgain(db, secret, mail, body) {
  const user = await userWithPassword(db, body);
  if (user.email_confirmed_at || !mail) throw new Problem(400, 'already_confirmed', 'That email is confirmed. Sign in.');
  const next = await db.tx(null, async (sql) => {
    const wait = await secondsToWait(sql, user.id);
    if (wait > 0) return { wait };
    const { rows: [profile] } = await sql('SELECT role FROM public.profiles WHERE id = $1', [user.id]);
    return { code: await newCode(sql, secret, 'confirm', user.id), kind: profile.role };
  });
  if (!next.code) return { sent: false, wait: next.wait };
  await mail({ to: user.email, code: next.code, kind: next.kind });
  return { sent: true, wait: CODE_WAIT };
}

const findUser = async (sql, email) => (await sql('SELECT * FROM auth.users WHERE email = $1', [String(email ?? '').trim().toLowerCase()])).rows[0];

// The answer is the same whether or not there is such an account.
export async function sendResetCode(db, secret, mail, { email }) {
  if (!mail) throw new Problem(400, 'no_email', 'Passwords cannot be reset by email at the moment.');
  if (!isText(email, 254)) throw new Problem(400, 'validation_failed', 'Enter your email.');
  const next = await db.tx(null, async (sql) => {
    const user = await findUser(sql, email);
    if (!user || (await secondsToWait(sql, user.id)) > 0) return null;
    return { to: user.email, code: await newCode(sql, secret, 'reset', user.id) };
  });
  if (next) await mail({ ...next, kind: 'reset' });
  return { wait: CODE_WAIT };
}

// Signs out everywhere else, in case the old password was in the wrong hands.
export async function resetPassword(db, secret, { email, code, password }) {
  checkNewPassword(password);
  const hash = await hashPassword(password);
  const result = await db.tx(null, async (sql) => {
    const user = await findUser(sql, email);
    if (!user) return new Problem(400, 'wrong_code', 'That is not the code. Check the newest email from us.');
    const problem = await codeProblem(sql, secret, 'reset', user.id, code);
    if (problem) return problem;
    // The code came by email, so it also proves the address.
    const { rows } = await sql('UPDATE auth.users SET password_hash = $2, email_confirmed_at = coalesce(email_confirmed_at, now()) WHERE id = $1 RETURNING *', [user.id, hash]);
    await sql('DELETE FROM auth.refresh_tokens WHERE user_id = $1', [user.id]);
    return session(sql, rows[0], secret);
  });
  if (result instanceof Problem) throw result;
  return result;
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
