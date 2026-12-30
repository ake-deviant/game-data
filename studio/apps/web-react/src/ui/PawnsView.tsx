import { useEffect, useState } from 'react';
import type { createPawnComposition } from '../composition/createPawnComposition';
import type { updatePawnComposition } from '../composition/updatePawnComposition';
import type { PawnRole } from '@game-data/presentation';
import { pawnNameKey } from '@game-data/domain';
import { ContentTranslations } from './translations/ContentTranslations';
import { PawnFormPanel, type FullPawnItem } from './PawnFormPanel';
import { Icon, inputClass } from './ui-kit';

const roleMeta: Record<string, { label: string; color: string }> = {
  soldier:   { label: 'Soldat',     color: 'text-sky-800 bg-sky-400/10 border-sky-400/20' },
  officer:   { label: 'Officier',   color: 'text-violet-800 bg-violet-400/10 border-violet-400/20' },
  commander: { label: 'Général',    color: 'text-teal-800 bg-teal-50 border-teal-600' },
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
    <div className="pawn-workspace">

      {/* Catalog */}
      <div className="flex flex-1 min-w-0 flex-col">

        {saved && !drawer && <div className={`mb-3 flex items-center gap-3 rounded-xl border px-4 py-2 ${saved.warning
          ? 'border-teal-600 bg-teal-50' : 'border-emerald-400/20 bg-emerald-400/5'}`}>
          <span role="status" className={`mr-auto text-sm ${saved.warning ? 'text-teal-800' : 'truncate text-emerald-800'}`}>
            {saved.warning ? saved.name + ' · ' + saved.warning : saved.name + ' · Pion enregistré'}
          </span>
          <ContentTranslations title={saved.name} fields={[{ key: pawnNameKey(saved.role, saved.id), label: 'Nom' }]} />
          <button type="button" aria-label="Masquer" onClick={() => setSaved(undefined)}><Icon name="close" /></button>
        </div>}
        {/* Toolbar */}
        <div className="surface mb-4 p-4 flex flex-wrap shrink-0 items-center gap-3">
          <div className="segmented">
          {(['all', 'soldier', 'officer', 'commander'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              aria-pressed={roleFilter === r}
            >
              {r === 'all' ? 'Tous' : roleMeta[r].label}
            </button>
          ))}

          </div>
          <div className="relative min-w-48 max-w-xs flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-600" />
            <input
              className={`${inputClass} py-2 pl-9 text-xs`}
              aria-label="Rechercher un pion" placeholder="Nom ou identifiant"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <span className="text-xs text-slate-600">
            {filtered.length} pion{filtered.length !== 1 ? 's' : ''}
          </span>

          <button
            type="button"
            onClick={() => setDrawer({ mode: 'create', role: roleFilter === 'all' ? 'soldier' : roleFilter })}
            className="ml-auto flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:translate-y-px"
          >
            <Icon name="plus" className="size-4" />
            Nouveau pion
          </button>
        </div>

        {/* Grid */}
        <div className="surface min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="grid place-items-center py-24 text-center">
              <div className="grid size-12 place-items-center rounded-xl bg-slate-100 text-slate-600">
                <Icon name="shield" />
              </div>
              <p className="mt-4 text-sm text-slate-600">
                {pawns.length === 0 ? 'Aucun pion dans le catalogue.' : 'Aucun résultat pour ces filtres.'}
              </p>
            </div>
          ) : (
            <div className="pawn-list">
              <div className="pawn-row">
                <span>Nom du pion</span><span>Rôle</span><span>Couleur</span><span>Attaque</span><span>Puissance</span><span>Durée</span><span className="sr-only">Ouvrir</span>
              </div>
              {filtered.map(pawn => {
                const meta = roleMeta[pawn.role];
                return <button key={pawn.id} type="button" className="pawn-row"
                  aria-pressed={drawer?.mode === 'edit' && drawer.item.id === pawn.id}
                  onClick={() => setDrawer({ mode: 'edit', item: pawn })}>
                  <span><b>{pawn.displayName || pawn.id}</b><small>{pawn.id}</small></span>
                  <span className={'rounded-md border px-2 py-1 text-xs font-semibold ' + meta.color}>{meta.label}</span>
                  <span className="flex items-center gap-2">
                    <span className={'size-2.5 rounded-full ' + colorDot[pawn.color]} />
                    {pawn.color === 'red' ? 'Rouge' : pawn.color === 'blue' ? 'Bleu' : 'Vert'}
                  </span>
                  <span>{pawn.type === 'melee' ? 'Mêlée' : 'Distance'}</span>
                  <span>{pawn.power}</span>
                  <span>{pawn.turnCount} tour{pawn.turnCount !== 1 && 's'}</span>
                  <Icon name="arrow" className="size-4 text-teal-700" />
                </button>;
              })}
            </div>
          )}
        </div>
      </div>

      {/* Drawer */}
      {drawer && (
        <div className="pawn-editor surface">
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