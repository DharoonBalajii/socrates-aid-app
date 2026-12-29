import { forwardRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  value: string;
  onChange: (digits: string) => void;
  problem?: string;
  note?: string;
}

/** Where the six digits from an email go. */
export const CodeField = forwardRef<HTMLInputElement, Props>(({ value, onChange, problem = '', note = '' }, ref) => (
  <div className="space-y-2">
    <Label htmlFor="email-code">Code</Label>
    <Input
      ref={ref}
      id="email-code"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus
      aria-invalid={problem !== ''}
      aria-describedby="email-code-problem"
      className="h-16 rounded-xl bg-card text-center text-3xl font-semibold tabular-nums tracking-[0.35em] md:text-3xl"
    />
    <p id="email-code-problem" role="alert" className="text-sm font-medium text-destructive empty:hidden">{problem}</p>
    <p role="status" className="text-sm text-muted-foreground empty:hidden">{note}</p>
  </div>
));
CodeField.displayName = 'CodeField';
