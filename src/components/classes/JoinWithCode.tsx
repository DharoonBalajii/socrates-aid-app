import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { codeFrom } from '@/lib/classes';

export const JoinWithCode = () => {
  const [typed, setTyped] = useState('');
  const navigate = useNavigate();
  const code = codeFrom(typed);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code) navigate(`/join/${encodeURIComponent(code)}`);
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-2">
      <Label htmlFor="join-code">Class code or link from your teacher</Label>
      <div className="flex gap-2">
        <Input id="join-code" value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setTyped(e.target.value)} className="h-11 rounded-xl bg-card md:text-base" />
        <Button type="submit" disabled={!code} className="h-11 rounded-xl px-5 text-base">Continue</Button>
      </div>
    </form>
  );
};
