import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui-kit';

interface CommanderItem { id: string; name: string; }
type PublishStatus = 'idle' | 'loading' | 'success' | 'error';

export function PublishView() {
  const [commanders, setCommanders] = useState<CommanderItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [includeTexts, setIncludeTexts] = useState(false);
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [status, setStatus] = useState<PublishStatus>('idle');
  const [message, setMessage] = useState('');
  const [branchName, setBranchName] = useState('');
  const submissionStarted = useRef(false);

  useEffect(() => {
    fetch('/api/catalog/commanders')
      .then((r) => r.json())
      .then((data: CommanderItem[]) => setCommanders(data))
      .catch(() => setCommanders([]));
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(selected.size === commanders.length ? new Set() : new Set(commanders.map((c) => c.id)));
  };

  const reset = () => {
    setStatus('idle');
    setMessage('');
    setBranchName('');
    setSelected(new Set());
    setIncludeTexts(false);
    setIncludeDrafts(false);
    submissionStarted.current = false;
  };

  const publish = async () => {
    if ((!selected.size && !includeTexts) || submissionStarted.current) return;
    if (includeTexts && includeDrafts && !window.confirm(
      'Inclure les textes non validés dans cette proposition de production ? Ils resteront à relire dans le Studio.',
    )) return;
    submissionStarted.current = true;
    setStatus('loading');
    setMessage('');
    try {
      const response = await fetch('/api/catalog/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          commanderIds: Array.from(selected),
          translations: includeTexts ? (includeDrafts ? 'drafts' : 'reviewed') : undefined,
        }),
      });
      const body = await response.json() as {
        prepared?: { id: string; name: string }[];
        branchName?: string;
        error?: string;
        errors?: string[];
      };
      if (!response.ok) {
        submissionStarted.current = false;
        setStatus('error');
        setMessage(body.errors?.join('\n') ?? body.error ?? `Erreur ${response.status}`);
      } else {
        setStatus('success');
        setBranchName(body.branchName ?? '');
        setMessage(
          `Proposition créée sur ${body.branchName ?? 'la branche distante'} pour ${(body.prepared ?? []).length} commandant(s)${includeTexts ? ' avec les traductions' : ''}. La pull request va être ouverte automatiquement.`,
        );
      }
    } catch {
      submissionStarted.current = false;
      setStatus('error');
      setMessage('Erreur réseau.');
    }
  };

  return (
    <div className="surface overflow-hidden">
      <div className="flex items-start gap-4 border-b border-slate-200 px-6 py-5">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-teal-600 bg-teal-50 text-teal-800">
          <Icon name="upload" />
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Export</p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-slate-900">Proposer des changements en production</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">Sélectionnez les commandants, les traductions ou les deux. La proposition crée une branche de travail.</p>
        </div>
      </div>

      <div className="p-6">
        <fieldset className="mb-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
          disabled={status === 'loading' || status === 'success'}>
          <label className="flex cursor-pointer items-center gap-3 font-semibold text-slate-800">
            <input type="checkbox" className="size-4 accent-teal-700" checked={includeTexts}
              onChange={event => { setIncludeTexts(event.target.checked); setIncludeDrafts(false); }} />
            Inclure les traductions du Studio
          </label>
          <p className="pl-7 text-xs leading-5 text-slate-600">
            {includeTexts ? 'Anglais, français et autres langues déjà publiées. Pour publier uniquement les traductions, laissez les commandants décochés.'
              : 'Les traductions déjà publiées seront conservées. Les nouveaux noms de pions nécessitent un export des traductions.'}
          </p>
          {includeTexts && <label className="flex cursor-pointer items-center gap-3 text-xs text-teal-800">
            <input type="checkbox" className="size-4 accent-teal-700" checked={includeDrafts}
              onChange={event => setIncludeDrafts(event.target.checked)} />
            Inclure aussi les textes à relire. Les textes vides ou invalides restent bloqués.
          </label>}
        </fieldset>
        {commanders.length === 0 && !includeTexts ? (
          <div className="grid place-items-center py-12 text-center">
            <div className="grid size-12 place-items-center rounded-xl bg-slate-100 text-slate-600">
              <Icon name="upload" />
            </div>
            <p className="mt-4 text-sm text-slate-600">Aucun commandant dans le catalogue.</p>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <button
                className="text-xs font-semibold text-slate-600 transition hover:text-slate-800"
                onClick={toggleAll}
                type="button"
              >
                {selected.size === commanders.length ? 'Tout désélectionner' : 'Tout sélectionner'}
              </button>
              <span className="text-xs text-slate-600">
                {selected.size} / {commanders.length} sélectionné{selected.size !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-3">
              {commanders.map((c) => {
                const isSelected = selected.has(c.id);
                return (
                  <button
                    key={c.id}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50'
                        : 'border-slate-200 bg-slate-50 hover:border-teal-600'
                    }`}
                    aria-pressed={isSelected}
                    onClick={() => toggle(c.id)}
                    type="button"
                  >
                    <span className={`grid size-5 shrink-0 place-items-center rounded-md border ${isSelected ? 'border-teal-600 bg-teal-700 text-white' : 'border-slate-300'}`}>
                      {isSelected && <Icon className="size-3.5" name="check" />}
                    </span>
                    <span>
                      <span className={`block text-sm font-medium ${isSelected ? 'text-teal-800' : 'text-slate-800'}`}>{c.name}</span>
                      <span className="block text-xs text-slate-600">{c.id}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {status === 'success' && (
              <div className="mb-4 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.06] p-3 text-xs text-emerald-800">
                <div className="flex items-start gap-2">
                  <Icon className="size-4 shrink-0" name="check" />
                  <div className="min-w-0 flex-1">
                    <span className="whitespace-pre-line">{message}</span>
                    {branchName && (
                      <div className="mt-2 flex items-center gap-2">
                        <code className="select-all truncate rounded bg-black/20 px-2 py-1">{branchName}</code>
                        <button
                          className="rounded border border-emerald-300/20 px-2 py-1 font-semibold hover:bg-emerald-300/10"
                          onClick={() => navigator.clipboard.writeText(branchName)}
                          type="button"
                        >
                          Copier
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  className="mt-3 w-full rounded-lg border border-emerald-400/20 py-2 font-semibold text-emerald-800 transition hover:bg-emerald-400/[0.08]"
                  onClick={reset}
                  type="button"
                >
                  Nouvelle proposition
                </button>
              </div>
            )}
            {status === 'error' && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-400/15 bg-rose-500/[0.06] p-3 text-xs text-rose-800">
                <Icon className="size-4 shrink-0" name="warning" />
                <span className="whitespace-pre-line">{message}</span>
              </div>
            )}

            <div className="editor-save surface">
              <div><p className="font-semibold">Contenu de la proposition</p>
              <p className="subtle">{selected.size} commandant{selected.size !== 1 && 's'} · {includeTexts ? includeDrafts ? 'Traductions et textes à relire' : 'Traductions incluses' : 'Traductions conservées'}</p></div>
            <button
              className="flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:translate-y-px disabled:opacity-50"
              disabled={(!selected.size && !includeTexts) || status === 'loading' || status === 'success'}
              onClick={publish}
              type="button"
            >
              <Icon className="size-4" name="upload" />
              {status === 'loading'
                ? 'Préparation…'
                : status === 'success'
                  ? 'Proposition créée'
                  : `Préparer la pull request ${selected.size > 0 ? `(${selected.size})` : ''}`}
            </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}