import { useEffect, useMemo, useState } from 'react';
import { TranslationsPresenter, states, groupNames, type TranslationFilter } from '@game-data/presentation';
import type { TranslationCatalogData, TranslationCommand } from '@game-data/domain';
import { fetchTranslations } from '../../adapters/HttpTranslations';
import { Icon } from '../ui-kit';
import { TranslationEditor } from './TranslationEditor';
import { TranslationDialog, type DialogMode } from './TranslationDialog';
import './translations.css';

const status = { missing: 'Vide', done: 'Validé', review: 'À relire', invalid: 'À corriger' };

export function TranslationsView({ dirty, onDirty }: { dirty: boolean; onDirty: (value: boolean) => void }) {
  const [data, setData] = useState<TranslationCatalogData>();
  const [target, setTarget] = useState('fr');
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState<TranslationFilter>('all');
  const [selection, setSelection] = useState('');
  const [modal, setModal] = useState<DialogMode>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [discard, setDiscard] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const presenter = useMemo(() => data && new TranslationsPresenter(data), [data]);
  useEffect(() => {
    let current = true;
    fetchTranslations().then(result => { if (current) setData(result); })
      .catch(() => { if (current) setError('Catalogue indisponible. Vérifiez le serveur du Studio.'); });
    return () => { current = false; };
  }, [attempt]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);

  if (!data || !presenter) return <div className="tr-workspace tr-empty">{error || 'Chargement des traductions…'}
    {error && <button onClick={() => { setError(''); setAttempt(attempt + 1); }}>Réessayer</button>}</div>;

  const rows = presenter.rows(target, search, group, filter);
  const active = rows.find(row => row.id === selection) ?? rows[0];
  const index = rows.indexOf(active);
  const allMissing = presenter.rows('*', '', '', 'missing').length;
  const counts = presenter.rows(target);
  const filled = counts.filter(row => row.state !== 'missing').length;
  const reviewed = counts.filter(row => row.state === 'done').length;
  const pct = counts.length ? Math.round(filled * 100 / counts.length) : 0;
  const groups = Object.entries(groupNames);
  const names = Object.fromEntries(data.languages.map(lang => [lang.code, lang.name]));
  const isEnglish = target === 'en';

  function navigate(action: () => void, preserveSelection = false) {
    if (busy || (dirty && !window.confirm('Abandonner les modifications non enregistrées ?'))) return;
    if (dirty) setDiscard(value => value + 1);
    onDirty(false);
    setError('');
    if (!preserveSelection) setSelection('');
    action();
  }
  function reset() { setSearch(''); setGroup(''); setFilter('all'); }

  function go(id: string) {
    if (id === active?.id) return;
    navigate(() => {
      setSelection(id);
      requestAnimationFrame(() => document.getElementById('tr-row-' + id)?.scrollIntoView({ block: 'nearest' }));
    });
  }

  async function save(command: TranslationCommand, advance = false) {
    if (busy || !data) return;
    setError(''); setBusy(true);
    try {
      const updated = await fetchTranslations(data.revision, command);
      setData(updated);
      setModal(undefined);
      onDirty(false);
      if (command.type === 'language') {
        reset(); setTarget(updated.languages.at(-1)!.code); setSelection('');
      } else if (command.type === 'key') {
        reset();
        const code = target === '*' ? 'fr' : target;
        setTarget(code); setSelection(code + ':' + command.key.trim());
      } else if (command.type === 'import') {
        reset(); setTarget(command.language); setFilter('agent'); setSelection('');
      } else {
        const nextRows = new TranslationsPresenter(updated).rows(target, search, group, filter);
        const id = (advance && rows[index + 1]?.id) || active.id;
        setSelection(nextRows.some(row => row.id === id) ? id : nextRows[Math.min(index, nextRows.length - 1)]?.id ?? '');
      }
      requestAnimationFrame(() => document.querySelector('.tr-row[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }));
      setNotice(command.type === 'import' ? command.proposals.length + ' propositions importées' : 'Enregistré dans le Studio');
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="tr-workspace">
    <div className="tr-heading">
      <div>
        <div className="tr-kicker">Catalogue interne · {data.entries.length} clés · {data.languages.length} langues</div>
        <h2>Réviser les textes du jeu</h2>
      </div>
      <div className="tr-actions">
        <button onClick={() => navigate(() => setModal('batch'), true)}><Icon name="upload" className="size-4" />Lot de traductions</button>
        <button onClick={() => navigate(() => setModal('language'), true)}><Icon name="languages" className="size-4" />Ajouter une langue</button>
        <button className="primary" onClick={() => navigate(() => setModal('key'), true)}><Icon name="plus" className="size-4" />Nouvelle clé</button>
      </div>
    </div>

    <div className="tr-summary tr-panel">
      <div className="tr-language">
        <span className="tr-abbr">{target === '*' ? '∗' : target.split('-')[0].toUpperCase()}</span>
        <label>Langue de travail
          <select aria-label="Langue de travail" value={target} onChange={event => {
            const code = event.target.value;
            navigate(() => { setTarget(code); reset(); });
          }}>
            {data.languages.map(lang => <option key={lang.code} value={lang.code}>
              {lang.name} · {lang.code}{lang.code === 'en' ? ' (référence)' : ''}
            </option>)}
            <option value="*">Toutes les langues</option>
          </select>
        </label>
      </div>
      <div className="tr-progress">
        <div className="tr-line"><span>Textes renseignés</span><strong className="tr-end">{filled} / {counts.length} · {pct} %</strong></div>
        <div className="tr-track"><i style={{ width: pct + '%' }} /></div>
      </div>
      <div className="tr-count"><strong>{reviewed}</strong><small>Validés</small></div>
      <button className="tr-missing" aria-pressed={target === '*' && filter === 'missing'}
        onClick={() => navigate(() => { reset(); setTarget('*'); setFilter('missing'); })}>
        <strong>{allMissing}</strong><span>Textes vides<small>Toutes les langues ↗</small></span>
      </button>
    </div>

    <div className="tr-grid">
      <section className="tr-list tr-panel" aria-label="Catalogue">
        <div className="tr-filters">
          <div className="tr-search">
            <Icon name="search" className="size-4" />
            <input type="search" aria-label="Rechercher" placeholder="Rechercher une clé ou un texte…" value={search}
              onChange={e => { const query = e.target.value; navigate(() => setSearch(query)); }} />
          </div>
          <select aria-label="Domaine" value={group} onChange={e => { const g = e.target.value; navigate(() => setGroup(g)); }}>
            <option value="">Tous les domaines</option>
            {groups.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
          <select aria-label="État" value={filter} onChange={e => {
            const f = e.target.value as TranslationFilter;
            navigate(() => setFilter(f));
          }}>
            {Object.entries(states).map(([id, label]) => <option key={id} value={id}>{id === 'all' ? 'Tous les états' : label}</option>)}
          </select>
        </div>
        <div className="tr-columns">
          <span>Texte · {rows.length}</span><span>Anglais</span><span>{target === '*' ? 'Langue' : isEnglish ? 'Français' : names[target]}</span><span>État</span>
        </div>
        <div className="tr-scroll">
          {rows.map(row => {
            const translation = row.entry.texts[isEnglish ? 'fr' : row.code];
            return <button key={row.id} id={'tr-row-' + row.id} className="tr-row" aria-pressed={active?.id === row.id}
              onClick={() => go(row.id)} title={row.entry.key}>
              <span><b>{row.entry.context || row.entry.key}</b><code>{row.entry.key}</code></span>
              <span lang="en">{row.entry.texts.en?.value || <i>Vide</i>}</span>
              <span dir="auto">{target === '*' && <b>{row.code.toUpperCase()} </b>}{translation?.value || <i>Vide</i>}</span>
              <span className={'tr-tag ' + row.state}>{status[row.state]}</span>
            </button>;
          })}
          {!rows.length && <div className="tr-empty">
            <Icon name={filter === 'missing' ? 'check' : 'search'} className="size-7" />
            <h3>{filter === 'missing' ? 'Aucun texte vide dans cette sélection' : 'Aucun résultat'}</h3>
            <button onClick={() => navigate(reset)}>Effacer les filtres</button>
          </div>}
        </div>
      </section>
      {active ? <TranslationEditor key={active.id + ':' + data.revision + ':' + discard} row={active} language={names[active.code]}
        busy={busy} onDirty={onDirty} onSave={save} error={modal ? '' : error}
        onPrevious={index > 0 ? () => go(rows[index - 1].id) : undefined}
        onNext={index + 1 < rows.length ? () => go(rows[index + 1].id) : undefined} />
        : <div className="tr-empty tr-panel"><Icon name="languages" className="size-8" />Sélectionnez une clé à modifier.</div>}
    </div>
    {modal && <TranslationDialog initialGroup={group} mode={modal} presenter={presenter} busy={busy} target={target} error={error}
      submit={save} close={() => { setModal(undefined); setError(''); }} />}
    {notice && <div role="status" className="tr-toast"><Icon name="check" className="size-4" />{notice}</div>}
  </div>;
}