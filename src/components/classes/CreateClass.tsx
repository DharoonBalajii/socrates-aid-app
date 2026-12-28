import { FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ClassRoom, createClass, messageOf } from '@/lib/classes';
import { SUBJECTS } from '@/lib/subjects';

interface CreateClassProps {
  usualSubject?: string;
  onCreated: (created: ClassRoom) => void;
}

export const CreateClass = ({ usualSubject = '', onCreated }: CreateClassProps) => {
  const [name, setName] = useState('');
  const [subject, setSubject] = useState(usualSubject);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subject) {
      toast.error('Give the class a name and a subject');
      return;
    }
    setBusy(true);
    try {
      onCreated(await createClass(name, subject));
    } catch (error) {
      toast.error('The class was not created', { description: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="class-name">Class name</Label>
        <Input id="class-name" value={name} maxLength={80} placeholder="10A Maths" onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl bg-card text-base md:text-base" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="class-subject">Subject</Label>
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger id="class-subject" className="h-12 rounded-xl bg-card text-base"><SelectValue placeholder="Choose a subject" /></SelectTrigger>
          <SelectContent>
            {SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold">
        {busy ? 'Creating…' : 'Create class'}
      </Button>
    </form>
  );
};
