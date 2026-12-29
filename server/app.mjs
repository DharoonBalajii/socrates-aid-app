// StemPal's server: the website, sign-in, the tables and the tutor.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as auth from './auth.mjs';
import * as classes from './classes.mjs';
import { mailer } from './email.mjs';
import { limiter, Problem, readJson } from './http.mjs';
import { tableRequest } from './tables.mjs';
import { askTutor } from './tutor.mjs';

const MB = 1024 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

// Everything in the built site, by address. Nothing else can be asked for.
function siteFiles(folder) {
  const files = new Map();
  for (const entry of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    files.set('/' + path.relative(folder, file).split(path.sep).join('/'), { body: fs.readFileSync(file), type: TYPES[path.extname(file)] ?? 'application/octet-stream' });
  }
  return files;
}

// The part of a video a player asks for. Safari plays nothing without this.
// null: send all of it. undefined: there is no such part.
function partOf(range, size) {
  const [, from, to] = range?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!from && !to) return null;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (from && to && Number(to) < start) return null; // makes no sense, so it is ignored
  return start < size ? { start, end } : undefined;
}

export function createApp({ db, settings, site }) {
  const files = siteFiles(site);
  const mail = mailer(settings); // without a Resend key, accounts work without a code
  const limits = {
    signUp: limiter(60, 3600), // a whole class can share one address
    signInAddress: limiter(100, 900),
    signInEmail: limiter(10, 900),
    codeAddress: limiter(300, 900),
    codeEmail: limiter(15, 900),
    mailTo: limiter(6, 3600), // nobody's inbox gets flooded
    resetTo: limiter(10, 86_400), // with 5 tries for each code, a stranger gets 50 guesses a day out of a million
    invite: limiter(300, 900), // slow enough that codes cannot be guessed
    write: limiter(40, 60),
  };

  async function handle(req, url) {
    // Cloudflare's tunnel is the only way in from outside, and it sets this.
    const address = req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress;
    const user = () => {
      const id = auth.readToken(req.headers.authorization, settings.tokenSecret);
      if (!id) throw new Problem(401, 'bad_jwt', 'Sign in again.');
      return id;
    };
    const route = `${req.method} ${url.pathname}`;
    const nameOf = (body) => String(body.email).trim().toLowerCase();
    const mailLimit = (body) => mail && limits.mailTo(nameOf(body));

    if (route === 'GET /health') {
      await db.tx(null, (sql) => sql('SELECT 1'));
      return { status: 200, body: { status: 'ok' } };
    }
    if (route === 'POST /auth/v1/signup') {
      limits.signUp(address);
      const body = await readJson(req, 20_000);
      mailLimit(body);
      const { user: waiting, session } = await auth.signUp(db, settings.tokenSecret, body, { mail });
      return { status: 200, body: session ?? waiting };
    }
    if (route === 'POST /auth/v1/token') {
      const body = await readJson(req, 20_000);
      if (url.searchParams.get('grant_type') === 'refresh_token') return { status: 200, body: await auth.refresh(db, settings.tokenSecret, body) };
      limits.signInAddress(address);
      limits.signInEmail(`${address} ${nameOf(body)}`);
      return { status: 200, body: await auth.signIn(db, settings.tokenSecret, body) };
    }
    if (route === 'GET /auth/v1/user') return { status: 200, body: await auth.whoIs(db, user()) };
    if (route === 'POST /auth/v1/logout') {
      await auth.signOut(db, user());
      return { status: 204 };
    }
    if (route === 'POST /functions/v1/teacher-signup') {
      const body = await readJson(req, 20_000);
      limits.signUp(address);
      mailLimit(body);
      const data = { full_name: body.fullName, class_number: body.classNumber, subjects: body.subjects };
      return { status: 200, body: { session: (await auth.signUp(db, settings.tokenSecret, { ...body, data }, { teacher: true, mail })).session } };
    }
    if (route === 'POST /functions/v1/confirm-email' || route === 'POST /functions/v1/send-code') {
      const body = await readJson(req, 20_000);
      limits.codeAddress(address);
      limits.codeEmail(`${address} ${nameOf(body)}`);
      if (route.endsWith('confirm-email')) return { status: 200, body: { session: await auth.confirmEmail(db, settings.tokenSecret, body) } };
      return { status: 200, body: await auth.sendCodeAgain(db, settings.tokenSecret, mail, body) };
    }
    if (route === 'POST /functions/v1/invite-info') {
      limits.invite(address);
      return { status: 200, body: await classes.inviteInfo(db, await readJson(req, 20_000)) };
    }
    if (route === 'POST /functions/v1/forgot-password') {
      const body = await readJson(req, 20_000);
      limits.codeAddress(address);
      mailLimit(body);
      limits.resetTo(nameOf(body));
      return { status: 200, body: await auth.sendResetCode(db, settings.tokenSecret, mail, body) };
    }
    if (route === 'POST /functions/v1/reset-password') {
      const body = await readJson(req, 20_000);
      limits.codeAddress(address);
      limits.codeEmail(`${address} ${nameOf(body)}`);
      return { status: 200, body: { session: await auth.resetPassword(db, settings.tokenSecret, body) } };
    }
    const classAction = { 'create-class': classes.createClass, 'reset-invite': classes.resetInvite, 'join-class': classes.joinClass };
    const action = url.pathname.match(/^\/functions\/v1\/([a-z-]+)$/)?.[1];
    if (req.method === 'POST' && Object.hasOwn(classAction, action ?? '')) {
      const id = user();
      limits.write(id);
      limits.invite(address);
      return { status: 200, body: await classAction[action](db, id, await readJson(req, 20_000)) };
    }
    if (route === 'POST /functions/v1/socrates-chat') {
      const id = user();
      limits.write(id);
      return { status: 200, body: await askTutor(db, settings, id, await readJson(req, 25 * MB)) };
    }
    const table = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/)?.[1];
    if (table) {
      const id = user();
      if (req.method !== 'GET') limits.write(id);
      return tableRequest(db, id, {
        method: req.method,
        table,
        params: url.searchParams,
        body: req.method === 'POST' ? await readJson(req, 25 * MB) : undefined,
        one: (req.headers.accept ?? '').includes('vnd.pgrst.object'),
      });
    }
    if (/^\/(auth|rest|functions|realtime)\//.test(url.pathname)) throw new Problem(404, 'not_found', 'Not found.');
    return null;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://server');
    try {
      // Cloudflare says how the visitor connected. Passwords must not travel over plain http.
      if (req.headers['x-forwarded-proto'] === 'http') {
        res.writeHead(308, { ...SAFE, location: `https://${req.headers.host}${url.pathname}${url.search}` });
        return res.end();
      }
      const answer = await handle(req, url);
      if (answer) {
        res.writeHead(answer.status, { ...SAFE, 'cache-control': 'no-store', 'content-type': 'application/json' });
        return res.end(answer.body === undefined ? undefined : JSON.stringify(answer.body));
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new Problem(405, 'not_allowed', 'Not allowed.');
      const file = files.get(url.pathname);
      // A page's address (no dot in it) gets the app, which shows the right page.
      if (!file && url.pathname.includes('.')) throw new Problem(404, 'not_found', 'Not found.');
      const { body, type } = file ?? files.get('/index.html');
      const headers = { ...SAFE, 'content-type': type, 'cache-control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache, no-transform' }; // no-transform: Cloudflare must not add its analytics script
      let [status, sent] = [200, body];
      if (type.startsWith('video/')) {
        headers['accept-ranges'] = 'bytes';
        const part = req.method === 'GET' && !req.headers['if-range'] ? partOf(req.headers.range, body.length) : null;
        if (part === undefined) {
          res.writeHead(416, { ...SAFE, 'cache-control': 'no-store', 'content-range': `bytes */${body.length}` });
          return res.end();
        }
        if (part) {
          [status, sent] = [206, body.subarray(part.start, part.end + 1)];
          headers['content-range'] = `bytes ${part.start}-${part.end}/${body.length}`;
        }
      }
      res.writeHead(status, { ...headers, 'content-length': sent.length });
      res.end(req.method === 'HEAD' ? undefined : sent);
    } catch (error) {
      let problem = error;
      if (!(error instanceof Problem)) {
        // 22/23/42501: the database refused what was sent. Anything else is our fault.
        const refused = /^(22|23|42501)/.test(error.code ?? '');
        if (!refused) console.error(req.method, url.pathname, error);
        problem = refused ? new Problem(error.code === '42501' ? 403 : 400, error.code, 'That was not allowed.') : new Problem(500, 'server_error', 'Something went wrong. Try again.');
      }
      if (res.headersSent) return res.destroy();
      res.writeHead(problem.status, { ...SAFE, 'cache-control': 'no-store', 'content-type': 'application/json', ...(problem.status === 413 ? { connection: 'close' } : {}) });
      // Sign-in reads msg, the tables read message, the functions read error.
      res.end(JSON.stringify({ code: problem.code, error_code: problem.code, msg: problem.message, message: problem.message, error: problem.message }));
    }
  });
  server.requestTimeout = 120_000;
  return server;
}
