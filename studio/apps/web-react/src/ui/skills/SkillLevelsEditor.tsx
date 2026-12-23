import {
  skillEffectOptions,
  skillSourceOptions,
  withAddedLevel,
  withoutLastLevel,
  type SkillDraft,
  type SkillDraftProblem,
  type SkillLevelDraft,
} from '@game-data/presentation';
import { Icon, inputClass } from '../ui-kit';
import { SkillParamsEditor } from './SkillParamsEditor';
import { Badge, FieldError, buttonClass, invalidClass, messagesFor } from './skill-ui';

const numberClass = inputClass + ' py-2 tabular-nums';

export function SkillLevelsEditor({ draft, onChange, problems, disabled }: {
  draft: SkillDraft;
  onChange: (draft: SkillDraft) => void;
  problems?: readonly SkillDraftProblem[];
  disabled?: boolean;
}) {
  const effects = skillEffectOptions(draft.group);
  const progressive = draft.activationType === 'progressive';
  const setLevel = (index: number, change: Partial<SkillLevelDraft>) =>
    onChange({ ...draft, levels: draft.levels.map((level, current) => current === index ? { ...level, ...change } : level) });

  return (
    <div className="space-y-3">
      {draft.levels.map((level, index) => {
        const at = 'levels.' + index;
        const used = new Set(level.effects.map(effect => effect.key));
        const purchasable = level.skillPointCost.trim() !== '' && level.requiredInfluencePoints.trim() !== '';
        return (
          <div key={index} className="overflow-hidden rounded-xl border border-white/[0.07] bg-slate-950/35">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-2.5">
              <span className="flex items-center gap-2.5">
                <span className="grid size-6 place-items-center rounded-md bg-amber-400/15 font-mono text-xs font-bold text-amber-200">{index + 1}</span>
                <span className="text-sm font-semibold text-slate-200">Niveau {index + 1}</span>
              </span>
              {draft.group === 'pawn' && (purchasable
                ? <Badge tone="emerald">Achetable en partie</Badge>
                : <Badge>Niveau de départ uniquement</Badge>)}
            </div>
            <div className="space-y-4 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {(['skillPointCost', 'requiredInfluencePoints'] as const).map(key => (
                  <label key={key} className="block">
                    <span className="mb-1.5 flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      {key === 'skillPointCost' ? 'Coût en SP' : 'Seuil d’influence'}
                      {draft.group === 'player' && <span className="text-amber-400">*</span>}
                    </span>
                    <input type="number" min="0" step="1" inputMode="numeric" disabled={disabled} value={level[key]}
                      placeholder={draft.group === 'pawn' ? 'Non achetable' : ''}
                      className={numberClass + invalidClass(problems, at + '.' + key) + invalidClass(problems, at + '.costs')}
                      onChange={event => setLevel(index, { [key]: event.target.value })} />
                    <FieldError problems={problems} field={at + '.' + key} />
                  </label>
                ))}
              </div>
              <FieldError problems={problems} field={at + '.costs'} />

              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Effets réglés</p>
                <div className="space-y-2">
                  {level.effects.length === 0 && (
                    <p className="text-xs text-slate-500">Aucun effet chiffré : le serveur applique l’effet de la compétence tel quel.</p>
                  )}
                  {level.effects.map((effect, effectIndex) => {
                    const option = effects.find(item => item.key === effect.key);
                    const field = at + '.effects.' + effectIndex;
                    return (
                      <div key={effect.key + effectIndex}>
                        <div className="grid grid-cols-[minmax(0,1fr)_9rem_auto] items-center gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-slate-200">{option?.label ?? effect.key}</span>
                            <span className="block truncate font-mono text-[11px] text-slate-500">{effect.key}</span>
                          </span>
                          <div className="relative">
                            <input type="number" min="0" max={option?.rule.percent ? 100 : undefined} step={option?.rule.integer ? 1 : 'any'}
                              aria-label={option?.label ?? effect.key} disabled={disabled} value={effect.value}
                              className={numberClass + (option?.rule.percent ? ' pr-8' : '') + (messagesFor(problems, field).length ? ' border-rose-400/50' : '')}
                              onChange={event => setLevel(index, {
                                effects: level.effects.map((item, current) => current === effectIndex ? { ...item, value: event.target.value } : item),
                              })} />
                            {option?.rule.percent && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-500">%</span>}
                          </div>
                          <button type="button" disabled={disabled} className={buttonClass.ghost} aria-label={'Retirer ' + (option?.label ?? effect.key)}
                            onClick={() => setLevel(index, { effects: level.effects.filter((_, current) => current !== effectIndex) })}>
                            <Icon name="close" className="size-4" />
                          </button>
                        </div>
                        <FieldError problems={problems} field={field} />
                      </div>
                    );
                  })}
                  <FieldError problems={problems} field={at + '.effects'} />
                  <select aria-label={'Ajouter un effet au niveau ' + (index + 1)} disabled={disabled || used.size === effects.length} value=""
                    className={inputClass + ' w-auto py-2 text-slate-400'}
                    onChange={event => {
                      if (event.target.value) setLevel(index, { effects: [...level.effects, { key: event.target.value, value: '' }] });
                    }}>
                    <option value="">+ Ajouter un effet…</option>
                    {effects.filter(option => !used.has(option.key)).map(option => (
                      <option key={option.key} value={option.key}>{option.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {draft.group === 'player' && progressive && (
                <div className="rounded-lg border border-white/[0.05] bg-white/[0.015] p-3">
                  <label className="flex items-start gap-2.5 text-sm text-slate-300">
                    <input type="checkbox" className="mt-0.5 accent-amber-400" disabled={disabled} checked={level.ownDescription}
                      onChange={event => setLevel(index, { ownDescription: event.target.checked, descriptionParams: [] })} />
                    <span>
                      Texte propre à ce niveau
                      <span className="block text-xs text-slate-500">Remplace la description générale pour ce niveau, avec ses propres variables.</span>
                    </span>
                  </label>
                  {level.ownDescription && (
                    <div className="mt-3">
                      <SkillParamsEditor params={level.descriptionParams} options={skillSourceOptions(draft, index)}
                        field={at + '.descriptionParams'} problems={problems} disabled={disabled}
                        onChange={params => setLevel(index, { descriptionParams: params })} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
      <FieldError problems={problems} field="levels" />
      {progressive ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled || draft.levels.length >= 20} className={buttonClass.secondary}
            onClick={() => onChange(withAddedLevel(draft))}>
            <Icon name="plus" className="size-4" /> Ajouter un niveau
          </button>
          <button type="button" disabled={disabled || draft.levels.length <= 1} className={buttonClass.secondary}
            onClick={() => onChange(withoutLastLevel(draft))}>
            <Icon name="trash" className="size-4" /> Retirer le dernier niveau
          </button>
          <p className="basis-full text-xs text-slate-500">Un nouveau niveau reprend les valeurs du précédent. Un niveau encore assigné ne peut pas être retiré.</p>
        </div>
      ) : (
        <p className="text-xs text-slate-500">Choisissez la progression « Progressive » pour ajouter des niveaux.</p>
      )}
    </div>
  );
}
