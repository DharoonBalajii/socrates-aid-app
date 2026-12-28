import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { EmailCode } from '@/components/auth/EmailCode';
import { ForgotPassword } from '@/components/auth/ForgotPassword';
import { Logo } from '@/components/brand/Logo';
import { StudentMessage, TutorMessage } from '@/components/chat/Messages';
import { getInvite, Invite } from '@/lib/classes';
import { MAX_STUDENT_SUBJECTS, SUBJECTS } from '@/lib/subjects';
import { cn } from '@/lib/utils';

const ROLES = [
  { value: 'student', title: 'Student', detail: 'I want help with problems' },
  { value: 'teacher', title: 'Teacher', detail: 'I want to see what my class asks' },
] as const;

const inputClass = 'h-12 rounded-xl bg-card text-base md:text-base';
const submitClass = 'h-12 w-full rounded-xl text-base font-semibold';

const Auth = () => {
  const [searchParams] = useSearchParams();
  const startAs = searchParams.get('new');
  // Set when someone comes here from a class invite. They go back to it afterwards.
  const inviteCode = searchParams.get('class');
  const afterwards = inviteCode ? `/join/${encodeURIComponent(inviteCode)}` : '/';
  const [invite, setInvite] = useState<Invite | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [classNumber, setClassNumber] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [role, setRole] = useState<'student' | 'teacher'>(startAs === 'teacher' ? 'teacher' : 'student');
  const [isSignUp, setIsSignUp] = useState(startAs !== null);
  const [isBusy, setIsBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [forgot, setForgot] = useState(false);
  const { signUp, signIn, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate(afterwards);
    }
  }, [user, navigate, afterwards]);

  useEffect(() => {
    if (!inviteCode) return;
    getInvite(inviteCode).then(
      (found) => {
        setInvite(found);
        setRole('student');
        setClassNumber(found.name);
        if (SUBJECTS.includes(found.subject)) setSelectedSubjects((prev) => (prev.length ? prev : [found.subject]));
      },
      () => {}, // The invite page says what is wrong with the link.
    );
  }, [inviteCode]);

  const changeRole = (next: 'student' | 'teacher') => {
    setRole(next);
    // A teacher has one subject.
    if (next === 'teacher') setSelectedSubjects((prev) => prev.slice(0, 1));
  };

  const toggleSubject = (subject: string) => {
    if (role === 'teacher') {
      setSelectedSubjects([subject]);
    } else {
      setSelectedSubjects((prev) =>
        prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject],
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast({
        title: 'Something is missing',
        description: 'Enter your email and password.',
        variant: 'destructive',
      });
      return;
    }

    if (isSignUp && (!fullName || !classNumber || selectedSubjects.length === 0)) {
      toast({
        title: 'Something is missing',
        description: 'Add your name, your class and at least one subject.',
        variant: 'destructive',
      });
      return;
    }

    setIsBusy(true);
    const { error, needsCode } = isSignUp
      ? await signUp(email, password, role, fullName, classNumber, selectedSubjects)
      : await signIn(email, password);
    setIsBusy(false);

    if (needsCode) {
      setNeedsCode(true);
    } else if (error) {
      toast({
        title: isSignUp ? 'Your account was not created' : 'You are not signed in',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      if (isSignUp) {
        toast({ title: 'Account created' });
      } else {
        navigate(afterwards);
      }
    }
  };

  const subjectsFull = role === 'student' && selectedSubjects.length >= MAX_STUDENT_SUBJECTS;

  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.05fr]">
      <main className="flex flex-col px-5 py-5 sm:px-10">
        <Link to="/" className="self-start rounded-lg" aria-label="StemPal home">
          <Logo />
        </Link>

        <div className="mx-auto w-full max-w-md py-12 lg:my-auto">
          {needsCode ? <EmailCode email={email.trim()} password={password} justSent={isSignUp} onBack={() => setNeedsCode(false)} /> : forgot ? <ForgotPassword email={email} onBack={() => setForgot(false)} /> : <Tabs value={isSignUp ? 'signup' : 'signin'} onValueChange={(v) => setIsSignUp(v === 'signup')}>
            <h1 className="text-4xl font-bold tracking-tight">{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
            {invite && <p className="mt-3 text-lg text-muted-foreground">Next, you join {invite.name} with {invite.teacher_name}.</p>}
            <TabsList className="mb-8 mt-6 grid h-12 w-full grid-cols-2 rounded-xl bg-secondary p-1">
              <TabsTrigger value="signin" className="h-full rounded-lg text-base data-[state=active]:bg-card">Sign in</TabsTrigger>
              <TabsTrigger value="signup" className="h-full rounded-lg text-base data-[state=active]:bg-card">Sign up</TabsTrigger>
            </TabsList>

            <TabsContent value="signin">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
                </div>
                <Button type="submit" disabled={isBusy} className={submitClass}>Sign in</Button>
                <button type="button" onClick={() => setForgot(true)} className="rounded font-medium underline underline-offset-4">Forgot your password?</button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSubmit} className="space-y-6">
                {!invite && <fieldset>
                  <legend className="mb-2 text-sm font-medium">I am a</legend>
                  <div className="grid grid-cols-2 gap-3">
                    {ROLES.map((r) => (
                      <label
                        key={r.value}
                        className={cn(
                          'cursor-pointer rounded-xl border-2 bg-card p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
                          role === r.value ? 'border-primary' : 'border-transparent hover:border-input',
                        )}
                      >
                        <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => changeRole(r.value)} className="sr-only" />
                        <span className="flex items-center justify-between font-semibold">
                          {r.title}
                          {role === r.value && <Check className="h-4 w-4" />}
                        </span>
                        <span className="mt-1 block text-sm leading-snug text-muted-foreground">{r.detail}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>}

                <div className={cn('grid gap-5', !invite && 'sm:grid-cols-[1.4fr_1fr]')}>
                  <div className="space-y-2">
                    <Label htmlFor="full-name">Full name</Label>
                    <Input id="full-name" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
                  </div>
                  {!invite && <div className="space-y-2">
                    <Label htmlFor="class-number">{role === 'teacher' ? 'Classes' : 'Class'}</Label>
                    <Input
                      id="class-number"
                      placeholder={role === 'teacher' ? '10A, 10B' : '10A'}
                      value={classNumber}
                      onChange={(e) => setClassNumber(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>}
                </div>

                <fieldset>
                  <legend className="mb-2 text-sm font-medium">
                    {role === 'student' ? `Your subjects, up to ${MAX_STUDENT_SUBJECTS}` : 'The subject you teach'}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {SUBJECTS.map((subject) => {
                      const selected = selectedSubjects.includes(subject);
                      return (
                        <button
                          key={subject}
                          type="button"
                          aria-pressed={selected}
                          disabled={!selected && subjectsFull}
                          onClick={() => toggleSubject(subject)}
                          className={cn(
                            'rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-45',
                            selected ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-input/60',
                          )}
                        >
                          {subject}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input id="signup-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input id="signup-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} required />
                </div>
                <Button type="submit" disabled={isBusy} className={submitClass}>Create account</Button>
              </form>
            </TabsContent>
          </Tabs>}
        </div>
      </main>

      <aside className="hidden bg-board lg:block" aria-hidden="true">
        <div className="sticky top-0 flex h-svh items-center justify-center p-12">
          <div className="w-full max-w-lg space-y-7 rounded-3xl bg-card p-8 shadow-[0_30px_60px_-20px_hsl(160_60%_5%/0.55)]">
            <StudentMessage>Why does a binary search need a sorted list?</StudentMessage>
            <TutorMessage
              content={'Say you look at the middle item and it is **40**. You want **25**.\n\nIf the list is not sorted, which half can you throw away?'}
              fresh
            />
          </div>
        </div>
      </aside>
    </div>
  );
};

export default Auth;
