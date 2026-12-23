import type { ReactNode } from 'react';
import type { SkillDraftProblem } from '@game-data/presentation';
import { Icon, type IconName } from '../ui-kit';

export function Panel({ icon, title, description, aside, children }: {
  icon: IconName;
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-slate-900/55">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.05] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-amber-300/80">
            <Icon name={icon} className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
            {description && <p className="mt-0.5 text-xs leading-5 text-slate-400">{description}</p>}
          </div>
        </div>
        {aside}
      </header>
      <div className="space-y-5 p-5">{children}</div>
    </section>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange, disabled }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${options.length > 3 ? 140 : 170}px, 1fr))` }}>
        {options.map(option => {
          const active = option.value === value;
          return (
            <button key={option.value} type="button" aria-pressed={active} onClick={() => onChange(option.value)}
              className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed ${active
                ? 'border-amber-400/45 bg-amber-400/[0.09] text-amber-100 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.12)]'
                : 'border-white/[0.07] bg-slate-950/40 text-slate-300 hover:border-white/[0.14] hover:bg-white/[0.02]'}`}>
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={`size-2 rounded-full ${active ? 'bg-amber-400' : 'bg-slate-700'}`} />
                {option.label}
              </span>
              {option.hint && <span className="mt-1 block text-[11px] leading-4 text-slate-500">{option.hint}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export type BadgeTone = 'neutral' | 'amber' | 'sky' | 'emerald' | 'rose';
const tones: Record<BadgeTone, string> = {
  neutral: 'border-white/[0.08] bg-white/[0.03] text-slate-400',
  amber: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200',
  sky: 'border-sky-400/20 bg-sky-400/[0.08] text-sky-200',
  emerald: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200',
  rose: 'border-rose-400/25 bg-rose-400/[0.08] text-rose-200',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
}

export function messagesFor(problems: readonly SkillDraftProblem[] | undefined, field: string): string[] {
  return problems?.filter(problem => problem.field === field).map(problem => problem.message) ?? [];
}

export function FieldError({ problems, field }: { problems?: readonly SkillDraftProblem[]; field: string }) {
  const messages = messagesFor(problems, field);
  if (!messages.length) return null;
  return <p className="mt-1.5 flex items-start gap-1.5 text-xs text-rose-300"><Icon name="warning" className="mt-px size-3.5 shrink-0" />{messages.join(' ')}</p>;
}

export function invalidClass(problems: readonly SkillDraftProblem[] | undefined, field: string) {
  return messagesFor(problems, field).length ? ' border-rose-400/50 focus:border-rose-400/70' : '';
}

export const buttonClass = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50',
  secondary: 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-white/[0.18] hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-50',
  ghost: 'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/[0.05] hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40',
  danger: 'inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/[0.06] px-3.5 py-2 text-sm font-medium text-rose-200 transition hover:border-rose-400/45 hover:bg-rose-500/[0.12] disabled:cursor-not-allowed disabled:opacity-50',
};
