import { useEffect, useState } from 'react';
import type { createPawnComposition } from '../composition/createPawnComposition';
import type { updatePawnComposition } from '../composition/updatePawnComposition';
import type { PawnRole } from '@game-data/presentation';
import { pawnNameKey } from '@game-data/domain';
import { ContentTranslations } from './translations/ContentTranslations';
import { PawnFormPanel, type FullPawnItem } from './PawnFormPanel';
import { Icon, inputClass } from './ui-kit';

const roleMeta: Record<string, { label: string; color: string }> = {
  soldier:   { label: 'Soldat',     color: 'text-sky-400 bg-sky-400/10 border-sky-400/20' },
  officer:   { label: 'Officier',   color: 'text-violet-400 bg-violet-400/10 border-violet-400/20' },
  commander: { label: 'Commandant', color: 'text-amber-400 bg-amber-400/10 border-amber-400/20' },
};

const colorDot: Record<string, string> = {
  red: 'bg-rose-400', blue: 'bg-sky-400', green: 'bg-emerald-400',
};

type DrawerState =
  | { mode: 'create'; role: PawnRole }
  | { mode: 'edit'; item: FullPawnItem }
  | null;

interface Props {
  createComposition: ReturnType<typeof createPawnComposition>;
  editComposition: ReturnType<typeof updatePawnComposition>;
}

export function PawnsView({ createComposition, editComposition }: Props) {
  const [pawns, setPawns] = useState<readonly FullPawnItem[]>([]);
  const [roleFilter, setRoleFilter] = useState<PawnRole | 'all'>('all');
  const [search, setSearch] = useState('');
  const [drawer, setDrawer] = useState<DrawerState>(null);

  const load = () => { fetch('/api/catalog/pawns').then((r) => r.json()).then(setPawns); };
  useEffect(() => { load(); }, []);

  const filtered = pawns.filter(
    (p) =>
      (roleFilter === 'all' || p.role === roleFilter) &&
      (search === '' ||
        p.displayName.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase())),
  );

  const [saved, setSaved] = useState<{ role: PawnRole; id: string; name: string; warning?: string }>();
  const afterSave = (role: PawnRole, id: string, name: string, warning?: string) => {
    load();
    setDrawer(null);
    setSaved({ role, id, name: name || id, warning });
  };

  return (
    <div className="flex gap-5 h-[calc(100vh-9.5rem)]">

      {/* Catalog */}
      <div className="flex flex-1 min-w-0 flex-col">

        {saved && !drawer && <div className={`mb-3 flex items-center gap-3 rounded-xl border px-4 py-2 ${saved.warning
          ? 'border-amber-400/20 bg-amber-400/5' : 'border-emerald-400/20 bg-emerald-400/5'}`}>
          <span role="status" className={`mr-auto text-sm ${saved.warning ? 'text-amber-300' : 'truncate text-emerald-300'}`}>
            {saved.warning ? saved.name + ' · ' + saved.warning : saved.name + ' · Pion enregistré'}
          </span>
          <ContentTranslations title={saved.name} fields={[{ key: pawnNameKey(saved.role, saved.id), label: 'Nom' }]} />
          <button type="button" aria-label="Masquer" onClick={() => setSaved(undefined)}><Icon name="close" /></button>
        </div>}
        {/* Toolbar */}
        <div className="mb-5 flex shrink-0 items-center gap-2">
          {(['all', 'soldier', 'officer', 'commander'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                roleFilter === r
                  ? 'border-amber-400/30 bg-amber-400/[0.10] text-amber-300'
                  : 'border-white/[0.07] text-slate-400 hover:text-slate-200'
              }`}
            >
              {r === 'all' ? 'Tous' : roleMeta[r].label}
            </button>
          ))}

          <div className="relative ml-1 max-w-[220px] flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-500" />
            <input
              className={`${inputClass} py-2 pl-9 text-xs`}
              placeholder="Rechercher…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <span className="text-xs text-slate-500">
            {filtered.length} pion{filtered.length !== 1 ? 's' : ''}
          </span>

          <button
            type="button"
            onClick={() => setDrawer({ mode: 'create', role: roleFilter === 'all' ? 'soldier' : roleFilter })}
            className="ml-auto flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 active:translate-y-px"
          >
            <Icon name="plus" className="size-4" />
            Nouveau pion
          </button>
        </div>

        {/* Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="grid place-items-center py-24 text-center">
              <div className="grid size-12 place-items-center rounded-xl bg-white/[0.04] text-slate-600">
                <Icon name="shield" />
              </div>
              <p className="mt-4 text-sm text-slate-400">
                {pawns.length === 0 ? 'Aucun pion dans le catalogue.' : 'Aucun résultat pour ces filtres.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3 pb-6">
              {filtered.map((pawn) => {
                const isActive = drawer?.mode === 'edit' && drawer.item.id === pawn.id;
                const meta = roleMeta[pawn.role];
                return (
                  <button
                    key={pawn.id}
                    type="button"
                    onClick={() => setDrawer({ mode: 'edit', item: pawn })}
                    className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                      isActive
                        ? 'border-amber-400/40 bg-amber-400/[0.07]'
                        : 'border-white/[0.07] bg-slate-900/65 hover:border-white/[0.14]'
                    }`}
                  >
                    <div className="mb-3 flex w-full items-start justify-between gap-2">
                      <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.color}`}>
                        {meta.label}
                      </span>
                      <span className={`mt-0.5 size-2.5 shrink-0 rounded-full ${colorDot[pawn.color] ?? 'bg-slate-400'}`} />
                    </div>
                    <p className="text-sm font-semibold leading-snug text-slate-100">{pawn.displayName}</p>
                    <p className="mt-0.5 w-full truncate text-[11px] text-slate-500">{pawn.id}</p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
                      <span className="font-mono font-bold text-slate-200">{pawn.power}</span>
                      <span>{pawn.type === 'melee' ? 'Mêlée' : 'Dist.'}</span>
                      <span>{pawn.turnCount}t</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Drawer */}
      {drawer && (
        <div className="w-[460px] shrink-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/80">
          <PawnFormPanel
            key={drawer.mode === 'edit' ? drawer.item.id : 'create'}
            mode={drawer.mode}
            initialRole={drawer.mode === 'create' ? drawer.role : drawer.item.role}
            initialItem={drawer.mode === 'edit' ? drawer.item : undefined}
            createController={createComposition.controller}
            createPresenter={createComposition.presenter}
            editController={editComposition.controller}
            editPresenter={editComposition.presenter}
            onClose={() => setDrawer(null)}
            onSaved={afterSave}
          />
        </div>
      )}

    </div>
  );
}
