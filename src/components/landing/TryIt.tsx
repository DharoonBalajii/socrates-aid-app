import { ReactNode, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { StudentMessage, Thinking, TutorMessage } from '@/components/chat/Messages';
import { Tex } from '@/components/chat/Tex';

interface Choice {
  label: ReactNode;
  next: string;
}

/**
 * A short lesson the visitor can take before signing up. It is written by hand
 * and follows the same rule as the tutor: a wrong turn gets a question, never the answer.
 */
const LESSON: Record<string, { says: string; choices: Choice[] }> = {
  start: {
    says: 'Two things are multiplied together here: \\( x \\) and \\( \\cos x \\).\n\nWhich one gets simpler when you differentiate it?',
    choices: [
      { label: <Tex>x</Tex>, next: 'parts' },
      { label: <Tex>{'\\cos x'}</Tex>, next: 'cosine' },
    ],
  },
  cosine: {
    says: 'That one turns into \\( -\\sin x \\).\n\nIs that any simpler than what you started with?',
    choices: [{ label: <>No. It must be <Tex>x</Tex></>, next: 'parts' }],
  },
  parts: {
    says: 'Good. So let \\( u = x \\) and \\( dv = \\cos x \\, dx \\).\n\nWhat do you get for \\( v \\)?',
    choices: [
      { label: <Tex>{'\\sin x'}</Tex>, next: 'formula' },
      { label: <Tex>{'-\\sin x'}</Tex>, next: 'sign' },
    ],
  },
  sign: {
    says: 'Try it backwards. Differentiate \\( -\\sin x \\).\n\nDo you land on \\( \\cos x \\)?',
    choices: [{ label: <>No, so it is <Tex>{'\\sin x'}</Tex></>, next: 'formula' }],
  },
  formula: {
    says: 'Now use \\( \\int u \\, dv = uv - \\int v \\, du \\).\n\nWhich integral is left to solve?',
    choices: [
      { label: <Tex>{'\\int \\sin x \\, dx'}</Tex>, next: 'done' },
      { label: <Tex>{'\\int \\cos x \\, dx'}</Tex>, next: 'swap' },
    ],
  },
  swap: {
    says: 'Look at the last part, \\( \\int v \\, du \\).\n\nWhat did you say \\( v \\) was?',
    choices: [{ label: <><Tex>{'\\sin x'}</Tex>. So it is <Tex>{'\\int \\sin x \\, dx'}</Tex></>, next: 'done' }],
  },
  done: {
    says: 'You found it yourself.\n\n\\[ \\int x \\cos x \\, dx = x \\sin x + \\cos x + C \\]\n\nWhat are you stuck on for real?',
    choices: [],
  },
};

type Turn = { from: 'tutor'; step: string } | { from: 'student'; label: ReactNode };

export const TryIt = () => {
  const navigate = useNavigate();
  const [turns, setTurns] = useState<Turn[]>([{ from: 'tutor', step: 'start' }]);
  const [thinking, setThinking] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  const last = turns[turns.length - 1];
  const step = last.from === 'tutor' ? last.step : null;

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (turns.length > 1) thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: 'smooth' });
  }, [turns, thinking]);

  const answer = ({ label, next }: Choice) => {
    setTurns((t) => [...t, { from: 'student', label }]);
    setThinking(true);
    timer.current = window.setTimeout(() => {
      setThinking(false);
      setTurns((t) => [...t, { from: 'tutor', step: next }]);
    }, 900);
  };

  return (
    <div className="flex h-[27.5rem] flex-col overflow-hidden rounded-3xl bg-card text-card-foreground shadow-[0_30px_60px_-20px_hsl(160_60%_5%/0.55)]">
      <div className="flex items-center justify-between gap-3 border-b px-6 py-4">
        <p className="font-semibold">
          Integrate <span className="ml-1"><Tex>{'x \\cos x'}</Tex></span>
        </p>
        <p className="text-sm text-muted-foreground">Try it, no account needed</p>
      </div>
      <div ref={thread} className="flex-1 space-y-6 overflow-y-auto px-6 py-6" aria-live="polite">
        {turns.map((turn, i) =>
          turn.from === 'tutor' ? (
            <TutorMessage key={i} content={LESSON[turn.step].says} fresh />
          ) : (
            <StudentMessage key={i} fresh>{turn.label}</StudentMessage>
          ),
        )}
        {thinking && <Thinking />}
      </div>
      <div className="flex min-h-[4.75rem] flex-wrap items-center gap-2 border-t px-6 py-4">
        {step === 'done' ? (
          <>
            <Button onClick={() => navigate('/auth?new=student')} className="h-11 rounded-xl px-5">Ask your own question</Button>
            <Button variant="ghost" onClick={() => setTurns([{ from: 'tutor', step: 'start' }])} className="h-11 rounded-xl">
              Start again
            </Button>
          </>
        ) : (
          step &&
          LESSON[step].choices.map((choice, i) => (
            <Button key={`${step}-${i}`} variant="secondary" onClick={() => answer(choice)} className="h-11 rounded-xl px-5 text-base">
              <span>{choice.label}</span>
            </Button>
          ))
        )}
      </div>
    </div>
  );
};
