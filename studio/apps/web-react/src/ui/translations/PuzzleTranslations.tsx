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
  return <Section icon="puzzle" eyebrow="Textes du jeu" title="Titres et objectifs des puzzles"
    description="Modifiez les titres et les objectifs partagés. Les règles et les conditions de victoire sont définies côté serveur.">
    <div className="puzzle-library">
      <PrepareTranslations onCreated={updated => {
        setData(updated);
        setQuery('');
        setTab(category(updated.entries.at(-1)!.key));
      }} />
      <input className={inputClass} aria-label="Rechercher un texte de puzzle" placeholder="Rechercher un titre, un objectif ou une clé…"
        type="search" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="segmented">
        {categories.map((name, i) => <button key={name} type="button" onClick={() => setTab(i)} aria-pressed={tab === i}>
          {name} · {rows.filter(row => category(row.entry.key) === i).length}
        </button>)}
      </div>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      {!error && !visible.length && <p className="text-sm text-slate-600">{data ? 'Aucun texte dans cette sélection.' : 'Chargement…'}</p>}
      <div className="divide-y divide-slate-200">
        {visible.map(({ entry }) => <article key={entry.key} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{entry.texts.fr?.value || 'Français à compléter'}</p>
            <p className="subtle" lang="en">{entry.texts.en?.value || 'Anglais à compléter'}</p>
            <code className="break-all text-xs text-teal-800">{entry.key}</code>
          </div>
          <ContentTranslations title={entry.texts.fr?.value || entry.key} onSaved={setData}
            fields={[{ key: entry.key, label: ['Titre', 'Objectif', 'Texte'][tab] }]} />
        </article>)}
      </div>
    </div>
  </Section>;
}