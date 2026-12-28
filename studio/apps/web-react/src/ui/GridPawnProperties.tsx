import type { GridEditorController, GridEditorViewModel } from '@game-data/presentation';
import { Field, inputClass } from './ui-kit';

export function GridPawnProperties({ model, editor }: { model: GridEditorViewModel; editor: GridEditorController }) {
  const pawn = model.pawns.find((item) => item.id === model.selectedId);
  return (
    <section aria-labelledby="grid-properties-title" className="surface p-4">
      <h3 id="grid-properties-title" className="text-base font-semibold">Pion sélectionné</h3>
      {!pawn ? <p className="mt-3 text-sm leading-6 text-slate-600">Cliquez sur un pion du plateau pour modifier ses valeurs ou le déplacer.</p> : (
        <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); editor.save(); }}>
          <p className="break-words text-sm text-teal-800">{pawn.displayName ?? pawn.templateId}</p>
          <p className="text-xs text-slate-600">{pawn.status === 'defense' ? 'Mur' : ({ troop: 'Soldat', officer: 'Officier', commander: 'Commandant', 'basic-attack': 'Groupe d’attaque' })[pawn.rank]} · {pawn.footprint.value}<br />Colonne {pawn.position.col}, ligne {pawn.position.row}</p>
          <Field label="Puissance" hint="Entier de 1 à 200">
            <input className={inputClass} type="number" min={1} max={200} step={1} required value={model.powerInput} onChange={(event) => editor.editPower(event.target.value)} />
          </Field>
          {pawn.turnCount === null ? <p className="text-xs text-slate-600">Ce pion n’a pas de compteur d’attaque.</p> : (
            <Field label="Compteur d’attaque" hint="Entier de 1 à 9">
              <input className={inputClass} type="number" min={1} max={9} step={1} required value={model.turnCountInput} onChange={(event) => editor.editTurnCount(event.target.value)} />
            </Field>
          )}
          <dl className="space-y-1 text-xs text-slate-600">
            <div className="flex justify-between gap-2"><dt>Poids en capacité</dt><dd>{pawn.countPawns}</dd></div>
            <div className="flex justify-between gap-2"><dt>Coût de placement</dt><dd>{pawn.moveCount ?? 'Non défini'}</dd></div>
          </dl>
          <button type="submit" className="w-full rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white">Appliquer les valeurs</button>
          <button type="button" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" onClick={() => editor.beginMove(pawn.id)}>Déplacer vers une case</button>
          <button type="button" className="w-full rounded-lg border border-rose-400/30 px-3 py-2 text-sm text-rose-800" onClick={() => editor.remove()}>Supprimer le pion</button>
        </form>
      )}
    </section>
  );
}