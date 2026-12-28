import { supabase } from '@/lib/supabase';
import { functionError } from '@/lib/functionError';

export interface ClassRoom {
  id: string;
  name: string;
  subject: string;
  teacher_name: string;
  created_at: string;
}

export type Invite = Pick<ClassRoom, 'name' | 'subject' | 'teacher_name'>;

async function call<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw new Error(await functionError(error));
  return data as T;
}

export const createClass = (name: string, subject: string) => call<ClassRoom>('create-class', { name, subject });
export const resetInvite = (classId: string) => call<{ code: string }>('reset-invite', { classId });
export const getInvite = (code: string) => call<Invite>('invite-info', { code });
export const joinClass = (code: string) => call<ClassRoom>('join-class', { code });

export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`;
/** Easier to read out and copy from a board. */
export const spacedCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;
/** Takes a whole link or just the code. */
export const codeFrom = (typed: string) => (typed.split('/join/').pop() ?? '').split(/[?#]/)[0].replace(/[\s-]/g, '').toLowerCase();

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Try again.');
