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
      <div className="surface">
        <div className="flex items-end gap-3 p-4 [&>label]:flex-1">
          {commanders.length === 0 ? (
            <p className="text-sm text-slate-600">Aucun commandant dans le catalogue.</p>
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

      {!form && commanders.length > 0 && <div className="commander-list">
        {commanders.map(c => <button className="surface" key={c.id} type="button" onClick={() => selectCommander(c.id)}>
          <Icon name="crown" />
          <span><b>{c.name}</b><br/><span className="subtle">{c.id}</span></span>
          <Icon name="arrow" className="size-4 ml-auto" />
        </button>)}
      </div>}
      {form && (
        <form onSubmit={submit}>
          <CommanderFormBody
            form={form}
            setField={setField}
            pawns={pawns}
            wallVisualSets={wallVisualSets}
            mode="edit"
            footer={
              <div className="editor-save surface">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Catalogue interne · {form.name}</p>
                  {viewModel.message && (
                    <p role="status" className={`mt-1 text-sm ${viewModel.status === 'error' ? 'text-rose-800' : 'text-emerald-800'}`}>
                      {viewModel.message}
                    </p>
                  )}
                </div>
                <button
                  className="action"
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