import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  findSkill, skillEntries, skillSummary,
  type SkillCatalogData, type SkillCatalogEntry, type SkillGroup,
} from '@game-data/presentation';
import { skillCatalogClient } from '../adapters/HttpSkillCatalog';
import { Icon, inputClass } from './ui-kit';
import { SkillEditor, type SkillEditorTarget, type SkillSaved } from './skills/SkillEditor';
import { Badge, buttonClass } from './skills/skill-ui';

type Selection = { mode: 'edit'; id: string } | { mode: 'create'; group: SkillGroup };
type Filter = 'all' | SkillGroup;
type Notice = { tone: 'success' | 'warning'; message: string };

const groups: { group: SkillGroup; label: string }[] = [
  { group: 'pawn', label: 'Compétences de pion' },
  { group: 'player', label: 'Compétences joueur' },
];

function SkillListItem({ entry, group, active, onSelect }: {
  entry: SkillCatalogEntry; group: SkillGroup; active: boolean; onSelect: () => void;
}) {
  const summary = skillSummary(entry, group);
  return (
    <button type="button" title={entry.id} aria-current={active ? 'true' : undefined} onClick={onSelect}
      className={`group w-full rounded-xl border px-3 py-2.5 text-left transition ${active
        ? 'border-teal-600 bg-teal-50'
        : 'border-transparent hover:border-teal-600 hover:bg-slate-100'}`}>
      <span className="flex items-center justify-between gap-2">
        <span className={`truncate text-sm font-medium ${active ? 'text-teal-800' : 'text-slate-800'}`}>{entry.displayName}</span>
        {summary.charge && <Badge tone="rose">Charge</Badge>}
      </span>

      <span className="mt-1.5 flex flex-wrap gap-1">
        <Badge>{summary.timing}</Badge>
        <Badge>{summary.mode}</Badge>
      </span>
    </button>
  );
}

export function SkillCatalogView() {
  const [catalog, setCatalog] = useState<SkillCatalogData>();
  const [loadError, setLoadError] = useState('');
  const [selection, setSelection] = useState<Selection>();
  const [lastEdited, setLastEdited] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    skillCatalogClient.list(controller.signal)
      .then(({ catalog: data }) => {
        setCatalog(data);
        const first = data.pawnSkillVisuals[0] ?? data.activablePlayerSkills[0];
        setSelection(first ? { mode: 'edit', id: first.id } : { mode: 'create', group: 'pawn' });
      })
      .catch(error => { if (!controller.signal.aborted) setLoadError((error as Error).message); });
    return () => controller.abort();
  }, []);

  const navigate = useCallback((next: Selection) => {
    if (dirty && !window.confirm('Abandonner les modifications en cours ?')) return;
    if (selection?.mode === 'edit') setLastEdited(selection.id);
    setDirty(false);
    setNotice(undefined);
    setSelection(next);
    setVersion(value => value + 1);
  }, [dirty, selection]);

  const target = useMemo<SkillEditorTarget | undefined>(() => {
    if (!catalog || !selection) return undefined;
    if (selection.mode === 'create') return selection;
    const found = findSkill(catalog, selection.id);
    return found && { mode: 'edit', group: found.group, entry: found.entry };
  }, [catalog, selection]);

  function saved({ catalog: data, id, message, warning }: SkillSaved) {
    setCatalog(data);
    setDirty(false);
    setSelection({ mode: 'edit', id });
    setVersion(value => value + 1);
    setNotice(warning ? { tone: 'warning', message: message + '\n' + warning } : { tone: 'success', message });
  }

  function deleted(data: SkillCatalogData, message: string) {
    setCatalog(data);
    setDirty(false);
    const first = data.pawnSkillVisuals[0] ?? data.activablePlayerSkills[0];
    setSelection(first ? { mode: 'edit', id: first.id } : { mode: 'create', group: 'pawn' });
    setVersion(value => value + 1);
    setNotice({ tone: 'success', message });
  }

  const search = query.trim().toLocaleLowerCase();
  const counts = catalog && { pawn: catalog.pawnSkillVisuals.length, player: catalog.activablePlayerSkills.length };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="section-title">Catalogue des compétences</h2>
          <p className="subtle">Choisissez une compétence pour régler ses effets et ses textes.</p>
        </div>
        {catalog && (
          <button type="button" className={buttonClass.primary} aria-pressed={selection?.mode === 'create'}
            onClick={() => navigate({ mode: 'create', group: filter === 'player' ? 'player' : 'pawn' })}>
            <Icon name="plus" className="size-4" /> Nouvelle compétence
          </button>
        )}
      </header>

      {loadError && (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-4 text-sm text-rose-800">
          Catalogue illisible : {loadError}
        </p>
      )}
      {!catalog && !loadError && <p role="status" className="text-sm text-slate-600">Chargement du catalogue…</p>}

      {catalog && counts && (
        <div className="grid items-start gap-6 grid-cols-[310px_minmax(0,1fr)]">
          <aside className="space-y-4 lg:sticky lg:top-22">
            <div className="space-y-3 surface p-3">
              <label className="relative block">
                <span className="sr-only">Rechercher une compétence</span>
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-600" />
                <input type="search" className={inputClass + ' pl-9'} placeholder="Nom ou identifiant" value={query}
                  onChange={event => setQuery(event.target.value)} />
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-50 p-1" role="group" aria-label="Filtrer par type">
                {([['all', 'Toutes', counts.pawn + counts.player], ['pawn', 'Pion', counts.pawn], ['player', 'Joueur', counts.player]] as const)
                  .map(([value, label, count]) => (
                    <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${filter === value
                        ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-800'}`}>
                      {label} <span className="font-normal text-slate-600">{count}</span>
                    </button>
                  ))}
              </div>
            </div>
            <nav aria-label="Compétences" className="max-h-[calc(100vh-19rem)] space-y-4 overflow-y-auto surface p-2">
              {groups.filter(({ group }) => filter === 'all' || filter === group).map(({ group, label }) => {
                const matches = skillEntries(catalog, group).filter(entry =>
                  (entry.displayName + ' ' + entry.id).toLocaleLowerCase().includes(search));
                return (
                  <div key={group}>
                    <h3 className="flex items-center justify-between px-2 pb-1.5 pt-1 text-xs font-bold uppercase tracking-[0.18em] text-slate-600">
                      {label}<span>{matches.length}</span>
                    </h3>
                    {matches.length === 0
                      ? <p className="px-2 pb-2 text-xs text-slate-600">{search ? 'Aucun résultat.' : 'Aucune compétence.'}</p>
                      : <ul className="space-y-0.5">
                        {matches.map(entry => (
                          <li key={entry.id}>
                            <SkillListItem entry={entry} group={group}
                              active={selection?.mode === 'edit' && selection.id === entry.id}
                              onSelect={() => { if (selection?.mode !== 'edit' || selection.id !== entry.id) navigate({ mode: 'edit', id: entry.id }); }} />
                          </li>
                        ))}
                      </ul>}
                  </div>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0 space-y-4">
            {notice && (
              <div role="status" className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${notice.tone === 'success'
                ? 'border-emerald-400/25 bg-emerald-500/[0.07] text-emerald-800' : 'border-teal-600 bg-teal-50 text-teal-800'}`}>
                <p className="flex items-start gap-2 whitespace-pre-line">
                  <Icon name={notice.tone === 'success' ? 'check' : 'warning'} className="mt-0.5 size-4 shrink-0" />{notice.message}
                </p>
                <button type="button" className={buttonClass.ghost} aria-label="Fermer le message" onClick={() => setNotice(undefined)}>
                  <Icon name="close" className="size-4" />
                </button>
              </div>
            )}
            {target ? (
              <SkillEditor key={(target.mode === 'edit' ? target.entry.id : 'new') + ':' + version} target={target} catalog={catalog}
                onSaved={saved} onDeleted={deleted} onDirty={setDirty}
                onCancel={() => {
                  setDirty(false);
                  const back = lastEdited && findSkill(catalog, lastEdited) ? lastEdited : (catalog.pawnSkillVisuals[0] ?? catalog.activablePlayerSkills[0])?.id;
                  setSelection(back ? { mode: 'edit', id: back } : undefined);
                }} />
            ) : (
              <div className="grid place-items-center rounded-xl border border-dashed border-slate-200 py-24 text-center">
                <p className="text-sm text-slate-600">Sélectionnez une compétence ou créez-en une nouvelle.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}