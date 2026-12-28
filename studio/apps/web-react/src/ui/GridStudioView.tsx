import { useEffect, useState, useSyncExternalStore } from 'react';
import type { gridCatalogComposition } from '../composition/gridCatalogComposition';
import { Field, inputClass, Icon } from './ui-kit';
import { GridBoard } from './GridBoard';
import { GridPawnProperties } from './GridPawnProperties';
import { GridSavePanel } from './GridSavePanel';
import { GridPawnPalette } from './GridPawnPalette';

export function GridStudioView({ controller, presenter, editor, editorPresenter, view = 'new' }: ReturnType<typeof gridCatalogComposition> & { view?: 'new' | 'load' }) {
  const model = useSyncExternalStore(presenter.subscribe, presenter.getViewModel);
  const editing = useSyncExternalStore(editorPresenter.subscribe, editorPresenter.getViewModel);
  const [commanderFilter, setCommanderFilter] = useState('');
  const [gridLoaded, setGridLoaded] = useState(false);
  useEffect(() => { if (presenter.getViewModel().status === 'idle') void controller.load(); }, [controller, presenter]);
  useEffect(() => { setGridLoaded(false); }, [view]);

  const restoreSavedGrid = (id: string) => {
    const saved = editing.savedGrids.find((item) => item.id === id);
    if (!saved) return;
    if (model.selectedCommander?.id !== saved.commanderId) controller.select(saved.commanderId);
    const current = presenter.getViewModel();
    if (current.selectedCommander) {
      editor.restoreSaved(id, current.selectedCommander, current.pawns);
      setGridLoaded(true);
    }
  };

  const editorLayout = (filterId: string) => (
    <div className="grid-editor">
      <GridPawnPalette filterId={filterId} model={editing} editor={editor} pawns={model.pawns} commander={model.selectedCommander ? { name: model.selectedCommander.name, pawnMax: model.selectedCommander.pawnMax, pawnsCount: model.pawns.length } : undefined} />
      <div className="board-frame"><GridBoard model={editing} editor={editor} /></div>
      <div className="space-y-4">
        <GridPawnProperties model={editing} editor={editor} />
        <GridSavePanel model={editing} editor={editor} />
      </div>
    </div>
  );

  if (view === 'new') {
    return (
      <section className="space-y-2" onKeyDown={(event) => { if (event.key === 'Escape') editor.cancel(); }}>
        <div className="space-y-4">
          {(model.status === 'idle' || model.status === 'loading') && <p role="status" className="text-sm text-slate-600">Chargement du catalogue…</p>}
          {model.status === 'error' && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-rose-800">{model.message}</p>
              <button type="button" className="rounded-lg border border-teal-600 px-3 py-2 text-sm text-teal-800" onClick={() => void controller.load()}>Réessayer</button>
            </div>
          )}
          {model.status === 'ready' && !editing.ready && (
            <div className="surface p-6 space-y-4">
              <h2 className="section-title">Composer une grille de départ</h2>
              <p className="subtle">Choisissez une armée pour retrouver ses pions. Cliquez sur un pion puis sur sa case ou glissez-le sur le plateau.</p>
              <Field label="Commandant" className="max-w-sm">
              <select className={inputClass} value={model.selectedCommander?.id ?? ''} onChange={(e) => controller.select(e.target.value)}>
                <option value="">Choisir un commandant</option>
                {model.commanders.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
              <div className="commander-list">{model.commanders.map(c => <button key={c.id} type="button" className="surface" onClick={() => controller.select(c.id)}>
                <Icon name="grid" /><span><b>{c.name}</b><br/><span className="subtle">Capacité · {c.pawnMax} pions</span></span>
                <Icon name="arrow" className="size-4 ml-auto" />
              </button>)}</div>
            </div>
          )}
        </div>
        {editing.ready && <>
          <button type="button" className="link-button" onClick={() => controller.select('')}>
            <Icon name="arrow" className="size-4 rotate-180" /> Changer de commandant
          </button>
          {editorLayout('grid-new-pawn-filter')}
        </>}
      </section>
    );
  }

  if (view === 'load') {
    const commanderName = (id: string) => model.commanders.find((c) => c.id === id)?.name ?? id;
    const filtered = editing.savedGrids.filter((g) => !commanderFilter || g.commanderId === commanderFilter);

    if (gridLoaded && editing.ready) {
      return (
        <section className="space-y-2" onKeyDown={(event) => { if (event.key === 'Escape') editor.cancel(); }}>
          <button type="button" onClick={() => setGridLoaded(false)} className="flex items-center gap-2 text-xs text-slate-600 hover:text-slate-800 transition-colors">
            <span>←</span> Charger une autre grille
          </button>
          {editorLayout('grid-load-pawn-filter')}
        </section>
      );
    }

    return (
      <section aria-labelledby="grid-load-title" className="surface p-6 space-y-4">
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Grilles</p>
          <h2 id="grid-load-title" className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Charger une grille</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Sélectionnez une grille enregistrée pour l'ouvrir dans l'éditeur.</p>
        </header>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-2" htmlFor="load-commander-filter">
            Filtrer par commandant
          </label>
          <select id="load-commander-filter" className={inputClass} value={commanderFilter} onChange={(e) => setCommanderFilter(e.target.value)}>
            <option value="">Tous les commandants</option>
            {model.commanders.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        {editing.savedGrids.length === 0 && (
          <p className="text-sm text-slate-600">Aucune grille enregistrée dans le studio.</p>
        )}
        {editing.savedGrids.length > 0 && filtered.length === 0 && (
          <p className="text-sm text-slate-600">Aucune grille pour ce commandant.</p>
        )}

        <ul className="grid gap-3 grid-cols-2">
          {filtered.map((saved) => (
            <li key={saved.id} className="flex items-center justify-between gap-4 surface p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{saved.description}</p>
                <p className="mt-0.5 text-xs text-slate-600">{commanderName(saved.commanderId)}</p>
                <p className="mt-0.5 text-xs text-slate-600">{new Date(saved.updatedAt).toLocaleDateString('fr-FR')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={model.status !== 'ready'}
                  onClick={() => restoreSavedGrid(saved.id)}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Charger
                </button>
                <button
                  type="button"
                  disabled={model.status !== 'ready'}
                  onClick={() => void editor.deleteSaved(saved.id)}
                  aria-label="Supprimer la grille"
                  className="rounded-lg border border-rose-500/30 p-1.5 text-rose-800 hover:border-rose-400/60 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  <Icon name="trash" className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return null;
}