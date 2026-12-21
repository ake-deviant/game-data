import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { commanderTextKeys, type TranslationCatalogData, type TranslationCommand } from '@game-data/domain';
import { TranslationsPresenter } from '@game-data/presentation';
import { fetchTranslations } from '../../adapters/HttpTranslations';
import { Icon } from '../ui-kit';
import { TranslationEditor } from './TranslationEditor';
import './translations.css';

type Field = { key: string; label: string };
type Props = { title: string; fields: Field[]; onSaved?: (data: TranslationCatalogData) => void };

export function CommanderTranslations({ id, name }: { id: string; name: string }) {
  const keys = commanderTextKeys(id);
  return <ContentTranslations title={name || id} fields={[
    { key: keys.name, label: 'Nom' }, { key: keys.description, label: 'Description' },
  ]} />;
}

export function ContentTranslations(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="tr-open" aria-label={'Traduire ' + props.title} onClick={() => setOpen(true)}>
      <Icon name="languages" className="size-4" /> Traductions
    </button>
    {open && createPortal(<Sheet {...props} close={() => setOpen(false)} />, document.body)}
  </>;
}

function Sheet({ title, fields, onSaved, close }: Props & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<TranslationCatalogData>();
  const [target, setTarget] = useState('fr');
  const [index, setIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    let live = true;
    fetchTranslations().then(result => { if (live) setData(result); })
      .catch(reason => { if (live) setError(reason.message); });
    return () => { live = false; modal.close(); };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const rows = data ? new TranslationsPresenter(data).rows(target) : [];
  const available = fields.flatMap(field => {
    const row = rows.find(item => item.entry.key === field.key);
    return row ? [{ ...field, row }] : [];
  });
  const active = available[index];
  function navigate(action: () => void) {
    if (busy || (dirty && !window.confirm('Abandonner la traduction non enregistrée ?'))) return;
    setDirty(false);
    setError('');
    setNotice('');
    action();
  }
  async function save(command: TranslationCommand, advance: boolean) {
    if (!data || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await fetchTranslations(data.revision, command);
      setData(updated);
      setDirty(false);
      setNotice('Enregistré dans le Studio');
      if (advance && index + 1 < available.length) setIndex(index + 1);
      onSaved?.(updated);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <dialog className="tr-sheet" ref={ref} aria-label={'Traductions · ' + title}
    onCancel={event => { event.preventDefault(); navigate(close); }}>
    <div className="tr-workspace">
      <div className="tr-sheet-head">
        <div className="tr-line">
          <div className="min-w-0"><div className="tr-kicker">Traductions · Fiche</div>
            <h3 className="truncate">{title}</h3></div>
          <select className="tr-end" aria-label="Langue cible" disabled={busy || !data} value={target}
            onChange={event => { const code = event.target.value; navigate(() => setTarget(code)); }}>
            {data?.languages.map(lang => <option value={lang.code} key={lang.code}>{lang.name} · {lang.code}</option>)}
          </select>
          <button type="button" disabled={busy} aria-label="Fermer les traductions" onClick={() => navigate(close)}>
            <Icon name="close" className="size-4" /></button>
        </div>
        <div className="tr-line tr-sheet-tabs">
          {available.map(({ key, label, row }, pos) => <button key={key} type="button" aria-pressed={pos === index}
            disabled={busy} onClick={() => { if (pos !== index) navigate(() => setIndex(pos)); }}>
            {label}<span className={'tr-tag ' + row.state}>
              {{ missing: 'Vide', done: 'Validé', review: 'À relire', invalid: 'À corriger' }[row.state]}
            </span>
          </button>)}
        </div>
      </div>
      {active && data ? <TranslationEditor key={active.row.id + ':' + data.revision}
        row={active.row} language={data.languages.find(l => l.code === target)!.name}
        onDirty={value => { setDirty(value); setNotice(''); }} busy={busy} error={error} onSave={save}
        onPrevious={index ? () => navigate(() => setIndex(index - 1)) : undefined}
        onNext={index + 1 < available.length ? () => navigate(() => setIndex(index + 1)) : undefined} />
        : <p className="p-5" role="status">{error || (data ? 'Enregistrez d’abord la fiche dans le catalogue.' : 'Chargement…')}</p>}
      {notice && <p className="tr-saved" role="status">{notice}</p>}
    </div>
  </dialog>;
}
