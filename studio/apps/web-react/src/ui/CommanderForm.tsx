import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { createEmptyCommanderForm, type CommanderFormModel, type CreateCommanderController, type CreateCommanderPresenter } from '@game-data/presentation';
import { CommanderTranslations } from './translations/ContentTranslations';
import { CommanderFormBody, type Pawn } from './CommanderFormBody';
import { Icon } from './ui-kit';

interface Props { readonly controller: CreateCommanderController; readonly presenter: CreateCommanderPresenter; }

export function CommanderForm({ controller, presenter }: Props) {
  const [created, setCreated] = useState<{ id: string; name: string }>();
  const [form, setForm] = useState<CommanderFormModel>(createEmptyCommanderForm);
  const [pawns, setPawns] = useState<readonly Pawn[]>([]);
  const [wallVisualSets, setWallVisualSets] = useState<readonly string[]>([]);
  const viewModel = useSyncExternalStore(presenter.subscribe, presenter.getViewModel);

  useEffect(() => { fetch('/api/catalog/pawns').then((r) => r.json()).then(setPawns); }, []);
  useEffect(() => { fetch('/api/catalog/wall-visual-sets').then((r) => r.json()).then((data: { id: string }[]) => setWallVisualSets(data.map((s) => s.id))); }, []);

  const setField = <K extends keyof CommanderFormModel>(field: K, value: CommanderFormModel[K]) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await controller.submit(form);
    if (presenter.getViewModel().status === 'success') setCreated({ id: form.id, name: form.name });
  };

  return (
    <form onSubmit={submit}>
      <CommanderFormBody
        form={form}
        setField={setField}
        pawns={pawns}
        wallVisualSets={wallVisualSets}
        mode="create"
        footer={
          <div className="editor-save surface">
            <div>
              <p className="text-sm font-semibold text-slate-800">Catalogue interne · Création</p>
              {viewModel.message && (
                <p role="status" className={`mt-1 text-sm ${viewModel.status === 'error' ? 'text-rose-800' : 'text-emerald-800'}`}>
                  {viewModel.message}
                </p>
              )}
            </div>
            {created && created.id === form.id && <CommanderTranslations id={created.id} name={created.name} />}
            <button
              className="action"
              disabled={viewModel.status === 'saving'}
              type="submit"
            >
              <Icon className="size-4" name="spark" />
              {viewModel.status === 'saving' ? 'Enregistrement…' : 'Créer le commandant'}
            </button>
          </div>
        }
      />
    </form>
  );
}