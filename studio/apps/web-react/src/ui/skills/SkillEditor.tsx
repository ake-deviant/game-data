import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { skillTextKeys } from '@game-data/domain';
import {
  activationLabels, emptySkillDraft, emptySkillTexts, pawnSkillTriggerPhases, skillDraftProblems, skillDraftToInput,
  skillSourceOptions, skillSummary, skillTextsProblems, skillToDraft, triggerPhaseLabels, withActivationType, withSkillId,
  type SkillCatalogData, type SkillCatalogEntry, type SkillDraft, type SkillDraftProblem, type SkillGroup, type SkillTextsDraft,
} from '@game-data/presentation';
import { skillCatalogClient } from '../../adapters/HttpSkillCatalog';
import { writeTexts } from '../../adapters/HttpTranslations';
import { EditorPages, Field, Icon, inputClass } from '../ui-kit';
import { SkillLevelsEditor } from './SkillLevelsEditor';
import { SkillParamsEditor } from './SkillParamsEditor';
import { NewSkillTexts, SkillTextsStatus } from './SkillTexts';
import { Badge, FieldError, Panel, Segmented, buttonClass, invalidClass } from './skill-ui';

export type SkillEditorTarget =
  | { mode: 'create'; group: SkillGroup }
  | { mode: 'edit'; group: SkillGroup; entry: SkillCatalogEntry };

export interface SkillSaved {
  catalog: SkillCatalogData;
  id: string;
  message: string;
  warning?: string;
}

const groupLabels: Record<SkillGroup, { label: string; hint: string }> = {
  pawn: { label: 'Compétence de pion', hint: 'Portée par un pion, elle se déclenche pendant la partie.' },
  player: { label: 'Compétence joueur', hint: 'Activée par le joueur depuis les compétences de son commandant.' },
};

function where(field: string): string {
  const [head, index, ...rest] = field.split('.');
  if (head === 'levels' && index !== undefined && /^\d+$/.test(index)) {
    return 'Niveau ' + (Number(index) + 1) + (rest[0] === 'descriptionParams' ? ' · variables' : '');
  }
  return ({
    id: 'Identifiant', displayName: 'Nom affiché', visualKey: 'Clé visuelle', levels: 'Niveaux', cooldownTurns: 'Durée',
    chargeBonusPercent: 'Bonus de charge', descriptionParams: 'Variables', texts: 'Textes',
  } as Record<string, string>)[head] ?? head;
}

function problemPage(field: string) {
  const key = field.split('.')[0];
  if (['id', 'displayName', 'visualKey'].includes(key)) return 0;
  if (key === 'levels') return 2;
  if (key === 'texts' || key === 'descriptionParams') return 3;
  return 1;
}

export function SkillEditor({ target, catalog, onSaved, onDeleted, onDirty, onCancel }: {
  target: SkillEditorTarget;
  catalog: SkillCatalogData;
  onSaved: (saved: SkillSaved) => void;
  onDeleted: (catalog: SkillCatalogData, message: string) => void;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
}) {
  const creating = target.mode === 'create';
  const initial = useMemo(() => target.mode === 'edit' ? skillToDraft(target.entry, target.group) : emptySkillDraft(target.group), [target]);
  const [draft, setDraft] = useState<SkillDraft>(initial);
  const [texts, setTexts] = useState<SkillTextsDraft>(emptySkillTexts);
  const [page, setPage] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const takenIds = useMemo(() => [...catalog.pawnSkillVisuals, ...catalog.activablePlayerSkills]
    .map(entry => entry.id).filter(id => target.mode === 'create' || id !== target.entry.id), [catalog, target]);
  const problems: SkillDraftProblem[] = [
    ...skillDraftProblems(draft, takenIds),
    ...(creating ? skillTextsProblems(texts, draft) : []),
  ];
  const shown = submitted ? problems : undefined;
  const singleFieldError = problems.length === 1 && ['displayName', 'id', 'visualKey'].includes(problems[0].field);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || (creating && Object.values(texts).some(value => value.trim()));
  const names = (list: SkillDraft['descriptionParams']) => list.map(param => param.name).sort().join();
  const variablesChanged = !creating && (names(draft.descriptionParams) !== names(initial.descriptionParams)
    || draft.levels.some((level, index) => names(level.descriptionParams) !== names(initial.levels[index]?.descriptionParams ?? [])));
  const ownTextsOnly = draft.group === 'player' && draft.activationType === 'progressive' && draft.levels.every(level => level.ownDescription);

  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (next: SkillDraft) => { setDraft(next); setError(''); };

  async function save(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (problems.length) {
      setPage(problemPage(problems[0].field));
      requestAnimationFrame(() => {
        const firstError = document.getElementById('skill-errors') ?? document.querySelector<HTMLElement>('.editor-pages [data-field-error]');
        const input = firstError?.closest('label')?.querySelector('input, textarea, select');
        if (input instanceof HTMLElement) input.focus();
        else firstError?.focus();
      });
      setError('');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const input = skillDraftToInput(draft);
      const result = target.mode === 'create'
        ? await skillCatalogClient.create(input)
        : await skillCatalogClient.update(input, target.entry);
      let warning = result.translationPending ? 'Synchronisation des traductions à reprendre : ouvrez le module Traductions pour la relancer.' : undefined;
      try {
        if (target.mode === 'create') {
          const keys = skillTextKeys(input.id);
          await writeTexts([
            { key: keys.name, texts: { en: texts.englishName, fr: input.displayName } },
            { key: keys.description, texts: { en: texts.englishDescription, fr: texts.frenchDescription } },
          ]);
        } else if (input.displayName !== target.entry.displayName) {
          await writeTexts([{ key: target.entry.displayNameKey, texts: { fr: input.displayName } }]);
        }
      } catch (reason) {
        warning = 'Compétence enregistrée, mais ses textes n’ont pas pu être mis à jour : ' + (reason as Error).message
          + ' Complétez-les avec le bouton Traductions.';
      }
      onSaved({
        catalog: result.catalog, id: input.id, warning,
        message: target.mode === 'create'
          ? `« ${input.displayName} » est créée. Assignez-la à un commandant ou à un pion, puis proposez-la en production.`
          : `« ${input.displayName} » est enregistrée.`,
      });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (target.mode !== 'edit') return;
    const { entry } = target;
    if (!window.confirm(`Supprimer définitivement « ${entry.displayName} » (${entry.id}) ?\n\n`
      + 'Ses textes seront retirés des traductions. La suppression est refusée tant que la compétence est assignée.')) return;
    setSaving(true);
    setError('');
    try {
      const result = await skillCatalogClient.remove(entry.id, entry);
      onDeleted(result.catalog, `« ${entry.displayName} » est supprimée.`);
    } catch (reason) {
      setError((reason as Error).message);
      setSaving(false);
    }
  }

  function cancel() {
    if (creating) {
      if (!dirty || window.confirm('Abandonner la compétence en cours de création ?')) onCancel();
      return;
    }
    setDraft(initial);
    setSubmitted(false);
    setError('');
  }

  const summary = target.mode === 'edit' ? skillSummary(target.entry, target.group) : undefined;

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      {target.mode === 'create' ? (
        <div className="rounded-xl border border-teal-600 bg-gradient-to-br from-teal-50 via-white to-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Nouvelle compétence</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{draft.displayName.trim() || 'Compétence sans nom'}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Déclarez les données d’une compétence. Son effet est exécuté par le serveur de jeu, qui l’enregistre sous le même identifiant.
          </p>
          <div className="mt-4">
            <Segmented label="Type de compétence" value={draft.group} disabled={saving}
              options={(['pawn', 'player'] as const).map(group => ({ value: group, ...groupLabels[group] }))}
              onChange={group => change({ ...emptySkillDraft(group), id: draft.id, displayName: draft.displayName, visualKey: draft.visualKey })} />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-4 surface p-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">{groupLabels[target.group].label}</p>
            <h2 className="mt-1 truncate text-xl font-semibold tracking-tight text-slate-900">{target.entry.displayName}</h2>

            {summary && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone={target.group === 'pawn' ? 'sky' : 'amber'}>{target.group === 'pawn' ? 'Pion' : 'Joueur'}</Badge>
                <Badge>{summary.mode}</Badge>
                <Badge>{summary.timing}</Badge>
                {summary.charge && <Badge tone="rose">Charge</Badge>}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass.secondary} disabled={saving} onClick={async () => {
              await navigator.clipboard.writeText(JSON.stringify(target.entry, null, 2));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}>
              <Icon name={copied ? 'check' : 'upload'} className="size-4" /> {copied ? 'JSON copié' : 'Copier le JSON'}
            </button>
            <button type="button" className={buttonClass.danger} disabled={saving} onClick={remove}>
              <Icon name="trash" className="size-4" /> Supprimer
            </button>
          </div>
        </div>
      )}

      {shown && problems.length > 0 && !singleFieldError && (
        <div id="skill-errors" tabIndex={-1} role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-rose-800"><Icon name="warning" className="size-4" /> À corriger</p>
          <ul className="mt-2 space-y-1 text-xs text-rose-800">
            {problems.map((problem, index) => <li key={index}><button type="button" className="text-left underline" onClick={() => {
              setPage(problemPage(problem.field));
              requestAnimationFrame(() => document.querySelector('.editor-pages')?.scrollIntoView({ block: 'center' }));
            }}>{where(problem.field)} · {problem.message}</button></li>)}
          </ul>
        </div>
      )}

      <EditorPages selection={[page, setPage]} pages={[
        { name: 'Identité', errors: shown?.filter(p => problemPage(p.field) === 0).length, content: <Panel icon="identity" title="Identité" description="Nom et repères partagés avec le client et le serveur de jeu.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom affiché" className="col-span-full" required hint="Utilisé dans la traduction française.">
            <input className={inputClass + invalidClass(shown, 'displayName')} maxLength={120} disabled={saving} value={draft.displayName}
              placeholder="Fusion des attaques de mêlée" onChange={event => change({ ...draft, displayName: event.target.value })} />
            <FieldError problems={shown} field="displayName" />
          </Field>
          <details className="report-details col-span-full space-y-3" open={creating || !!shown?.some(p => ['id', 'visualKey'].includes(p.field))}>
            <summary>Identifiant et clé visuelle</summary>
          <Field label="Identifiant" required={creating}
            hint={creating ? 'Le serveur enregistre le handler sous cet ID exact. Il ne pourra plus changer.' : 'Fixé à la création : le serveur et les assignations s’y réfèrent.'}>
            {creating ? (
              <input className={inputClass + ' font-mono' + invalidClass(shown, 'id')} maxLength={120} disabled={saving} value={draft.id} spellCheck={false}
                placeholder="melee-attack-fusion" onChange={event => change(withSkillId(draft, event.target.value.trim()))} />
            ) : (
              <div className={inputClass + ' flex items-center gap-2 font-mono text-slate-600'}>
                <Icon name="shield" className="size-4 shrink-0 text-slate-600" /><span className="truncate">{draft.id}</span>
              </div>
            )}
            <FieldError problems={shown} field="id" />
          </Field>
          <Field label="Clé visuelle" required hint="Clé de l’icône dans le jeu. Par défaut, l’identifiant.">
            <input className={inputClass + ' font-mono' + invalidClass(shown, 'visualKey')} maxLength={120} disabled={saving} value={draft.visualKey}
              spellCheck={false} onChange={event => change({ ...draft, visualKey: event.target.value.trim() })} />
            <FieldError problems={shown} field="visualKey" />
          </Field>
          </details>
        </div>
      </Panel> },
        { name: 'Comportement', errors: shown?.filter(p => problemPage(p.field) === 1).length, content: <Panel icon={draft.group === 'pawn' ? 'shield' : 'crown'} title="Comportement"
        description={draft.group === 'pawn' ? 'Moment où le serveur déclenche la compétence et forme de sa progression.'
          : 'Progression et disponibilité de la compétence une fois activée par le joueur.'}>
        {draft.group === 'pawn' && (
          <Segmented label="Phase de déclenchement" value={draft.triggerPhase} disabled={saving}
            options={pawnSkillTriggerPhases.map(phase => ({ value: phase, ...triggerPhaseLabels[phase] }))}
            onChange={triggerPhase => change({ ...draft, triggerPhase })} />
        )}
        <Segmented label="Progression" value={draft.activationType} disabled={saving}
          options={[
            ...(['single', 'progressive'] as const).map(value => ({ value, ...activationLabels[value] })),
            ...(initial.activationType === 'legacy' ? [{ value: 'legacy' as const, ...activationLabels.legacy }] : []),
          ]}
          onChange={activationType => change(withActivationType(draft, activationType))} />
        {draft.group === 'pawn' && (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
              <input type="checkbox" className="mt-0.5 accent-teal-700" disabled={saving} checked={draft.charge}
                onChange={event => change({ ...draft, charge: event.target.checked })} />
              <span>
                Compétence de charge
                <span className="block text-xs text-slate-600">Enregistrée avec <code className="text-slate-600">kind: "charge"</code>, comme les charges lourde et pénétrante.</span>
              </span>
            </label>
            {(draft.charge || draft.chargeBonusPercent !== '') && (
              <Field label="Bonus de charge (%)" hint="Optionnel. Laissez vide si le serveur ne le lit pas.">
                <input type="number" min="0" max="100" step="any" disabled={saving} value={draft.chargeBonusPercent}
                  className={inputClass + invalidClass(shown, 'chargeBonusPercent')}
                  onChange={event => change({ ...draft, chargeBonusPercent: event.target.value })} />
                <FieldError problems={shown} field="chargeBonusPercent" />
              </Field>
            )}
          </div>
        )}
        {draft.group === 'player' && (draft.activationType === 'progressive' ? (
          <p className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-xs text-slate-600">
            Une compétence progressive est permanente : chaque niveau acheté reste actif jusqu’à la fin de la partie.
          </p>
        ) : (
          <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Segmented label="Durée" value={draft.duration} disabled={saving}
              options={[
                { value: 'permanent', label: 'Permanente', hint: 'Activée une fois, effet jusqu’à la fin de la partie.' },
                { value: 'cooldown', label: 'Réactivable', hint: 'Utilisable de nouveau après un délai.' },
              ]}
              onChange={duration => change({ ...draft, duration })} />
            {draft.duration === 'cooldown' && (
              <Field label="Délai de réactivation" required hint="En tours. Ce n’est pas une durée d’effet.">
                <input type="number" min="1" max="99" step="1" disabled={saving} value={draft.cooldownTurns}
                  className={inputClass + invalidClass(shown, 'cooldownTurns')}
                  onChange={event => change({ ...draft, cooldownTurns: event.target.value })} />
                <FieldError problems={shown} field="cooldownTurns" />
              </Field>
            )}
          </div>
        ))}
      </Panel> },
        { name: 'Niveaux', errors: shown?.filter(p => problemPage(p.field) === 2).length, content: <Panel icon="stats" title="Niveaux"
        description={draft.group === 'pawn'
          ? 'Un coût et un seuil d’influence rendent le niveau achetable en partie. Sans eux, il peut seulement être attribué au départ.'
          : 'Chaque niveau s’achète avec des SP une fois le seuil d’influence atteint.'}
        aside={<Badge>{draft.levels.length} niveau{draft.levels.length > 1 ? 'x' : ''}</Badge>}>
        <SkillLevelsEditor draft={draft} onChange={change} problems={shown} disabled={saving} />
      </Panel> },
        { name: 'Textes', errors: shown?.filter(p => problemPage(p.field) === 3).length, content: <Panel icon="languages" title="Textes"
        description="Une variable {nom} placée dans la description affiche une valeur de la compétence. Les textes doivent utiliser exactement ces variables.">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">Variables de la description</p>
          {ownTextsOnly && draft.descriptionParams.length === 0
            ? <p className="text-xs text-slate-600">Chaque niveau a son propre texte : la description générale n’est pas affichée.</p>
            : <SkillParamsEditor params={draft.descriptionParams} options={skillSourceOptions(draft)} field="descriptionParams"
                problems={shown} disabled={saving} onChange={descriptionParams => change({ ...draft, descriptionParams })} />}
        </div>
        {target.mode === 'create'
          ? <NewSkillTexts draft={draft} texts={texts} onTexts={value => { setTexts(value); setError(''); }} problems={shown} disabled={saving} />
          : <>
            {variablesChanged && (
              <p className="flex items-start gap-2 rounded-xl border border-teal-600 bg-teal-50 px-3 py-2.5 text-xs text-teal-800">
                <Icon name="warning" className="mt-px size-3.5 shrink-0" />
                Les variables changent : après l’enregistrement, adaptez les descriptions dans Traductions
                ({draft.descriptionParams.length ? draft.descriptionParams.map(param => '{' + param.name + '}').join(', ') : 'aucune variable'}).
              </p>
            )}
            <SkillTextsStatus entry={target.entry} />
          </>}
      </Panel> },
      ]} />

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-md backdrop-blur">
        <p role={error ? 'alert' : 'status'} className={'min-w-0 flex-1 whitespace-pre-line text-xs ' + (error ? 'text-rose-800' : dirty ? 'text-teal-800' : 'text-slate-600')}>
          {error || (dirty ? 'Modifications non enregistrées.' : creating ? 'Remplissez la fiche puis créez la compétence.' : 'Aucune modification.')}
        </p>
        <div className="flex gap-2">
          <button type="button" className={buttonClass.secondary} disabled={saving || (!creating && !dirty)} onClick={cancel}>
            {creating ? 'Annuler' : 'Rétablir'}
          </button>
          <button type="submit" className={buttonClass.primary} disabled={saving || (!creating && !dirty)}>
            <Icon name={creating ? 'plus' : 'check'} className="size-4" />
            {saving ? 'Enregistrement…' : creating ? 'Créer la compétence' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </form>
  );
}