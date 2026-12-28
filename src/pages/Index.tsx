import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Logo, LogoMark } from '@/components/brand/Logo';
import { Film } from '@/components/landing/Film';
import { TryIt } from '@/components/landing/TryIt';
import { Topic, TopicBars } from '@/components/TopicBars';
import { SUBJECTS } from '@/lib/subjects';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const EXAMPLE_CLASS: Topic[] = [
  { id: '1', topic: 'Integrals', question_summary: 'How do I choose u and dv?', student_count: 23, last_asked: minutesAgo(4) },
  { id: '2', topic: 'Thermodynamics', question_summary: 'Why is work zero at constant volume?', student_count: 17, last_asked: minutesAgo(38) },
  { id: '3', topic: 'Matrices', question_summary: 'When does a matrix have no inverse?', student_count: 12, last_asked: minutesAgo(55) },
  { id: '4', topic: 'Probability', question_summary: 'When do I add and when do I multiply?', student_count: 9, last_asked: minutesAgo(58) },
];

const Index = () => {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (!loading && user && profile) {
      if (profile.role === 'student') navigate('/student');
      else if (profile.role === 'teacher') navigate('/teacher');
    }
  }, [user, profile, loading, navigate]);

  // Just after sign-in the profile takes a moment. If it never comes, show the page.
  useEffect(() => {
    if (!user || profile) return;
    const timer = window.setTimeout(() => setGaveUp(true), 5000);
    return () => window.clearTimeout(timer);
  }, [user, profile]);

  if (loading || (user && !profile && !gaveUp)) {
    return (
      <div className="grid min-h-svh place-items-center" role="status" aria-label="Loading">
        <LogoMark className="h-14 w-14" />
      </div>
    );
  }

  return (
    <div className="min-h-svh">
      <div className="bg-board text-board-foreground">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-10">
          <Logo onBoard />
          <nav className="flex items-center gap-1 sm:gap-2">
            <a href="#teachers" className="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-board-raised sm:block">
              For teachers
            </a>
            <Link to="/auth" className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-board-raised">
              Sign in
            </Link>
          </nav>
        </header>

        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-10 md:px-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-28 lg:pt-16">
          <div>
            <h1 className="text-[clamp(2.9rem,6.4vw,5.6rem)] font-extrabold leading-[1.02] tracking-[-0.035em]">
              The tutor that answers with <mark className="question-mark !text-highlight-foreground" data-fresh="true">a question</mark>
            </h1>
            <p className="mt-7 max-w-md text-xl leading-relaxed text-board-muted">
              Bring a problem you’re stuck on. Socrates asks you one thing at a time until you’ve solved it yourself.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button
                onClick={() => navigate('/auth?new=student')}
                className="h-[3.25rem] rounded-xl bg-white px-6 text-base font-semibold text-board hover:bg-white/90"
              >
                Ask your first question
              </Button>
              <Button
                onClick={() => navigate('/auth?new=teacher')}
                className="h-[3.25rem] rounded-xl bg-board-raised px-6 text-base font-semibold hover:bg-board-raised/70"
              >
                I teach a class
              </Button>
            </div>
          </div>
          <TryIt />
        </section>
      </div>

      <section className="mx-auto max-w-7xl px-5 pt-20 md:px-10 md:pt-28">
        <div className="mb-10 grid items-end gap-5 lg:grid-cols-[1.4fr_1fr] lg:gap-20">
          <h2 className="text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">Watch one problem get solved</h2>
          <p className="max-w-md text-lg leading-relaxed text-muted-foreground">
            Meera is stuck on an integral and the exam is tomorrow. The film takes 66 seconds.
          </p>
        </div>
        <Film />
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <div>
          <h2 className="text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">Eight subjects to begin with</h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-muted-foreground">
            Type a line from your notes, or attach a photo of the page. If your teacher has a class here, the sheets
            they share are in it too.
          </p>
        </div>
        <ul className="text-2xl font-semibold leading-tight tracking-tight md:text-[2.1rem]">
          {SUBJECTS.map((s) => (
            <li key={s} className="border-b py-3.5 first:pt-0 last:border-0">{s}</li>
          ))}
        </ul>
      </section>

      <section id="teachers" className="bg-secondary">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
          <figure className="order-2 rounded-3xl bg-card p-4 shadow-[0_24px_50px_-28px_hsl(160_60%_8%/0.4)] sm:p-6 lg:order-1">
            <figcaption className="px-4 pb-4 text-muted-foreground">An example class</figcaption>
            <TopicBars topics={EXAMPLE_CLASS} />
          </figure>
          <div className="order-1 lg:order-2">
            <h2 className="text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">Know what to teach on Monday</h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
              Questions are sorted by topic as students ask them. You see what the class is stuck on, who asked, and in their
              own words. Then share the sheet that helps.
            </p>
            <Button onClick={() => navigate('/auth?new=teacher')} className="mt-8 h-[3.25rem] rounded-xl px-6 text-base font-semibold">
              Set up your class
            </Button>
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-7xl px-5 py-10 text-muted-foreground md:px-10">
        <div className="flex items-center justify-between gap-6">
          <Logo className="text-foreground" />
          <p className="text-sm">© {new Date().getFullYear()} StemPal</p>
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-relaxed [&_a]:underline [&_a]:underline-offset-2">
          Music in the film: “Digital Lemonade” by Kevin MacLeod (<a href="https://incompetech.com">incompetech.com</a>), shortened,
          licensed under <a href="http://creativecommons.org/licenses/by/4.0/">Creative Commons: By Attribution 4.0</a>. Voices by{' '}
          <a href="https://elevenlabs.io">ElevenLabs</a>.
        </p>
      </footer>
    </div>
  );
};

export default Index;
