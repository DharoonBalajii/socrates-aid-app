// The part of Supabase's table API that the app uses. Every query runs as the signed-in
// person, so the access rules in supabase/migrations decide which rows they get.
import { Problem } from './http.mjs';

const TABLES = {
  profiles: {},
  subjects: {},
  classes: { remove: true },
  class_invites: {},
  class_members: { remove: true },
  class_questions: {},
  class_topics: {},
  student_query_log: {},
  chats: { insert: ['user_id', 'title'], remove: true },
  messages: { insert: ['chat_id', 'user_id', 'role', 'content', 'image_url', 'document_url', 'document_name'] },
  teacher_resources: { insert: ['teacher_id', 'class_id', 'subject', 'title', 'description', 'document_url', 'document_name'], remove: true },
};

const bad = (what) => new Problem(400, 'bad_request', `This server does not support ${what}.`);
const name = (text) => {
  if (!/^[a-z_]{1,40}$/.test(text)) throw bad('that column');
  return `"${text}"`;
};

const columns = (params) => {
  const wanted = params.get('select') ?? '*';
  return wanted === '*' ? '*' : wanted.split(',').map((c) => name(c.trim())).join(', ');
};

function filters(params, values) {
  const conditions = [];
  for (const [key, value] of params) {
    if (['select', 'order', 'limit', 'columns'].includes(key)) continue;
    if (!value.startsWith('eq.')) throw bad('that filter');
    values.push(value.slice(3));
    conditions.push(`${name(key)} = $${values.length}`);
  }
  return conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
}

function select(table, params) {
  const values = [];
  let text = `SELECT ${columns(params)} FROM public."${table}"${filters(params, values)}`;
  if (params.has('order')) {
    const [column, direction = 'asc'] = params.get('order').split('.');
    if (!['asc', 'desc'].includes(direction)) throw bad('that order');
    text += ` ORDER BY ${name(column)} ${direction}`;
  }
  if (params.has('limit')) {
    if (!/^\d{1,4}$/.test(params.get('limit'))) throw bad('that limit');
    text += ` LIMIT ${params.get('limit')}`;
  }
  return [text, values];
}

function insert(table, body, params) {
  const allowed = TABLES[table].insert;
  if (!allowed || Array.isArray(body)) throw bad('adding that');
  const keys = Object.keys(body).filter((key) => body[key] !== undefined);
  if (!keys.length || keys.some((key) => !allowed.includes(key))) throw bad('adding that');
  // Answers are written by the tutor, never by the browser.
  if (table === 'messages' && body.role !== 'user') throw bad('adding that');
  return [
    `INSERT INTO public."${table}" (${keys.map(name).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${columns(params)}`,
    keys.map((key) => body[key]),
  ];
}

function remove(table, params) {
  const values = [];
  const where = filters(params, values);
  if (!TABLES[table].remove || !where) throw bad('deleting that');
  return [`DELETE FROM public."${table}"${where}`, values];
}

export async function tableRequest(db, userId, { method, table, params, body, one }) {
  if (!Object.hasOwn(TABLES, table)) throw new Problem(404, 'not_found', 'Not found.');
  const query = { GET: () => select(table, params), POST: () => insert(table, body, params), DELETE: () => remove(table, params) }[method];
  if (!query) throw new Problem(405, 'not_allowed', 'Not allowed.');
  const [text, values] = query();
  const { rows } = await db.tx(userId, async (sql) => {
    if (table === 'messages' && method === 'POST') {
      const chat = await sql('SELECT 1 FROM public.chats WHERE id = $1', [body.chat_id]);
      if (!chat.rows[0]) throw new Problem(403, 'not_your_chat', 'That chat is not yours.');
    }
    return sql(text, values);
  });
  if (method === 'DELETE') return { status: 204 };
  if (!one) return { status: method === 'POST' ? 201 : 200, body: rows };
  if (rows.length !== 1) throw new Problem(406, 'PGRST116', 'There is not exactly one of those.');
  return { status: method === 'POST' ? 201 : 200, body: rows[0] };
}
