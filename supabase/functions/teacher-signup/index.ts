// Creates a teacher account. The teacher key is checked here, on the server, and
// never reaches the browser's code.
//
// Set the key once, 16 characters or more:
//   supabase secrets set TEACHER_SIGNUP_KEY=...
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const MIN_KEY_LENGTH = 16;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

// Comparing digests takes the same time however much of the key is right.
async function sameKey(given: string, expected: string): Promise<boolean> {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });

  try {
    const expected = Deno.env.get('TEACHER_SIGNUP_KEY') ?? '';
    if (expected.length < MIN_KEY_LENGTH) {
      console.error(`TEACHER_SIGNUP_KEY is missing or shorter than ${MIN_KEY_LENGTH} characters`);
      return reply(503, { error: 'Teacher sign-up is not open yet. Ask your administrator.' });
    }

    const body = await req.json().catch(() => null);
    const { teacherKey, email, password, fullName, classNumber, subjects, redirectTo } = body ?? {};

    if (!isText(teacherKey, 200) || !(await sameKey(teacherKey, expected))) {
      return reply(403, { error: 'That teacher key is not right. Ask your administrator for the current key.' });
    }
    if (!isText(email, 320) || !isText(password, 200) || !isText(fullName, 200) || !isText(classNumber, 200)) {
      return reply(400, { error: 'Add your name, classes, email and password.' });
    }

    const url = Deno.env.get('SUPABASE_URL') ?? '';
    const options = { auth: { persistSession: false, autoRefreshToken: false } };

    // The ordinary sign-up, so the confirmation email and password rules still apply.
    // The database makes this account a student.
    const { data, error } = await createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', options).auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: typeof redirectTo === 'string' ? redirectTo : undefined,
        data: { full_name: fullName, class_number: classNumber, subjects },
      },
    });
    if (error) return reply(400, { error: error.message });
    // For an email that is already in use, Supabase answers with a made-up user that has no identities.
    if (!data.user || data.user.identities?.length === 0) {
      return reply(409, { error: 'That email already has an account.' });
    }

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', options);
    const { error: roleError } = await admin.rpc('make_teacher', { _user_id: data.user.id });
    if (roleError) {
      console.error('make_teacher failed:', roleError);
      return reply(500, { error: 'Your account was created as a student account. Ask your administrator to make it a teacher account.' });
    }

    return reply(200, { session: data.session });
  } catch (error) {
    console.error('Error in teacher-signup:', error);
    return reply(500, { error: 'Your account was not created. Try again.' });
  }
});
