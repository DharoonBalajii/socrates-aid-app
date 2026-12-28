import { cn } from '@/lib/utils';

/** A question mark whose dot is the highlighter's color. */
export const LogoMark = ({ className, onBoard = false }: { className?: string; onBoard?: boolean }) => (
  <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('h-8 w-8 shrink-0', className)}>
    <rect width="32" height="32" rx="8.5" className={onBoard ? 'fill-board-raised' : 'fill-board'} />
    <path
      d="M10.6 12.1a5.5 5.5 0 1 1 8.5 4.6c-2 1.3-3.1 2.2-3.1 4.1"
      fill="none"
      stroke="#fff"
      strokeWidth="3.3"
      strokeLinecap="round"
    />
    <circle cx="16" cy="25.4" r="2.15" className="fill-highlight" />
  </svg>
);

export const Logo = ({ className, onBoard }: { className?: string; onBoard?: boolean }) => (
  <span className={cn('inline-flex items-center gap-2.5 text-xl font-bold tracking-tight', className)}>
    <LogoMark onBoard={onBoard} />
    StemPal
  </span>
);
