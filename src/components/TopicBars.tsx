import { cn } from '@/lib/utils';
import { timeAgo } from '@/lib/time';

export interface Topic {
  id: string;
  topic: string;
  question_summary: string;
  student_count: number;
  last_asked: string;
}

interface TopicBarsProps {
  topics: Topic[];
  selected?: string | null;
  onSelect?: (topic: string) => void;
}

/** Topics by how often they are asked about. The top one gets the highlighter. */
export const TopicBars = ({ topics, selected, onSelect }: TopicBarsProps) => {
  const max = Math.max(1, ...topics.map((t) => t.student_count));

  return (
    <ol className="space-y-1.5">
      {topics.map((t, i) => {
        const inside = (
          <>
            <span
              data-bar
              className={cn('absolute inset-y-0 left-0 rounded-xl', i === 0 ? 'bg-highlight' : 'bg-secondary')}
              style={{ width: `${(t.student_count / max) * 100}%` }}
            />
            <span className="relative flex items-baseline justify-between gap-4">
              <span className="text-lg font-semibold">{t.topic}</span>
              <span className="shrink-0 tabular-nums">
                <span className="text-lg font-semibold">{t.student_count}</span>
                <span className="sr-only"> questions</span>
              </span>
            </span>
            <span className="relative mt-0.5 flex items-baseline justify-between gap-4 text-sm">
              <span className="truncate">{t.question_summary}</span>
              <span className="hidden shrink-0 sm:inline">{timeAgo(t.last_asked)}</span>
            </span>
          </>
        );
        const shared = 'relative block w-full overflow-hidden rounded-xl px-4 py-3 text-left';
        return (
          <li key={t.id}>
            {onSelect ? (
              <button
                type="button"
                aria-pressed={selected === t.topic}
                onClick={() => onSelect(t.topic)}
                className={cn(
                  shared,
                  'transition-shadow hover:shadow-[inset_0_0_0_1.5px_hsl(var(--input))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected === t.topic && 'shadow-[inset_0_0_0_2px_hsl(var(--primary))] hover:shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
                )}
              >
                {inside}
              </button>
            ) : (
              <div className={shared}>{inside}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
};
