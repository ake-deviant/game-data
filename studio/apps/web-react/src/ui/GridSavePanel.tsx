import { useState } from 'react';
import type { GridEditorController, GridEditorViewModel } from '@game-data/presentation';

export function GridSavePanel({ model, editor }: { model: GridEditorViewModel; editor: GridEditorController }) {
  const [copied, setCopied] = useState(false);

  const copyJson = async () => {
    const json = editor.generateJson();
    if (!json) return;
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section aria-labelledby="grid-save-title" className="surface p-5">
      <h3 id="grid-save-title" className="text-base font-semibold">Enregistrement local</h3>
      <form className="mt-3 flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void editor.saveGrid(); }}>
        <input aria-label="Description de la grille" required minLength={1} value={model.description} disabled={!model.ready || model.saving}
          onChange={(event) => editor.editDescription(event.target.value)} placeholder="Description de la grille"
          className="studio-input" />
        <button type="submit" disabled={!model.ready || model.saving || !model.description.trim()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
          {model.saving ? 'Enregistrement…' : model.savedId ? 'Mettre à jour' : 'Enregistrer'}
        </button>
      </form>
      <button
        type="button"
        disabled={!model.ready}
        onClick={() => void copyJson()}
        className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 transition hover:border-slate-500/50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {copied ? '✓ Copié !' : 'Copier le JSON'}
      </button>
      {model.savedId && <p className="mt-3 text-xs text-slate-600">ID interne : <code className="text-teal-800">{model.savedId}</code></p>}
      {model.message && <p role="status" className="mt-3 text-sm text-emerald-800">{model.message}</p>}
    </section>
  );
}