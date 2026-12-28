// Asks the tutor, saves the answer, and keeps count of what it used.
import { extractTopics, OPENROUTER, replyOf, tutorRequest, usageOf } from '../supabase/functions/_shared/tutor.ts';
import { Problem } from './http.mjs';

const busy = new Set();

export async function askTutor(db, settings, userId, question) {
  const { message, imageUrl, chatId, documentName } = question;
  if (typeof message !== 'string' || message.length > 20_000) throw new Problem(400, 'bad_request', 'That question is too long.');
  if (!settings.tutorKey) throw new Problem(503, 'not_set_up', 'Socrates is not switched on yet. Try again later.');
  if (busy.has(userId)) throw new Problem(429, 'busy', 'Socrates is still answering your last question.');
  busy.add(userId);
  try {
    return await answer(db, settings, userId, { message, imageUrl, chatId, documentName });
  } finally {
    busy.delete(userId);
  }
}

async function answer(db, settings, userId, { message, imageUrl, chatId, documentName }) {
  const known = await db.tx(null, async (sql) => {
    const chat = (await sql('SELECT title FROM public.chats WHERE id::text = $1 AND user_id = $2', [String(chatId), userId])).rows[0];
    if (!chat) throw new Problem(403, 'not_your_chat', 'That chat is not yours.');
    const used = (await sql("SELECT count(*)::int AS n FROM public.tutor_usage WHERE user_id = $1 AND created_at > now() - interval '1 day'", [userId])).rows[0].n;
    if (used >= settings.questionsADay) throw new Problem(429, 'daily_limit', `You have asked ${settings.questionsADay} questions today. Come back tomorrow.`);
    return {
      chat,
      profile: (await sql('SELECT full_name, email FROM public.profiles WHERE id = $1', [userId])).rows[0],
      history: (await sql('SELECT role, content FROM public.messages WHERE chat_id = $1 AND user_id = $2 ORDER BY created_at', [chatId, userId])).rows,
      subjects: (await sql(
        `SELECT s.name, coalesce(json_agg(json_build_object('title', n.title, 'content', n.content)) FILTER (WHERE n.id IS NOT NULL), '[]') AS subject_notes
         FROM public.subjects s LEFT JOIN public.subject_notes n ON n.subject_id = s.id WHERE s.user_id = $1 GROUP BY s.id`, [userId])).rows,
      resources: (await sql(
        `SELECT r.title, r.subject, r.description, r.document_name FROM public.teacher_resources r
         JOIN public.class_members m ON m.class_id = r.class_id WHERE m.student_id = $1 ORDER BY r.created_at DESC LIMIT 50`, [userId])).rows,
    };
  });

  let data;
  try {
    const res = await fetch(settings.tutorUrl ?? OPENROUTER, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${settings.tutorKey}` },
      body: JSON.stringify(tutorRequest({ message, imageUrl, documentName, ...known }, settings.tutorModel)),
      signal: AbortSignal.timeout(80_000),
    });
    if (!res.ok) throw new Error(`OpenRouter answered ${res.status}: ${(await res.text()).slice(0, 500)}`);
    data = await res.json();
    // A provider can fail after OpenRouter has already said 200.
    if (data.error) throw new Error(`OpenRouter: ${JSON.stringify(data.error).slice(0, 500)}`);
  } catch (error) {
    console.error('tutor:', error.message);
    throw new Problem(502, 'tutor_unavailable', 'Socrates could not answer just now. Try again in a minute.');
  }

  // Recorded first: it is billed whatever happens next.
  const usage = usageOf(data);
  if (usage) {
    const keys = Object.keys(usage);
    await db.tx(null, (sql) => sql(
      `INSERT INTO public.tutor_usage (user_id, chat_id, ${keys.join(', ')}) VALUES ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(', ')})`,
      [userId, chatId, ...Object.values(usage)],
    )).catch((error) => console.error('could not record token usage:', error.message));
  } else {
    console.error('OpenRouter sent no token counts');
  }

  const response = replyOf(data);
  if (!response) throw new Problem(502, 'no_answer', 'Socrates could not answer that one. Try asking it another way.');

  await db.tx(null, async (sql) => {
    await sql("INSERT INTO public.messages (chat_id, user_id, role, content) VALUES ($1, $2, 'assistant', $3)", [chatId, userId, response]);
    const title = known.chat.title === 'New Chat' && message ? message.slice(0, 50) + (message.length > 50 ? '...' : '') : known.chat.title;
    await sql('UPDATE public.chats SET title = $2 WHERE id = $1', [chatId, title]);
    for (const topic of extractTopics(`${message} ${response}`)) {
      await sql('INSERT INTO public.student_query_log (student_id, student_name, topic, question) VALUES ($1, $2, $3, $4)',
        [userId, known.profile?.full_name || known.profile?.email || 'Unknown Student', topic, message.slice(0, 200)]);
    }
  });
  return { response };
}
