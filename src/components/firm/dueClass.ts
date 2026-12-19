import type { DueState } from '@/lib/firm/dues';

/** One colour per state, the same on the time line, in the list and in the side panel. */
export const DUE_CLASS: Record<DueState, string> = {
  late: 'bg-destructive text-destructive-foreground', soon: 'bg-accent text-slate-950', up: 'bg-secondary text-secondary-foreground',
  done: 'border border-success bg-card text-success',
};
