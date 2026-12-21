import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TranslationCommand } from '@game-data/domain';
import { groupNames, type ImportRow, type TranslationsPresenter } from '@game-data/presentation';
import { Icon } from '../ui-kit';

export type DialogMode = 'language' | 'key' | 'batch';

export function TranslationDialog({ initialGroup, mode, presenter, target, busy, error, close, submit }: {
  initialGroup: string; mode: DialogMode; presenter: TranslationsPresenter; target: string; busy: boolean;
  error: string; close: () => void; submit: (command: TranslationCommand) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [issue, setIssue] = useState('');
  const [filename, setFilename] = useState('');
  const [reading, setReading] = useState(false);
  const [language, setLanguage] = useState(target === '*' || target === 'en' ? 'fr' : target);
  const languages = presenter.data.languages.filter(lang => lang.code !== 'en');
  const [group, setGroup] = useState(initialGroup);
  const [missingOnly, setMissingOnly] = useState(false);
  const batch = presenter.exportBatch(language, group, missingOnly);

  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(batch, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.download = 'sba-' + language + (group ? '-' + group : '') + '.json';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function load(file?: File) {
    setIssue('');
    setRows([]);
    setSelected(new Set());
    setFilename(file?.name ?? '');
    if (!file) return;
    setReading(true);
    try {
      if (file.size > 8000000) throw new Error('Choisissez un lot de moins de 8 Mo.');
      const proposals = presenter.preview(language, await file.text());
      setRows(proposals);
      if (!proposals.length) setIssue('Ce lot ne contient aucune proposition.');
      setSelected(new Set(proposals.filter(p => !p.problem).map(p => p.key)));
    } catch (reason) {
      setIssue(reason instanceof SyntaxError ? 'Ce fichier JSON est illisible.' : String((reason as Error).message));
    } finally { setReading(false); }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (name: string) => String(data.get(name) ?? '').trim();
    if (mode === 'language') submit({ type: 'language', code: get('code'), name: get('name') });
    if (mode === 'key') submit({ type: 'key', key: get('key'), context: get('context'), english: get('english') });
    if (mode === 'batch') submit({ type: 'import', language,
      proposals: rows.filter(row => !row.problem && selected.has(row.key))
        .map(({ key, value, targetVersion, englishVersion }) => ({ key, value, targetVersion, englishVersion })),
    });
  }

  return <dialog ref={ref} aria-labelledby="tr-dialog-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={send}>
      <div className="tr-line">
        <h3 id="tr-dialog-title">{{ language: 'Ajouter une langue', key: 'Nouvelle clé', batch: 'Traductions par agent' }[mode]}</h3>
        <button type="button" className="tr-end" aria-label="Fermer" disabled={busy} onClick={close}><Icon name="close" /></button>
      </div>
      <fieldset disabled={busy}>
        {mode === 'language' && <>
          <p>Les {presenter.data.entries.length} clés du catalogue seront disponibles avec des traductions vides.</p>
          <label>Code de langue<input required name="code" placeholder="es, pt-BR, zh-Hans…" maxLength={32} /></label>
          <label>Nom dans la langue d’origine<input required name="name" placeholder="Español" maxLength={60} /></label>
        </>}
        {mode === 'key' && <>
          <label>Domaine<select value={group} required onChange={event => setGroup(event.target.value)}>
            <option value="">Choisir un domaine</option>
            {Object.entries(groupNames).map(([id, name]) => <option key={id} value={id}>{name} · {id}</option>)}
          </select></label>
          <label>Clé permanente<input required name="key" key={group} defaultValue={group ? group + '.' : ''}
            pattern={(group || '[a-z]+') + '[.].+'} placeholder="menu.play" maxLength={200} /></label>
          <label>Contexte<input name="context" placeholder="Menu principal · bouton de lancement" maxLength={300} /></label>
          <label>Référence anglaise<textarea name="english" maxLength={5000} rows={3} placeholder="Play" /></label>
          <p>Les variables entre accolades définissent les paramètres de la clé. Vous pouvez aussi créer une clé vide sans paramètre.</p>
        </>}
        {mode === 'batch' && <>
          <label>Langue cible<select value={language} disabled={reading} onChange={event => {
            setLanguage(event.target.value); setFilename(''); setIssue(''); setRows([]); setSelected(new Set());
          }}>{languages.map(l => <option value={l.code} key={l.code}>{l.name} · {l.code}</option>)}</select></label>
          <label>Domaine à exporter<select value={group} onChange={event => setGroup(event.target.value)}>
            <option value="">Tous les domaines</option>
            {Object.entries(groupNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Textes à exporter<select value={missingOnly ? 'missing' : 'all'}
            onChange={event => setMissingOnly(event.target.value === 'missing')}>
            <option value="all">Vides et à relire</option><option value="missing">Textes vides uniquement</option>
          </select></label>
          <p>Les textes validés, protégés ou sans référence anglaise exploitable sont exclus.</p>
          <button type="button" onClick={download} disabled={!batch.proposals.length}>↓ Exporter le lot JSON ({batch.proposals.length})</button>
          <p>Demandez à l’agent de traduire <code>english</code> dans <code>value</code> sans changer les variables ni les versions. Importez sa réponse pour vérifier chaque proposition.</p>
          <label>Importer le fichier complété<input key={language} type="file" accept=".json,application/json" disabled={reading}
            onChange={event => { void load(event.target.files?.[0]); event.target.value = ''; }} /></label>
          {filename && <small>{reading ? 'Lecture de ' : 'Lot chargé · '}{filename}</small>}
          {rows.length > 0 && <>
            <div className="tr-line"><strong>{selected.size} / {rows.length} retenues</strong>
              <button type="button" className="tr-end" onClick={() => setSelected(new Set(selected.size ? [] : rows.filter(r => !r.problem).map(r => r.key)))}>
                {selected.size ? 'Tout désélectionner' : 'Tout sélectionner'}</button>
            </div>
            <div className="tr-import">{rows.map((row, i) => <label key={i}>
              <input type="checkbox" disabled={!!row.problem} checked={selected.has(row.key)} onChange={event => {
                const next = new Set(selected);
                if (event.target.checked) next.add(row.key); else next.delete(row.key);
                setSelected(next);
              }} />
              <span><code>{row.key}</code><small>{row.previous || 'Vide'}</small>{row.value}
                {row.problem && <strong>{row.problem}</strong>}</span>
            </label>)}</div>
          </>}
        </>}
      </fieldset>
      {(issue || error) && <p role="alert">{issue || error}</p>}
      <footer>
        <button type="button" disabled={busy} onClick={close}>Annuler</button>
        <button type="submit" className="primary" disabled={busy || reading || (mode === 'batch' && !selected.size)}>
          {{ language: 'Ajouter la langue', key: 'Créer la clé', batch: 'Importer en relecture' }[mode]}
        </button>
      </footer>
    </form>
  </dialog>;
}
