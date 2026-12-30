import { useState, type FormEvent } from 'react';
import { skillTextKeys, type TranslationCatalogData } from '@game-data/domain';
import { fetchTranslations } from '../../adapters/HttpTranslations';
import { ContentTranslations } from './ContentTranslations';
import { Field, inputClass } from '../ui-kit';

export function PrepareTranslations({ skill = false, onCreated }: {
  skill?: boolean; onCreated?: (data: TranslationCatalogData) => void;
}) {
  const [kind, setKind] = useState<'puzzle' | 'objective' | 'skill'>(skill ? 'skill' : 'puzzle');
  const [created, setCreated] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keys = skillTextKeys(created);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const get = (field: string) => String(values.get(field) ?? '').trim();
    setBusy(true);
    setError('');
    try {
      const current = await fetchTranslations();
      const result = await fetchTranslations(current.revision, {
        type: 'prepare', kind, id: get('id'), english: get('english'), description: get('description'),
      });
      setCreated(get('id'));
      onCreated?.(result);
      form.reset();
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <details className="rounded-xl border border-teal-600 bg-teal-50 p-3 text-sm">
    <summary className="cursor-pointer font-semibold text-teal-800">{skill ? 'Préparer les textes d’une compétence' : 'Ajouter un titre ou un objectif'}</summary>
    <p className="my-3 text-xs leading-5 text-slate-600">Crée les clés de traduction dans le Studio. La configuration du jeu reste inchangée.</p>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-3">
        {!skill && <Field label="Type de texte"><select className={inputClass} value={kind}
          onChange={event => setKind(event.target.value === 'objective' ? 'objective' : 'puzzle')}>
          <option value="puzzle">Titre de puzzle</option><option value="objective">Objectif partagé</option>
        </select></Field>}
        <Field label="Identifiant" required>
          <input required className={inputClass} name="id" maxLength={120} placeholder={skill ? 'heavy-charge' : kind === 'puzzle' ? 'puzzle-9' : 'destroy-attacks'} />
        </Field>
        <Field label={kind === 'objective' ? 'Objectif anglais' : 'Nom anglais'}>
          <input name="english" maxLength={5000} className={inputClass} placeholder={kind === 'objective' ? 'Survive {turns} turns' : 'À compléter'} />
        </Field>
        {skill && <Field label="Description anglaise">
          <textarea name="description" rows={3} className={inputClass} maxLength={5000} placeholder="Gain {amount} power." />
        </Field>}
        {kind !== 'puzzle' && <p className="text-xs text-slate-600">Précisez les variables entre accolades dès la création.</p>}
        <button type="submit" className="tr-open">{busy ? 'Enregistrement…' : skill ? 'Créer les deux clés' : 'Créer la clé'}</button>
      </fieldset>
    </form>
    {error && <p className="mt-2 text-rose-800" role="alert">{error}</p>}
    {created && <div className="mt-3 space-y-2"><p role="status" className="break-all text-emerald-800">{created} · Textes ajoutés</p>
      {skill && <ContentTranslations title={created} fields={[{ key: keys.name, label: 'Nom' }, { key: keys.description, label: 'Description' }]} />}
    </div>}
  </details>;
}