import { useEffect, useRef } from 'react';
import { ArrowUp, FileText, Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onAttach: () => void;
  image: string | null;
  document: { name: string } | null;
  onRemoveImage: () => void;
  onRemoveDocument: () => void;
  busy: boolean;
  placeholder: string;
}

const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <X className="h-4 w-4" />
  </button>
);

export const Composer = ({
  value, onChange, onSend, onAttach, image, document, onRemoveImage, onRemoveDocument, busy, placeholder,
}: ComposerProps) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const canSend = !busy && (value.trim() !== '' || !!image || !!document);

  // Grow with the text, up to about six lines.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  return (
    <div
      data-composer
      className="rounded-2xl border border-input bg-card p-2 shadow-[0_1px_2px_hsl(158_38%_10%/0.06),0_8px_24px_-12px_hsl(158_38%_10%/0.18)] transition-colors focus-within:border-primary"
    >
      {(image || document) && (
        <div className="flex flex-wrap gap-2 p-1 pb-2">
          {image && (
            <div className="flex items-center gap-2 rounded-xl bg-muted p-1.5 pr-2">
              <img src={image} alt="Your photo" className="h-14 rounded-lg" />
              <RemoveButton label="Remove photo" onClick={onRemoveImage} />
            </div>
          )}
          {document && (
            <div className="flex items-center gap-2 rounded-xl bg-muted py-1.5 pl-3 pr-2 text-sm font-medium">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="max-w-[14rem] truncate">{document.name}</span>
              <RemoveButton label="Remove document" onClick={onRemoveDocument} />
            </div>
          )}
        </div>
      )}
      <div className="flex items-end gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onAttach}
          aria-label="Attach a photo or document"
          title="Attach a photo or document"
          className="shrink-0 rounded-xl text-muted-foreground"
        >
          <Paperclip className="!h-5 !w-5" />
        </Button>
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={placeholder}
          aria-label="Message Socrates"
          className="min-h-10 flex-1 resize-none bg-transparent py-2 text-[1.0625rem] leading-6 outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="button"
          size="icon"
          onClick={onSend}
          disabled={!canSend}
          aria-label="Send"
          className="shrink-0 rounded-xl disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
        >
          <ArrowUp className="!h-5 !w-5" />
        </Button>
      </div>
    </div>
  );
};
