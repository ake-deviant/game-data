import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { commanderListItemToForm, type CommanderFormModel, type UpdateCommanderController, type UpdateCommanderPresenter } from '@game-data/presentation';
import type { CommanderListItem } from '@game-data/application';
import { CommanderTranslations } from './translations/ContentTranslations';
import { CommanderFormBody, type Pawn } from './CommanderFormBody';
import { Icon, Field, inputClass } from './ui-kit';

interface Props {
  readonly controller: UpdateCommanderController;
  readonly presenter: UpdateCommanderPresenter;
}

export function EditCommanderForm({ controller, presenter }: Props) {
  const [commanders, setCommanders] = useState<readonly CommanderListItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<CommanderFormModel | null>(null);
  const [pawns, setPawns] = useState<readonly Pawn[]>([]);
  const [wallVisualSets, setWallVisualSets] = useState<readonly string[]>([]);
  const viewModel = useSyncExternalStore(presenter.subscribe, presenter.getViewModel);

  useEffect(() => {
    fetch('/api/catalog/commanders').then((r) => r.json()).then(setCommanders);
    fetch('/api/catalog/pawns').then((r) => r.json()).then(setPawns);
    fetch('/api/catalog/wall-visual-sets').then((r) => r.json()).then((data: { id: string }[]) => setWallVisualSets(data.map((s) => s.id)));
  }, []);

  const selectCommander = (id: string) => {
    setSelectedId(id);
    const item = commanders.find((c) => c.id === id);
    setForm(item ? commanderListItemToForm(item) : null);
  };

  const setField = <K extends keyof CommanderFormModel>(field: K, value: CommanderFormModel[K]) =>
    setForm((current) => current ? { ...current, [field]: value } : null);

  const submit = async (event: FormEvent) => { event.preventDefault(); if (form) await controller.submit(form); };

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
        <div className="flex items-start gap-4 border-b border-white/[0.06] px-6 py-5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-amber-300/15 bg-amber-400/10 text-amber-300">
            <Icon name="identity" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-400/70">Sélection</p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-white">Modifier un commandant</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">Choisissez un commandant existant pour éditer sa configuration.</p>
          </div>
        </div>
        <div className="flex items-end gap-3 p-6 [&>label]:flex-1">
          {commanders.length === 0 ? (
            <p className="text-sm text-slate-500">Aucun commandant dans le catalogue.</p>
          ) : (
            <Field label="Commandant à modifier">
              <select className={inputClass} value={selectedId} onChange={(e) => selectCommander(e.target.value)}>
                <option value="">Sélectionner un commandant…</option>
                {commanders.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
              </select>
            </Field>
          )}
          {form && <CommanderTranslations id={selectedId} name={form.name} />}
        </div>
      </div>

      {form && (
        <form onSubmit={submit}>
          <CommanderFormBody
            form={form}
            setField={setField}
            pawns={pawns}
            wallVisualSets={wallVisualSets}
            mode="edit"
            footer={
              <div className="flex items-center justify-between rounded-2xl border border-amber-400/15 bg-gradient-to-r from-amber-400/[0.07] to-transparent p-5">
                <div>
                  <p className="text-sm font-semibold text-slate-200">Mettre à jour ce commandant ?</p>
                  {viewModel.message && (
                    <p className={`mt-1 text-xs ${viewModel.status === 'error' ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {viewModel.message}
                    </p>
                  )}
                </div>
                <button
                  className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 active:translate-y-px disabled:opacity-50"
                  disabled={viewModel.status === 'saving'}
                  type="submit"
                >
                  <Icon className="size-4" name="spark" />
                  {viewModel.status === 'saving' ? 'Enregistrement…' : 'Mettre à jour'}
                </button>
              </div>
            }
          />
        </form>
      )}
    </div>
  );
}
