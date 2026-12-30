import { useState } from 'react';
import { textProblem, type TranslationCommand, type TranslationEdit } from '@game-data/domain';
import type { TranslationRow } from '@game-data/presentation';
import { Icon } from '../ui-kit';

type Draft = Record<string, TranslationEdit>;

export function TranslationEditor({ row, language, busy, onDirty, onSave, onNext, onPrevious, error }: {
  row: TranslationRow; language: string; busy: boolean; onDirty: (dirty: boolean) => void;
  onSave: (command: TranslationCommand, advance: boolean) => void;
  onNext?: () => void; onPrevious?: () => void; error: string;
}) {
  const { entry, code } = row;
  const codes = code === 'en' ? ['en'] : ['en', code];
  const initial: Draft = Object.fromEntries(codes.map(lang => {
    const original = entry.texts[lang];
    return [lang, { value: original?.value ?? '', locked: original?.locked ?? false, reviewed: original?.reviewed ?? false }];
  }));
  const [draft, setDraft] = useState(initial);
  const [samples, setSamples] = useState<Record<string, string>>({});
  const changes = Object.fromEntries(codes.filter(lang =>
    JSON.stringify(initial[lang]) !== JSON.stringify(draft[lang])).map(lang => [lang, draft[lang]]));
  const changed = Object.keys(changes).length > 0;
  const valid = codes.every(lang => !textProblem(entry, draft[lang].value));
  const canSave = changed && valid && !busy;

  function update(lang: string, patch: Partial<TranslationEdit>) {
    const cell = { ...draft[lang], ...patch };
    const next = { ...draft, [lang]: cell };
    if (patch.value !== undefined) {
      cell.reviewed = false;
      cell.locked = lang !== 'en' && !!cell.value.trim();
      if (lang === 'en' && code !== 'en') next[code] = { ...next[code], reviewed: false };
    }
    setDraft(next);
    onDirty(JSON.stringify(next) !== JSON.stringify(initial));
  }

  function save(advance: boolean) {
    if (canSave) onSave({ type: 'edit', key: entry.key, changes }, advance);
  }

  return <section className="tr-editor tr-panel" aria-label="Éditeur" onKeyDown={event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      save(event.shiftKey);
    }
  }}>
    <div className="tr-editor-top">
      <div className="tr-line">
        <h3>{language}</h3>
        {changed && <span className="tr-tag review">Non enregistré</span>}
        <div className="tr-end">
          <button type="button" aria-label="Clé précédente" disabled={!onPrevious || busy} onClick={onPrevious}>↑</button>
          <button type="button" aria-label="Clé suivante" disabled={!onNext || busy} onClick={onNext}>↓</button>
        </div>
      </div>
      <code>{entry.key}</code>
      <small>{entry.context || 'Sans contexte'}</small>
    </div>
    <div className="tr-edit-body">
      {codes.map(lang => {
        const cell = draft[lang];
        const problem = textProblem(entry, cell.value);
        const label = lang === 'en' ? 'Anglais' : language;
        return <div key={lang} className="tr-cell">
          <div className="tr-line">
            <label htmlFor={'tr-' + lang}><b>{lang.toUpperCase()}</b> {label}</label>
            {lang === 'en' && <small>Référence</small>}
            <small className="tr-end">{cell.value.length} / 5000</small>
          </div>
          <textarea id={'tr-' + lang} lang={lang} dir="auto" maxLength={5000} disabled={busy}
            rows={Math.min(7, Math.max(2, Math.ceil(cell.value.length / 43)))} value={cell.value}
            placeholder="Saisir le texte…" aria-invalid={!!problem}
            onChange={event => update(lang, { value: event.target.value })} />
          {problem && <p role="alert">{problem}</p>}
          <div className="tr-line tr-meta">
            <label><input type="checkbox" checked={cell.reviewed} disabled={busy || !!problem || !cell.value.trim() || !draft.en.value.trim()}
              onChange={event => update(lang, { reviewed: event.target.checked })} /> Validé</label>
            {lang !== 'en' && <label title="Interdire le remplacement de ce texte par un import">
              <input type="checkbox" checked={cell.locked} disabled={busy || !cell.value.trim()}
                onChange={event => update(lang, { locked: event.target.checked })} /> Protéger des imports
            </label>}
            {entry.texts[lang]?.origin === 'agent' && <small>Agent</small>}
          </div>
        </div>;
      })}
      {draft.en.value.trim() !== initial.en.value && <p className="tr-note">Changer l’anglais remet les autres langues en relecture.</p>}
      {entry.variables.length > 0 && <div className="tr-sample">
        <h4>Aperçu avec des valeurs d’exemple</h4>
        {entry.variables.map(variable => <label key={variable}>
          <code>{'{' + variable + '}'}</code>
          <input value={samples[variable] ?? '10'} maxLength={20} disabled={busy}
            onChange={event => setSamples({ ...samples, [variable]: event.target.value })} />
        </label>)}
        <p dir="auto">{draft[code].value.replace(/\{(\w+)\}/g, (_, key) => samples[key] ?? '10') || 'Traduction vide'}</p>
      </div>}
      {error && <p role="alert">{error}</p>}
    </div>
    <footer>
      <button type="button" disabled={!changed || busy} onClick={() => { setDraft(initial); onDirty(false); }}>Annuler</button>
      <button type="button" className="tr-end" disabled={!canSave || !onNext} onClick={() => save(true)}
        title="Enregistrer et passer à la clé suivante (Ctrl + Maj + Entrée)">Enregistrer et avancer</button>
      <button type="button" className="primary" disabled={!canSave} onClick={() => save(false)} title="Ctrl + Entrée">
        <Icon name="check" className="size-4" />Enregistrer</button>
    </footer>
  </section>;
}