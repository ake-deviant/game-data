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
          <div className="flex items-center justify-between rounded-2xl border border-amber-400/15 bg-gradient-to-r from-amber-400/[0.07] to-transparent p-5">
            <div>
              <p className="text-sm font-semibold text-slate-200">Prêt à enregistrer ?</p>
              {viewModel.message && (
                <p className={`mt-1 text-xs ${viewModel.status === 'error' ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {viewModel.message}
                </p>
              )}
            </div>
            {created && created.id === form.id && <CommanderTranslations id={created.id} name={created.name} />}
            <button
              className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 active:translate-y-px disabled:opacity-50"
              disabled={viewModel.status === 'saving'}
              type="submit"
            >
              <Icon className="size-4" name="spark" />
              {viewModel.status === 'saving' ? 'Enregistrement…' : 'Créer le commander'}
            </button>
          </div>
        }
      />
    </form>
  );
}
