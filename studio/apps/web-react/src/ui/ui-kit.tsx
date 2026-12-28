import { useState } from 'react';
import type { ReactNode } from 'react';

export type IconName =
  | 'spark' | 'identity' | 'stats' | 'colors' | 'skills'
  | 'crown' | 'shield' | 'upload' | 'plus' | 'trash' | 'check' | 'warning' | 'grid'
  | 'search' | 'close' | 'audio' | 'languages' | 'puzzle' | 'refresh' | 'arrow';

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    puzzle: <path d="M4 4h6a2.5 2.5 0 1 1 4 0h6v6a2.5 2.5 0 1 0 0 4v6h-6a2.5 2.5 0 1 0-4 0H4v-6a2.5 2.5 0 1 1 0-4Z" />,
    refresh: <path d="M20 5v6h-6M4 19v-6h6M4.6 9a8 8 0 0 1 14.8 0L20 11M4 13l.6 2a8 8 0 0 0 14.8 0" />,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    languages: <><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></>,
    grid:     <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></>,
    spark:    <path d="m12 3-1.7 5.3L5 10l5.3 1.7L12 17l1.7-5.3L19 10l-5.3-1.7L12 3Z" />,
    identity: <><circle cx="12" cy="8" r="3" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></>,
    stats:    <path d="M4 19V9m6 10V5m6 14v-7m4 7H2" />,
    colors:   <><circle cx="8" cy="8" r="4" /><circle cx="16" cy="8" r="4" /><circle cx="12" cy="15" r="4" /></>,
    skills:   <path d="m12 2 2.2 6.8H21l-5.5 4 2.1 6.7-5.6-4.1-5.6 4.1 2.1-6.7-5.5-4h6.8L12 2Z" />,
    crown:    <><path d="m3 7 4 4 5-7 5 7 4-4-2 12H5L3 7Z" /><path d="M5 19h14" /></>,
    shield:   <path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z" />,
    upload:   <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5M12 3v12" /></>,
    plus:     <path d="M12 5v14M5 12h14" />,
    trash:    <path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6" />,
    check:    <path d="m5 12 4 4L19 6" />,
    warning:  <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v4m0 3h.01" /></>,
    search:   <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" /></>,
    close:    <path d="M18 6 6 18M6 6l12 12" />,
    audio:    <><path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8" /></>,
  };
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
      {paths[name]}
    </svg>
  );
}

export const inputClass = 'studio-input';

export function Field({ label, hint, required, children, className = '' }: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="studio-label">
        {label}
        {required && <span className="text-rose-700">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-600">{hint}</span>}
    </label>
  );
}

export function Section({ id, icon, eyebrow, title, description, children }: {
  id?: string;
  icon: IconName;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="surface form-section" id={id}>
      <header>
        <Icon name={icon} />
        <div>
          <span className="sr-only">{eyebrow}</span>
          <h2 className="section-title">{title}</h2>
          <p className="subtle">{description}</p>
        </div>
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function SkillPicker({ skills, selected, unavailable = [], onChange, renderDetails }: {
  skills: readonly { id: string; displayName: string }[];
  selected: readonly string[];
  unavailable?: readonly string[];
  onChange: (skills: readonly string[]) => void;
  renderDetails?: (id: string) => ReactNode;
}) {
  if (skills.length === 0) {
    return <p className="text-xs text-slate-600">Aucune compétence disponible.</p>;
  }
  return (
    <div className="skill-options grid gap-2">
      {skills.map((skill) => {
        const active = selected.includes(skill.id);
        const disabled = unavailable.includes(skill.id);
        return (
          <div key={skill.id}>
            <button
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${
                active
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : disabled
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-600 opacity-55'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-600 hover:text-slate-800'
              }`}
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(active ? selected.filter((id) => id !== skill.id) : [...selected, skill.id])}
              type="button"
            >
              <span className={`grid size-5 shrink-0 place-items-center rounded-md border ${active ? 'border-teal-600 bg-teal-700 text-white' : 'border-slate-300'}`}>
                {active && <Icon className="size-3.5" name="check" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{skill.displayName}</span>
                <span className="block truncate text-xs text-slate-600">{skill.id}</span>
              </span>
            </button>
            {active && renderDetails?.(skill.id)}
          </div>
        );
      })}
    </div>
  );
}

/** Keep each panel mounted so unsaved fields and nested editors survive navigation. */
export function EditorPages({ pages, selection }: {
  pages: { name: string; content: ReactNode; errors?: number }[];
  selection?: [number, (page: number) => void];
}) {
  const local = useState(0);
  const [selected, setSelected] = selection ?? local;
  return <div className="editor-pages">
    <nav className="segmented" aria-label="Sections de la fiche">
      {pages.map(({ name, errors }, i) => <button key={name} type="button" aria-pressed={i === selected}
        onClick={() => setSelected(i)}>{name}{!!errors && i !== selected && <span className="text-rose-800"> · {errors} à corriger</span>}</button>)}
    </nav>
    {pages.map(({ name, content }, i) => <div key={name} hidden={i !== selected}
      onInvalidCapture={event => {
        const input = event.target as HTMLInputElement;
        if (input.form?.querySelector(':invalid') === input && i !== selected) {
          event.preventDefault();
          setSelected(i);
          requestAnimationFrame(() => input.focus());
        }
      }}>{content}</div>)}
  </div>;
}