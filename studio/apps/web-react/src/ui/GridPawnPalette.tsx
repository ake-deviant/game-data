import { useState } from 'react';
import type { GridEditorViewModel } from '@game-data/presentation';
import type { GridEditorController } from '@game-data/presentation';
import type { GridCatalogViewModel } from '@game-data/presentation';

const roleLabels = { soldier: 'Soldat libre', officer: 'Officier en attaque', commander: 'Commandant en attaque', 'basic-attack': 'Groupe d’attaque' };
const colorLabels = { red: 'Rouge', blue: 'Bleu', green: 'Vert' };
const colorClasses = { red: 'bg-rose-400', blue: 'bg-sky-400', green: 'bg-emerald-400' };
type PawnFilter = 'all' | 'soldier' | 'officer' | 'commander' | 'defense' | 'basic-attack';

const filterButtons: { id: Exclude<PawnFilter, 'all'>; label: string }[] = [
  { id: 'soldier', label: 'Soldats' },
  { id: 'officer', label: 'Officiers' },
  { id: 'commander', label: 'Commandants' },
  { id: 'basic-attack', label: 'Attaque' },
  { id: 'defense', label: 'Défense' },
];

interface GridPawnPaletteProps {
  filterId: string;
  model: GridEditorViewModel;
  editor: GridEditorController;
  pawns: GridCatalogViewModel['pawns'];
  commander?: { name: string; pawnMax: number; pawnsCount: number };
}

export function GridPawnPalette({ filterId, model, editor, pawns, commander }: GridPawnPaletteProps) {
  const [pawnFilter, setPawnFilter] = useState<PawnFilter>('all');
  const filtered = pawns.filter((pawn) => pawnFilter === 'all' || pawn.role === pawnFilter);

  return (
    <section aria-labelledby={`${filterId}-title`} className="surface p-5">
      <header className="flex items-baseline gap-2 justify-between flex-wrap">
        <h3 id={`${filterId}-title`} className="section-title">{commander?.name || 'Pions disponibles'}</h3>
        <span className="subtle">Capacité · {model.pawnMax}</span>
      </header>
      <p className="font-semibold text-sm text-teal-800 mt-2">Places restantes · {model.remainingCapacity}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {filterButtons.map((btn) => (
          <button
            key={btn.id} aria-pressed={pawnFilter === btn.id}
            type="button"
            onClick={() => setPawnFilter((f) => f === btn.id ? 'all' : btn.id)}
            className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${pawnFilter === btn.id ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-800'}`}
          >
            {btn.label}
          </button>
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2 overflow-auto" aria-label="Pions du commandant">
        {filtered.map((pawn) => {
          const key = `${pawn.role}:${pawn.id}`;
          const isActive = model.activeTemplateKey === key;
          return (
            <li key={key}>
              <button
                type="button"
                draggable
                aria-pressed={isActive}
                className={`w-full cursor-grab rounded-xl border p-2.5 text-left ${isActive ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-slate-50 hover:border-teal-600'}`}
                onClick={() => editor.chooseTemplate(key)}
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', key); e.dataTransfer.effectAllowed = 'copy'; editor.chooseTemplate(key); }}
                onDragEnd={() => editor.cancel()}
              >
                {pawn.role !== 'basic-attack' && pawn.displayName !== pawn.id && <p className="break-words text-sm font-semibold text-slate-800 leading-snug">{pawn.displayName}</p>}
                <p className="mt-1 text-xs text-slate-600" title={pawn.displayName}>{roleLabels[pawn.role as keyof typeof roleLabels] ?? 'Défense'}</p>
                {pawn.role === 'defense' ? (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-800">
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-slate-400" />
                    Niv. {pawn.defenseLevel} · {pawn.power} pts
                  </p>
                ) : pawn.role === 'basic-attack' ? (
                  <>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-800">
                      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${colorClasses[pawn.color as keyof typeof colorClasses]}`} />
                      {colorLabels[pawn.color as keyof typeof colorLabels]}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{pawn.type === 'melee' ? 'Mêlée' : 'Distance'} · 1×3 · puissance {pawn.power}</p>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-800">
                      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${colorClasses[pawn.color as keyof typeof colorClasses]}`} />
                      {colorLabels[pawn.color as keyof typeof colorLabels]}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{pawn.type === 'melee' ? 'Mêlée' : 'Distance'}</p>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}