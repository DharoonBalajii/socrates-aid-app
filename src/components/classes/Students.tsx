import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Share2, UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Confirm } from '@/components/classes/Confirm';
import { ClassRoom, inviteLink, messageOf, resetInvite, spacedCode } from '@/lib/classes';
import { supabase } from '@/lib/supabase';
import { timeAgoInline } from '@/lib/time';

interface Member {
  student_id: string;
  student_name: string;
  joined_at: string;
}

const Invite = ({ room, code, onCode }: { room: ClassRoom; code: string; onCode: (code: string) => void }) => {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      toast.error('The link was not copied. Select it and copy it yourself.');
    }
  };

  const share = () =>
    navigator.share({ title: room.name, text: `Join ${room.name} on StemPal`, url: link }).catch((error) => {
      if (error.name !== 'AbortError') toast.error('Sharing did not work. Copy the link instead.');
    });

  const replace = async () => {
    try {
      onCode((await resetInvite(room.id)).code);
      toast.success('New link made. The old one no longer works.');
    } catch (error) {
      toast.error('The link was not changed', { description: messageOf(error) });
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5 sm:p-7">
      <h2 className="text-2xl font-bold tracking-tight">Invite your students</h2>
      <p className="mt-1.5 text-muted-foreground">Send them this link. They sign up or sign in, and they are in your class.</p>
      <p className="mt-5 select-all break-all rounded-xl bg-muted px-4 py-3 font-medium" data-invite-link>{link}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={copy} className="h-11 rounded-xl px-5 text-base" aria-live="polite">
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        {'share' in navigator && (
          <Button onClick={share} variant="secondary" className="h-11 rounded-xl px-5 text-base"><Share2 />Share</Button>
        )}
      </div>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t pt-5">
        <p className="text-muted-foreground">
          In the classroom, they can type this code instead:
          <span className="mt-1 block text-3xl font-bold tabular-nums tracking-wide text-foreground">{spacedCode(code)}</span>
        </p>
        <Confirm
          trigger={<Button variant="ghost" className="-ml-4 text-muted-foreground sm:-mr-3 sm:ml-0">Make a new link</Button>}
          title="Make a new link?"
          description="The link and code you have shared stop working. Students already in the class stay in it."
          cancel="Keep this one"
          action="Make a new link"
          onConfirm={replace}
        />
      </div>
    </section>
  );
};

export const Students = ({ room, onDeleted }: { room: ClassRoom; onDeleted: () => void }) => {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    const { data, error } = await supabase.from('class_members').select('*').eq('class_id', room.id).order('joined_at', { ascending: false });
    if (error) toast.error('The student list did not load', { description: error.message });
    else setMembers(data);
  }, [room.id]);

  useEffect(() => {
    loadMembers();
    supabase.from('class_invites').select('code').eq('class_id', room.id).single().then(({ data, error }) => {
      if (error) toast.error('The invite link did not load', { description: error.message });
      else setCode(data.code);
    });
    // Students join while this is open, so look again when the teacher comes back to it.
    window.addEventListener('focus', loadMembers);
    return () => window.removeEventListener('focus', loadMembers);
  }, [room.id, loadMembers]);

  const remove = async (member: Member) => {
    const { error } = await supabase.from('class_members').delete().eq('class_id', room.id).eq('student_id', member.student_id);
    if (error) toast.error(`${member.student_name} was not removed. Try again.`);
    else toast.success(`${member.student_name} is no longer in the class`);
    loadMembers();
  };

  const removeClass = async () => {
    const { error } = await supabase.from('classes').delete().eq('id', room.id);
    if (error) {
      toast.error('The class was not deleted. Try again.');
      return;
    }
    toast.success(`${room.name} deleted`);
    onDeleted();
  };

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{room.name}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{room.subject}</p>
      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        {code ? <Invite room={room} code={code} onCode={setCode} /> : <div />}
        {members && (
          <section>
            <h2 className="text-xl font-bold">{members.length === 1 ? '1 student' : `${members.length} students`}</h2>
            {members.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-muted px-6 py-10 text-center text-muted-foreground">Nobody has joined yet. Names show up here as students use your link.</p>
            ) : (
              <ul className="mt-2 divide-y">
                {members.map((m) => (
                  <li key={m.student_id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{m.student_name}</p>
                      <p className="text-sm text-muted-foreground">Joined {timeAgoInline(m.joined_at)}</p>
                    </div>
                    <Confirm
                      trigger={
                        <Button variant="ghost" size="icon" aria-label={`Remove ${m.student_name}`} title="Remove from class" className="text-muted-foreground hover:text-destructive">
                          <UserMinus />
                        </Button>
                      }
                      title={`Remove ${m.student_name}?`}
                      description="They lose the class materials, and you no longer see their questions. They can join again with the link, so make a new one to keep them out."
                      cancel="Keep them"
                      action="Remove student"
                      onConfirm={() => remove(m)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      <div className="mt-14 border-t pt-6">
        <Confirm
          trigger={<Button variant="ghost" className="-ml-4 text-destructive hover:text-destructive">Delete this class</Button>}
          title={`Delete ${room.name}?`}
          description="Its materials are deleted, its link stops working and its students are no longer in a class with you. This can’t be undone."
          cancel="Keep it"
          action="Delete class"
          onConfirm={removeClass}
        />
      </div>
    </>
  );
};
