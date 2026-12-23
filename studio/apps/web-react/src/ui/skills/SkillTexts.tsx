import { useEffect, useRef, useState } from 'react';
import { textProblem, type TranslationCatalogData } from '@game-data/domain';
import type { SkillCatalogEntry, SkillDraft, SkillDraftProblem, SkillTextsDraft } from '@game-data/presentation';
import { fetchTranslations } from '../../adapters/HttpTranslations';
import { writeSkillTexts } from '../../adapters/HttpSkillCatalog';
import { ContentTranslations } from '../translations/ContentTranslations';
import { Field, inputClass } from '../ui-kit';
import { Badge, FieldError, buttonClass, invalidClass, type BadgeTone } from './skill-ui';

type TextField = keyof SkillTextsDraft;

/** Texts typed while creating a skill: English reference and French description. */
export function NewSkillTexts({ draft, texts, onTexts, problems, disabled }: {
  draft: SkillDraft;
  texts: SkillTextsDraft;
  onTexts: (texts: SkillTextsDraft) => void;
  problems?: readonly SkillDraftProblem[];
  disabled?: boolean;
}) {
  const focused = useRef<{ field: TextField; element: HTMLTextAreaElement | HTMLInputElement } | undefined>(undefined);
  const variables = draft.descriptionParams.map(param => param.name).filter(Boolean);

  function insert(name: string) {
    const target = focused.current;
    const field: TextField = target && target.field !== 'englishName' ? target.field : 'englishDescription';
    const element = target?.field === field ? target.element : undefined;
    const value = texts[field];
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    const token = '{' + name + '}';
    onTexts({ ...texts, [field]: value.slice(0, start) + token + value.slice(end) });
    requestAnimationFrame(() => {
      if (!element) return;
      element.focus();
      element.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const bind = (field: TextField) => ({
    value: texts[field],
    disabled,
    onFocus: (event: { currentTarget: HTMLTextAreaElement | HTMLInputElement }) => { focused.current = { field, element: event.currentTarget }; },
    onChange: (event: { target: { value: string } }) => onTexts({ ...texts, [field]: event.target.value }),
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom français" hint="Repris du nom affiché.">
          <input className={inputClass + ' text-slate-400'} value={draft.displayName} readOnly tabIndex={-1} />
        </Field>
        <Field label="Nom anglais" hint="Texte de référence des autres langues.">
          <input className={inputClass + invalidClass(problems, 'texts.englishName')} maxLength={200} placeholder="Melee fusion" {...bind('englishName')} />
          <FieldError problems={problems} field="texts.englishName" />
        </Field>
      </div>
      {variables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          Variables à placer dans les descriptions :
          {variables.map(name => (
            <button key={name} type="button" disabled={disabled} onClick={() => insert(name)}
              className="rounded-md border border-amber-400/25 bg-amber-400/[0.07] px-1.5 py-0.5 font-mono text-[11px] text-amber-200 hover:bg-amber-400/[0.14]">
              {'{' + name + '}'}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Description anglaise">
          <textarea rows={4} maxLength={5000} className={inputClass + ' resize-y' + invalidClass(problems, 'texts.englishDescription')}
            placeholder={variables.length ? 'Gain {' + variables[0] + '}…' : 'Allows melee attacks of different colors to merge.'}
            {...bind('englishDescription')} />
          <FieldError problems={problems} field="texts.englishDescription" />
        </Field>
        <Field label="Description française">
          <textarea rows={4} maxLength={5000} className={inputClass + ' resize-y' + invalidClass(problems, 'texts.frenchDescription')}
            placeholder="Permet aux attaques de mêlée de couleurs différentes de fusionner." {...bind('frenchDescription')} />
          <FieldError problems={problems} field="texts.frenchDescription" />
        </Field>
      </div>
      <p className="text-xs leading-5 text-slate-500">
        Ces textes sont enregistrés comme validés dans le Studio. Laissez un champ vide pour le rédiger plus tard dans Traductions :
        la publication en production attend un texte anglais et français pour chaque clé.
      </p>
    </div>
  );
}

interface TextRow { key: string; label: string }

function rowState(data: TranslationCatalogData, key: string): { tone: BadgeTone; label: string; en: string; fr: string; problem?: string } {
  const entry = data.entries.find(item => item.key === key);
  if (!entry) return { tone: 'rose', label: 'Clé absente', en: '', fr: '' };
  const en = entry.texts['en']?.value ?? '';
  const fr = entry.texts['fr']?.value ?? '';
  const problem = textProblem(entry, en) ?? textProblem(entry, fr);
  if (!en.trim()) return { tone: 'rose', label: 'Anglais manquant', en, fr };
  if (problem) return { tone: 'rose', label: 'À corriger', en, fr, problem };
  if (!fr.trim()) return { tone: 'amber', label: 'Français manquant', en, fr };
  if (!entry.texts['en']?.reviewed || !entry.texts['fr']?.reviewed) return { tone: 'amber', label: 'À relire', en, fr };
  return { tone: 'emerald', label: 'Prêt', en, fr };
}

/** State of the published texts of an existing skill, with access to every language. */
export function SkillTextsStatus({ entry }: { entry: SkillCatalogEntry }) {
  const [data, setData] = useState<TranslationCatalogData>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    fetchTranslations().then(result => { if (live) setData(result); })
      .catch(reason => { if (live) setError((reason as Error).message); });
    return () => { live = false; };
  }, [entry.id, reload]);

  const rows: TextRow[] = [
    { key: entry.displayNameKey, label: 'Nom' },
    { key: entry.descriptionKey, label: 'Description' },
    ...(entry.levels ?? []).flatMap((level, index, levels) =>
      level.descriptionKey && level.descriptionKey !== entry.descriptionKey
        && levels.findIndex(item => item.descriptionKey === level.descriptionKey) === index
        ? [{ key: level.descriptionKey, label: 'Niveau ' + level.level }] : []),
  ];
  const frenchName = data?.entries.find(item => item.key === entry.displayNameKey)?.texts['fr']?.value ?? '';

  async function alignName() {
    setBusy(true);
    setError('');
    try {
      setData(await writeSkillTexts([{ key: entry.displayNameKey, texts: { fr: entry.displayName } }]));
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">Textes servis au jeu pour chaque langue publiée.</p>
        <ContentTranslations title={entry.displayName} fields={rows} onSaved={() => setReload(value => value + 1)} />
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {!data && !error && <p role="status" className="text-xs text-slate-500">Chargement des textes…</p>}
      {data && (
        <div className="overflow-hidden rounded-xl border border-white/[0.06]">
          {rows.map((row, index) => {
            const state = rowState(data, row.key);
            return (
              <div key={row.key} className={'grid gap-2 px-4 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)] ' + (index ? 'border-t border-white/[0.05]' : '')}>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-200">{row.label}</p>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </div>
                {(['en', 'fr'] as const).map(code => (
                  <div key={code} className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{code === 'en' ? 'Anglais' : 'Français'}</p>
                    <p className={'mt-0.5 line-clamp-3 text-sm ' + (state[code] ? 'text-slate-300' : 'italic text-slate-600')}>{state[code] || 'Vide'}</p>
                  </div>
                ))}
                {state.problem && <p className="text-xs text-rose-300 sm:col-span-3">{state.problem}</p>}
              </div>
            );
          })}
        </div>
      )}
      {data && frenchName.trim() && frenchName !== entry.displayName && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] px-4 py-3 text-xs text-amber-100">
          <span>Le nom français « {frenchName} » diffère du nom affiché. La validation des données exige qu’ils soient identiques.</span>
          <button type="button" disabled={busy} className={buttonClass.secondary} onClick={alignName}>Reprendre le nom affiché</button>
        </div>
      )}
    </div>
  );
}
