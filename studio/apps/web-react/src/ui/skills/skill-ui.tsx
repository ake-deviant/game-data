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
    <section className="surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-100 text-teal-800">
            <Icon name={icon} className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
            {description && <p className="mt-0.5 text-xs leading-5 text-slate-600">{description}</p>}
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
      <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${options.length > 3 ? 140 : 170}px, 1fr))` }}>
        {options.map(option => {
          const active = option.value === value;
          return (
            <button key={option.value} type="button" aria-pressed={active} onClick={() => onChange(option.value)}
              className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed ${active
                ? 'border-teal-600 bg-teal-50 text-teal-800 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.12)]'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-600 hover:bg-slate-100'}`}>
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={`size-2 rounded-full ${active ? 'bg-teal-700' : 'bg-slate-700'}`} />
                {option.label}
              </span>
              {option.hint && <span className="mt-1 block text-xs leading-4 text-slate-600">{option.hint}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export type BadgeTone = 'neutral' | 'amber' | 'sky' | 'emerald' | 'rose';
const tones: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-600',
  amber: 'border-teal-600 bg-teal-50 text-teal-800',
  sky: 'border-sky-400/20 bg-sky-400/[0.08] text-sky-800',
  emerald: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-800',
  rose: 'border-rose-400/25 bg-rose-400/[0.08] text-rose-800',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
}

export function messagesFor(problems: readonly SkillDraftProblem[] | undefined, field: string): string[] {
  return problems?.filter(problem => problem.field === field).map(problem => problem.message) ?? [];
}

export function FieldError({ problems, field }: { problems?: readonly SkillDraftProblem[]; field: string }) {
  const messages = messagesFor(problems, field);
  if (!messages.length) return null;
  return <p role="alert" data-field-error tabIndex={-1} className="mt-1.5 flex items-start gap-1.5 text-xs text-rose-800"><Icon name="warning" className="mt-px size-3.5 shrink-0" />{messages.join(' ')}</p>;
}

export function invalidClass(problems: readonly SkillDraftProblem[] | undefined, field: string) {
  return messagesFor(problems, field).length ? ' border-rose-400/50 focus:border-rose-400/70' : '';
}

export const buttonClass = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50',
  secondary: 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-medium text-slate-800 transition hover:border-teal-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50',
  ghost: 'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40',
  danger: 'inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/[0.06] px-3.5 py-2 text-sm font-medium text-rose-800 transition hover:border-rose-400/45 hover:bg-rose-500/[0.12] disabled:cursor-not-allowed disabled:opacity-50',
};