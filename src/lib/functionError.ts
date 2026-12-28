import { FunctionsHttpError } from '@supabase/supabase-js';

// What the server said went wrong, in words for the person using the app.
export async function functionError(error: unknown): Promise<string> {
  const reason = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
  return reason?.error ?? 'We could not reach the server. Try again.';
}
