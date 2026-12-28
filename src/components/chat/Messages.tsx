import { memo, ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { LogoMark } from '@/components/brand/Logo';
import { normalizeMath, rehypeMarkQuestion } from '@/lib/tutorMarkdown';

/** A reply from Socrates. `fresh` draws the highlighter over the question as it arrives. */
export const TutorMessage = memo(({ content, fresh = false }: { content: string; fresh?: boolean }) => (
  <div className={`flex gap-3.5 ${fresh ? 'animate-arrive' : ''}`} data-message="assistant">
    <LogoMark className="mt-0.5 h-7 w-7" />
    <div className="tutor-prose min-w-0 flex-1" data-fresh={fresh}>
      <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeMarkQuestion, rehypeKatex]}>
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  </div>
));
TutorMessage.displayName = 'TutorMessage';

export const StudentMessage = ({ children, fresh = false }: { children: ReactNode; fresh?: boolean }) => (
  <div className={`flex justify-end ${fresh ? 'animate-arrive' : ''}`} data-message="user">
    <div className="max-w-[85%] space-y-2 rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[1.0625rem] leading-relaxed text-secondary-foreground sm:max-w-[75%]">
      {children}
    </div>
  </div>
);

export const Thinking = () => (
  <div className="flex animate-arrive items-center gap-3.5" role="status">
    <LogoMark className="h-7 w-7" />
    <span className="flex items-center gap-3 text-muted-foreground">
      <span className="h-3 w-10 animate-think rounded-[3px] bg-highlight" />
      Thinking of a question
    </span>
  </div>
);
