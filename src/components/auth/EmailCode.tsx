import { FormEvent, useEffect, useRef, useState } from 'react';
import { CodeField } from '@/components/auth/CodeField';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useCountdown } from '@/hooks/useCountdown';

const LENGTH = 6;

interface Props {
  email: string;
  password: string;
  /** Whether a code was sent a moment ago. Someone who comes back later needs a new one. */
  justSent: boolean;
  onBack: () => void;
}

/** Asks for the code that was emailed. Signing in follows by itself when it is right. */
export const EmailCode = ({ email, password, justSent, onBack }: Props) => {
  const { confirmEmail, sendCode } = useAuth();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [wait, setWait] = useCountdown(justSent ? 60 : 0);
  const askedFor = useRef(justSent);
  const input = useRef<HTMLInputElement>(null);

  const send = async () => {
    setProblem('');
    setNote('');
    setSending(true);
    const result = await sendCode(email, password);
    setSending(false);
    if (result.error) return setProblem(result.error);
    setWait(result.wait);
    setNote(result.sent ? 'We sent a new code. Older ones no longer work.' : 'A code was sent less than a minute ago.');
    // A code typed meanwhile stays, unless this one replaced it.
    if (result.sent) setCode('');
    input.current?.focus();
  };

  useEffect(() => {
    if (askedFor.current) return;
    askedFor.current = true;
    send();
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async (typed: string) => {
    setProblem('');
    setNote('');
    setBusy(true);
    const { error } = await confirmEmail(email, password, typed);
    setBusy(false);
    if (error) {
      setProblem(error);
      setCode('');
      input.current?.focus();
    }
  };

  const change = (digits: string) => {
    setCode(digits);
    if (digits.length === LENGTH && !busy) confirm(digits);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.length === LENGTH) return void confirm(code);
    setProblem('Enter all six digits.');
    input.current?.focus();
  };

  return (
    <div>
      <h1 className="text-4xl font-bold tracking-tight">Check your email</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
        We sent a six-digit code to <strong className="font-semibold text-foreground [overflow-wrap:anywhere]">{email}</strong>. It works for 10 minutes.
      </p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <CodeField ref={input} value={code} onChange={change} problem={problem} note={note} />
        <Button type="submit" aria-disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold">
          {busy ? 'One moment…' : 'Confirm email'}
        </Button>
      </form>
      <p className="mt-6 leading-relaxed text-muted-foreground">
        Nothing there? Look in spam for an email from StemPal. Marking it “Not spam” helps the next one reach your inbox.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={send} disabled={busy || sending || wait > 0} className="h-11 rounded-xl px-4 tabular-nums">
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack} className="h-11 rounded-xl px-4">Use a different email</Button>
      </div>
    </div>
  );
};
