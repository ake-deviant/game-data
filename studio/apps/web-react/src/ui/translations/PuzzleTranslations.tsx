import { useEffect, useState } from 'react';
import type { TranslationCatalogData } from '@game-data/domain';
import { TranslationsPresenter } from '@game-data/presentation';
import { fetchTranslations } from '../../adapters/HttpTranslations';
import { ContentTranslations } from './ContentTranslations';
import { PrepareTranslations } from './PrepareTranslations';
import { Section, inputClass } from '../ui-kit';

const categories = ['Titres', 'Objectifs', 'Interface et personnages'];
function category(key: string) {
  if (key.startsWith('puzzles.objectives.')) return 1;
  return key.endsWith('.name') && !['puzzles.puzzle-bot.name', 'puzzles.puzzle-player.name'].includes(key) ? 0 : 2;
}

export function PuzzleTranslations() {
  const [data, setData] = useState<TranslationCatalogData>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(0);
  useEffect(() => {
    let live = true;
    fetchTranslations().then(result => { if (live) setData(result); })
      .catch(reason => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, []);
  const rows = data ? new TranslationsPresenter(data).rows('fr', query, 'puzzles') : [];
  const visible = rows.filter(row => category(row.entry.key) === tab);
  return <Section icon="grid" eyebrow="Textes du jeu" title="Puzzles"
    description="Modifiez les titres et les objectifs partagés. Les règles et les conditions de victoire sont définies côté serveur.">
    <div className="space-y-4">
      <PrepareTranslations onCreated={updated => {
        setData(updated);
        setQuery('');
        setTab(category(updated.entries.at(-1)!.key));
      }} />
      <input className={inputClass} aria-label="Rechercher un texte de puzzle" placeholder="Rechercher un titre, un objectif ou une clé…"
        type="search" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {categories.map((name, i) => <button key={name} type="button" onClick={() => setTab(i)} aria-pressed={tab === i}
          className={'rounded-lg px-3 py-2 text-sm font-medium ' + (tab === i ? 'bg-amber-400/10 text-amber-300' : 'text-slate-400 hover:text-white')}>
          {name} · {rows.filter(row => category(row.entry.key) === i).length}
        </button>)}
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {!error && !visible.length && <p className="text-sm text-slate-400">{data ? 'Aucun texte dans cette sélection.' : 'Chargement…'}</p>}
      <div className="divide-y divide-white/10">
        {visible.map(({ entry }) => <article key={entry.key} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 flex-1">
            <code className="break-all text-xs text-amber-300">{entry.key}</code>
            <p className="mt-1 text-sm font-medium text-slate-100">{entry.texts.fr?.value || 'Français à compléter'}</p>
            <p className="text-xs text-slate-400">{entry.texts.en?.value || 'Anglais à compléter'}</p>
          </div>
          <ContentTranslations title={entry.texts.fr?.value || entry.key} onSaved={setData}
            fields={[{ key: entry.key, label: ['Titre', 'Objectif', 'Texte'][tab] }]} />
        </article>)}
      </div>
    </div>
  </Section>;
}
