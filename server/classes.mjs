// Classes: a teacher makes one and shares its invite link, students join with it.
import crypto from 'node:crypto';
import { Problem } from './http.mjs';

// No 0, o, 1, l or i: people also type these from a board.
const LETTERS = '23456789abcdefghjkmnpqrstuvwxyz';
const newCode = () => Array.from({ length: 8 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const text = (value, max) => (typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null);

export async function createClass(db, userId, body) {
  const name = text(body.name, 80);
  const subject = text(body.subject, 100);
  if (!name || !subject) throw new Problem(400, 'validation_failed', 'Give the class a name and a subject.');
  return db.tx(null, async (sql) => {
    const teacher = (await sql("SELECT full_name, email FROM public.profiles WHERE id = $1 AND public.has_role(id, 'teacher')", [userId])).rows[0];
    if (!teacher) throw new Problem(403, 'not_a_teacher', 'Only teachers can make a class.');
    const { rows } = await sql(
      'INSERT INTO public.classes (teacher_id, teacher_name, name, subject) VALUES ($1, $2, $3, $4) RETURNING id, name, subject, teacher_name, created_at',
      [userId, teacher.full_name || teacher.email, name, subject],
    );
    await sql('INSERT INTO public.class_invites (class_id, code) VALUES ($1, $2)', [rows[0].id, newCode()]);
    return rows[0];
  });
}

/** Makes a new link. The old one stops working. */
export async function resetInvite(db, userId, { classId }) {
  const { rows } = await db.tx(null, (sql) => sql(
    `UPDATE public.class_invites i SET code = $3 FROM public.classes c
     WHERE c.id = i.class_id AND c.id::text = $1 AND c.teacher_id = $2 RETURNING i.code`,
    [String(classId), userId, newCode()],
  ));
  if (!rows[0]) throw new Problem(404, 'not_found', 'That class is not yours.');
  return rows[0];
}

async function invited(sql, code) {
  const { rows } = await sql(
    'SELECT c.id, c.name, c.subject, c.teacher_name FROM public.class_invites i JOIN public.classes c ON c.id = i.class_id WHERE i.code = $1',
    [String(code ?? '').toLowerCase()],
  );
  if (!rows[0]) throw new Problem(404, 'no_such_invite', 'This invite does not work any more. Ask your teacher for a new link.');
  return rows[0];
}

/** What someone with the link may know before they sign in. */
export async function inviteInfo(db, { code }) {
  const { name, subject, teacher_name } = await db.tx(null, (sql) => invited(sql, code));
  return { name, subject, teacher_name };
}

export const joinClass = (db, userId, { code }) =>
  db.tx(null, async (sql) => {
    const found = await invited(sql, code);
    const student = (await sql("SELECT full_name, email FROM public.profiles WHERE id = $1 AND public.has_role(id, 'student')", [userId])).rows[0];
    if (!student) throw new Problem(403, 'not_a_student', 'This link is for students. You are signed in as a teacher.');
    await sql(
      'INSERT INTO public.class_members (class_id, student_id, student_name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [found.id, userId, student.full_name || student.email],
    );
    return found;
  });
