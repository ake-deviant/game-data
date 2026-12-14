import { useEffect, useState } from 'react';
import { SkillPicker } from './ui-kit';

type SkillLevel = {
  level: number;
  skillPointCost?: number;
  requiredInfluencePoints?: number;
  implicitSkillParams?: Readonly<Record<string, number>>;
};

type SkillOption = {
  id: string;
  displayName: string;
  activationType?: string;
  levels?: readonly SkillLevel[];
};

type SkillCatalog = { pawnSkillVisuals: readonly SkillOption[]; activablePlayerSkills: readonly SkillOption[] };

function LevelPill({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
        selected
          ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
          : 'border-white/[0.08] bg-slate-800/60 text-slate-400 hover:border-white/[0.14] hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}

function SkillLevelPanel({ skill, initial, maximum, kind, onChange, onMaxChange }: {
  skill: SkillOption;
  initial: number;
  maximum: number;
  kind: 'pawn' | 'player';
  onChange: (value: number) => void;
  onMaxChange: (value: number) => void;
}) {
  const catalogMax = skill.levels?.length ?? 1;
  const canBuy = kind === 'player' || (
    skill.levels?.[0]?.skillPointCost !== undefined &&
    skill.levels[0].requiredInfluencePoints !== undefined
  );

  const initialOptions = Array.from({ length: maximum + 1 }, (_, i) => i)
    .filter(level => level === initial || (level === 0 ? canBuy : true));

  const maxOptions = Array.from({ length: catalogMax }, (_, i) => i + 1);

  const levels = skill.levels ?? [];
  const visibleLevels = levels.filter(l => l.level <= maximum);
  const hasCosts = levels.some(l => l.skillPointCost !== undefined);
  const hasParams = levels.some(l => Object.keys(l.implicitSkillParams ?? {}).length > 0);

  return (
    <div className="mt-0.5 space-y-4 rounded-xl border border-white/[0.07] bg-slate-900/60 px-4 py-4">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Niveau initial
          </legend>
          <div className="flex gap-1.5">
            {initialOptions.map(level => (
              <LevelPill
                key={level}
                label={level === 0 ? '0 · À débloquer' : String(level)}
                selected={initial === level}
                onClick={() => onChange(level)}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Niveau maximal
          </legend>
          <div className="flex gap-1.5">
            {maxOptions.map(level => (
              <LevelPill
                key={level}
                label={String(level)}
                selected={maximum === level}
                onClick={() => {
                  if (initial > level) onChange(level);
                  onMaxChange(level);
                }}
              />
            ))}
          </div>
        </fieldset>
      </div>

      {kind === 'pawn' && visibleLevels.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-white/[0.06]">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <th className="px-3 py-2 text-left font-semibold">Niv</th>
                {hasCosts && (
                  <>
                    <th className="px-3 py-2 text-right font-semibold">SP</th>
                    <th className="px-3 py-2 text-right font-semibold">Influence</th>
                  </>
                )}
                {hasParams && <th className="px-3 py-2 text-left font-semibold">Paramètres</th>}
              </tr>
            </thead>
            <tbody>
              {visibleLevels.map((lvl, i) => (
                <tr
                  key={lvl.level}
                  className={`${i % 2 === 0 ? 'bg-slate-950/40' : ''} ${lvl.level <= initial ? 'text-slate-300' : 'text-slate-500'}`}
                >
                  <td className="px-3 py-2 font-mono font-semibold">{lvl.level}</td>
                  {hasCosts && (
                    <>
                      <td className="px-3 py-2 text-right font-mono">{lvl.skillPointCost ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">{lvl.requiredInfluencePoints ?? '—'}</td>
                    </>
                  )}
                  {hasParams && (
                    <td className="px-3 py-2 text-slate-400">
                      {Object.entries(lvl.implicitSkillParams ?? {}).map(([k, v]) => `${k} = ${v}`).join(' · ')}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SkillAssignmentPicker({
  selected, levels, maxima, onSelect, onChange, onMaxChange, kind = 'pawn',
}: {
  selected: readonly string[];
  onSelect: (ids: readonly string[]) => void;
  levels: Readonly<Record<string, number>>;
  maxima: Readonly<Record<string, number>>;
  onChange: (levels: Record<string, number>) => void;
  onMaxChange: (levels: Record<string, number>) => void;
  kind?: 'pawn' | 'player';
}) {
  const [catalog, setCatalog] = useState<SkillCatalog | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetch('/api/catalog/skills', { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('Catalogue indisponible');
        return response.json() as Promise<SkillCatalog>;
      })
      .then(setCatalog)
      .catch(() => {
        if (!request.signal.aborted) setLoadFailed(true);
      });
    return () => request.abort();
  }, []);

  if (!catalog) return <p role="status">{loadFailed ? 'Impossible de charger le catalogue des compétences.' : 'Chargement des compétences…'}</p>;

  const skills = kind === 'pawn' ? catalog.pawnSkillVisuals : catalog.activablePlayerSkills;
  const skillsById = new Map(skills.map(skill => [skill.id, skill]));
  const isCharge = (id: string) => /^charge-\d+$/.test(id);
  const unavailable = kind === 'pawn' && selected.some(isCharge)
    ? skills.filter(skill => isCharge(skill.id) && !selected.includes(skill.id)).map(skill => skill.id)
    : [];

  return (
    <SkillPicker
      skills={skills}
      selected={selected}
      unavailable={unavailable}
      onChange={ids => {
        const added = skillsById.get(ids.find(id => !selected.includes(id)) ?? '');
        if (kind === 'pawn' && added) {
          const canBuyFirst = added.levels?.[0]?.skillPointCost !== undefined;
          onChange({ ...levels, [added.id]: added.activationType !== undefined && canBuyFirst ? 0 : 1 });
        }
        if (added) onMaxChange({ ...maxima, [added.id]: maxima[added.id] ?? 1 });
        onSelect(ids);
      }}
      renderDetails={id => {
        const skill = skillsById.get(id);
        if (!skill) return null;
        const defaultInitial = kind === 'pawn' && skill.activationType === undefined ? 1 : 0;
        const initial = levels[id] ?? defaultInitial;
        const maximum = maxima[id] ?? Math.max(1, initial);
        return (
          <SkillLevelPanel
            skill={skill}
            initial={initial}
            maximum={maximum}
            kind={kind}
            onChange={value => onChange({ ...levels, [id]: value })}
            onMaxChange={value => onMaxChange({ ...maxima, [id]: value })}
          />
        );
      }}
    />
  );
}
