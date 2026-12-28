import { FormEvent, useRef, useState } from 'react';
import { CodeField } from '@/components/auth/CodeField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useCountdown } from '@/hooks/useCountdown';

const inputClass = 'h-12 rounded-xl bg-card text-base md:text-base';
const submitClass = 'h-12 w-full rounded-xl text-base font-semibold';

/** Emails a code, then takes it with a new password. Signing in follows by itself. */
export const ForgotPassword = ({ email: typed, onBack }: { email: string; onBack: () => void }) => {
  const { sendResetCode, resetPassword } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState(typed);
  const [asked, setAsked] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useCountdown(0);
  const codeInput = useRef<HTMLInputElement>(null);

  const send = async () => {
    setProblem('');
    setNote('');
    setBusy(true);
    const result = await sendResetCode(email.trim());
    setBusy(false);
    if (result.error) return setProblem(result.error);
    if (asked) setNote('We sent a new code. Older ones no longer work.');
    setCode('');
    setAsked(true);
    setWait(result.wait);
    codeInput.current?.focus();
  };

  const ask = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) send();
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNote('');
    if (code.length < 6) {
      setProblem('Enter all six digits.');
      codeInput.current?.focus();
      return;
    }
    setProblem('');
    setBusy(true);
    const { error } = await resetPassword(email.trim(), code, password);
    setBusy(false);
    if (error) setProblem(error);
    else toast({ title: 'Password changed' });
  };

  if (!asked) {
    return (
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Reset your password</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">We email you a code, and then you choose a new one.</p>
        <form onSubmit={ask} className="mt-8 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="reset-email">Email</Label>
            <Input id="reset-email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            <p role="alert" className="text-sm font-medium text-destructive empty:hidden">{problem}</p>
          </div>
          <Button type="submit" aria-disabled={busy} className={submitClass}>{busy ? 'One moment…' : 'Email me a code'}</Button>
        </form>
        <Button type="button" variant="ghost" onClick={onBack} className="mt-4 h-11 rounded-xl px-4">Back to sign in</Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-4xl font-bold tracking-tight">Choose a new password</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
        If <strong className="font-semibold text-foreground [overflow-wrap:anywhere]">{email.trim()}</strong> has an account, a six-digit code is on its way there. It works for 10 minutes.
      </p>
      <form onSubmit={save} className="mt-8 space-y-5">
        <CodeField ref={codeInput} value={code} onChange={setCode} problem={problem} note={note} />
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          <p className="text-sm text-muted-foreground">8 characters or more.</p>
        </div>
        <Button type="submit" aria-disabled={busy} className={submitClass}>{busy ? 'One moment…' : 'Save new password'}</Button>
      </form>
      <p className="mt-6 leading-relaxed text-muted-foreground">
        Nothing there? Look in spam for an email from StemPal, and check that the address above is right.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={send} disabled={busy || wait > 0} className="h-11 rounded-xl px-4 tabular-nums">
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack} className="h-11 rounded-xl px-4">Back to sign in</Button>
      </div>
    </div>
  );
};
