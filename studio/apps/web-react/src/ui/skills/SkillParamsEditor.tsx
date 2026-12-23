import {
  suggestedParamName,
  type SkillDraftProblem,
  type SkillParamDraft,
  type SkillSourceOption,
} from '@game-data/presentation';
import { Icon, inputClass } from '../ui-kit';
import { FieldError, buttonClass, invalidClass } from './skill-ui';

const selectClass = inputClass + ' py-2';

/** Edits `descriptionParams`: each `{name}` of the text displays one value of the skill. */
export function SkillParamsEditor({ params, options, onChange, problems, field, disabled }: {
  params: readonly SkillParamDraft[];
  options: readonly SkillSourceOption[];
  onChange: (params: SkillParamDraft[]) => void;
  problems?: readonly SkillDraftProblem[];
  field: string;
  disabled?: boolean;
}) {
  const used = new Set(params.map(param => param.source));
  const available = options.filter(option => !used.has(option.value));
  const update = (index: number, change: Partial<SkillParamDraft>) =>
    onChange(params.map((param, current) => current === index ? { ...param, ...change } : param));

  return (
    <div className="space-y-2">
      {params.length === 0 && <p className="text-xs text-slate-500">Aucune variable : le texte est fixe.</p>}
      {params.map((param, index) => {
        const at = field + '.' + index;
        const known = options.some(option => option.value === param.source);
        return (
          <div key={index}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.4fr)_auto] items-center gap-2">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-500">{'{'}</span>
                <input aria-label="Nom de la variable" disabled={disabled} value={param.name} spellCheck={false}
                  className={inputClass + ' py-2 pl-6 pr-6 font-mono' + invalidClass(problems, at + '.name')}
                  onChange={event => update(index, { name: event.target.value.trim() })} />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-sm text-slate-500">{'}'}</span>
              </div>
              <span className="text-xs text-slate-500">affiche</span>
              <select aria-label="Valeur affichée" disabled={disabled} value={param.source}
                className={selectClass + invalidClass(problems, at + '.source')}
                onChange={event => update(index, { source: event.target.value })}>
                {!known && <option value={param.source}>{param.source ? param.source + ' · indisponible' : 'Choisir une valeur…'}</option>}
                {options.map(option => (
                  <option key={option.value} value={option.value} disabled={option.value !== param.source && used.has(option.value)}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button type="button" disabled={disabled} className={buttonClass.ghost} aria-label={'Retirer la variable ' + param.name}
                onClick={() => onChange(params.filter((_, current) => current !== index))}>
                <Icon name="close" className="size-4" />
              </button>
            </div>
            <FieldError problems={problems} field={at + '.name'} />
            <FieldError problems={problems} field={at + '.source'} />
          </div>
        );
      })}
      <FieldError problems={problems} field={field} />
      <select aria-label="Ajouter une variable" disabled={disabled || available.length === 0} value=""
        className={selectClass + ' w-auto text-slate-400'}
        onChange={event => {
          const source = event.target.value;
          if (source) onChange([...params, { name: suggestedParamName(source, params.map(param => param.name)), source }]);
        }}>
        <option value="">{available.length ? '+ Ajouter une variable…' : 'Aucune autre valeur à afficher'}</option>
        {available.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
}
