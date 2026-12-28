import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/brand/Logo';
import { useAuth } from '@/contexts/AuthContext';
import { getInvite, Invite, joinClass, messageOf } from '@/lib/classes';

const big = 'h-12 rounded-xl px-6 text-base';

const JoinClass = () => {
  const { code = '' } = useParams();
  const { user, profile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const query = `class=${encodeURIComponent(code)}`;

  useEffect(() => {
    let current = true;
    setInvite(null);
    setProblem('');
    getInvite(code).then((found) => current && setInvite(found), (error) => current && setProblem(messageOf(error)));
    return () => {
      current = false;
    };
  }, [code]);

  const join = async () => {
    setBusy(true);
    try {
      const joined = await joinClass(code);
      toast.success(`You are in ${joined.name}`);
      navigate('/student');
    } catch (error) {
      toast.error('You have not joined the class', { description: messageOf(error) });
      setBusy(false);
    }
  };

  const switchAccount = async () => {
    await signOut();
    navigate(`/auth?${query}`);
  };

  const ready = !loading && (!user || profile);
  return (
    <main className="flex min-h-svh flex-col px-5 py-5 sm:px-10">
      <Logo />
      <div className="my-auto max-w-2xl py-12" aria-live="polite">
        {problem ? (
          <>
            <h1 className="text-4xl font-bold tracking-tight md:text-6xl">You can’t join with this link</h1>
            <p className="mb-8 mt-5 text-lg text-muted-foreground">{problem}</p>
            <Button asChild className={big}><Link to="/">Go to the start page</Link></Button>
          </>
        ) : invite && ready ? (
          <>
            <h1 className="text-4xl font-bold leading-[1.12] tracking-tight [overflow-wrap:anywhere] md:text-6xl">
              Ready to join <mark className="question-mark">{invite.name}?</mark>
            </h1>
            <p className="mt-5 text-lg">{invite.subject} with {invite.teacher_name}</p>
            {profile?.role === 'teacher' ? (
              <>
                <p className="mb-8 mt-3 text-lg text-muted-foreground">This link is for students, and you are signed in as a teacher.</p>
                <Button asChild className={big}><Link to="/teacher">Go to your classes</Link></Button>
              </>
            ) : (
              <>
                <p className="mb-8 mt-3 text-lg text-muted-foreground">
                  You get the class materials. Your teacher can read the questions you ask Socrates after you join, but not the replies.
                </p>
                {user ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button onClick={join} disabled={busy} className={big}>{busy ? 'Joining…' : 'Join class'}</Button>
                    <p className="text-muted-foreground">
                      as {profile.full_name || profile.email}.{' '}
                      <button type="button" onClick={switchAccount} className="rounded font-medium text-foreground underline underline-offset-4">Not you?</button>
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <Button asChild className={big}><Link to={`/auth?new=student&${query}`}>Create an account</Link></Button>
                    <Button asChild variant="secondary" className={big}><Link to={`/auth?${query}`}>I have an account</Link></Button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <p className="sr-only" role="status">Loading</p>
        )}
      </div>
    </main>
  );
};

export default JoinClass;
