const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (iso: string) => Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY);

/** "4 min ago", "3 h ago", "Yesterday", "12 Mar" */
export const timeAgo = (iso: string) => {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / MINUTE);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const days = daysAgo(iso);
  if (days === 0) return `${Math.floor(minutes / 60)} h ago`;
  if (days === 1) return 'Yesterday';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

/** The same, for the middle of a sentence. Month names keep their capital. */
export const timeAgoInline = (iso: string) => timeAgo(iso).replace(/^(Just now|Yesterday)$/, (w) => w.toLowerCase());

export const dayGroup = (iso: string) => {
  const days = daysAgo(iso);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  return 'Earlier';
};
