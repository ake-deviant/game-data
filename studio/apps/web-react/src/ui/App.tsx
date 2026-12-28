import { PuzzleTranslations } from './translations/PuzzleTranslations';
import { TranslationsView } from './translations/TranslationsView';
import { Activity, useEffect, useState } from 'react';
import { createCommanderComposition } from '../composition/createCommanderComposition';
import { updateCommanderComposition } from '../composition/updateCommanderComposition';
import { createPawnComposition } from '../composition/createPawnComposition';
import { updatePawnComposition } from '../composition/updatePawnComposition';
import { gameStatsComposition } from '../composition/gameStatsComposition';
import { audioComposition } from '../composition/audioComposition';
import { CommanderForm } from './CommanderForm';
import { EditCommanderForm } from './EditCommanderForm';
import { PublishView } from './PublishView';
import { SkillCatalogView } from './SkillCatalogView';
import { GridStudioView } from './GridStudioView';
import { GameReportDialog } from './GameReport';
import { GameStatsView } from './GameStatsView';
import { AnalyticsView } from './AnalyticsView';
import { BotComparisonView } from './BotComparisonView';
import { SimulationView } from './SimulationView';
import { AudioView, type AudioSubView } from './AudioView';
import { PawnsView } from './PawnsView';
import { gridCatalogComposition } from '../composition/gridCatalogComposition';
import { Icon, type IconName } from './ui-kit';

type Module = 'commanders' | 'pawns' | 'skills' | 'grids' | 'stats' | 'audio' | 'translations' | 'puzzles';
type StatsView = 'games' | 'compare' | 'simulations' | 'analytics';
type CommanderView = 'create' | 'edit' | 'publish';
type GridView = 'new' | 'load';

interface ModuleDef {
  id: Module;
  label: string;
  icon: IconName;
}


const sections: { title: string; links: ModuleDef[] }[] = [
  { title: 'Analyse', links: [
    { id: 'stats', label: 'Statistiques', icon: 'stats' },
  ] },
  { title: 'Création', links: [
    { id: 'commanders', label: 'Commandants', icon: 'crown' },
    { id: 'pawns', label: 'Pions', icon: 'shield' },
    { id: 'skills', label: 'Compétences', icon: 'skills' },
    { id: 'grids', label: 'Grilles', icon: 'grid' },
  ] },
  { title: 'Contenus', links: [
    { id: 'puzzles', label: 'Puzzles', icon: 'puzzle' },
    { id: 'translations', label: 'Traductions', icon: 'languages' },
    { id: 'audio', label: 'Audio', icon: 'audio' },
  ] },
];

function Tabs<T extends string>({ current, items, select }: {
  current: T; items: Record<T, string>; select(id: T): void;
}) {
  return <nav className="workspace-tabs" aria-label="Dans ce module">
    {(Object.keys(items) as T[]).map(id => <button key={id} type="button" aria-current={current === id ? 'page' : undefined}
      onClick={() => { select(id); window.scrollTo(0, 0); }}>{items[id]}</button>)}
  </nav>;
}

export function App() {
  const [createComposition]      = useState(createCommanderComposition);
  const [editComposition]        = useState(updateCommanderComposition);
  const [pawnComposition]        = useState(createPawnComposition);
  const [editPawnComposition]    = useState(updatePawnComposition);
  const [gridComposition]        = useState(gridCatalogComposition);
  const [statsComposition]       = useState(gameStatsComposition);
  const [audioComp]              = useState(audioComposition);
  const [translationDirty, setTranslationDirty] = useState(false);
  const [activeModule, setActiveModule] = useState<Module>(() =>
    typeof window !== 'undefined' && window.location.hash === '#translations' ? 'translations' : 'commanders',
  );
  const [commanderView, setCommanderView] = useState<CommanderView>('create');
  const [gridView, setGridView]   = useState<GridView>('new');
  const [statsView, setStatsView] = useState<StatsView>('games');
  const [audioView, setAudioView] = useState<AudioSubView>('generate');

  useEffect(() => {
    if (activeModule === 'stats') void statsComposition.historyController.load();
  }, [activeModule, statsComposition]);
  const openCampaign = (id: string) => {
    void statsComposition.analyticsController.openCampaign(id);
    setStatsView('analytics');
    window.scrollTo(0, 0);
  };
  const openGames = (campaignId: string) => {
    void statsComposition.statsController.load({ campaignId, page: 1, pageSize: 50 });
    setStatsView('games');
    window.scrollTo(0, 0);
  };
  const openGame = (id: string) => void statsComposition.statsController.select(id);


  const current = sections.flatMap(s => s.links).find(m => m.id === activeModule)!;
  const navigate = (id: Module) => {
    if (activeModule === 'translations' && id !== 'translations' &&
      translationDirty && !window.confirm('Quitter sans enregistrer le texte en cours ?')) return;
    if (id !== 'translations') setTranslationDirty(false);
    setActiveModule(id);
    window.scrollTo(0, 0);
  };

  return (
    <div className="studio">
      <aside className="studio-rail">
        <div className="studio-brand">
          <svg width="38" height="44" viewBox="0 0 38 44" fill="none" aria-hidden="true">
            <path d="M2 5 19 1 36 5V29L19 42 2 29Z" stroke="currentColor" strokeWidth="1.6"/>
            <path d="m8 12 6 16 5-11 5 11 6-16M16 9h6" stroke="currentColor" strokeWidth="3" />
          </svg>
          <div>WHL <span>Game Data Studio</span></div>
        </div>
        <nav aria-label="Modules">
          {sections.map(s => <div key={s.title}>
            <p>{s.title}</p>
            {s.links.map(mod => <button key={mod.id} type="button" onClick={() => navigate(mod.id)}
              aria-current={activeModule === mod.id ? 'page' : undefined}>
              <Icon name={mod.icon} />{mod.label}
            </button>)}
          </div>)}
        </nav>
        <footer><span aria-hidden="true">●</span> Studio local</footer>
      </aside>

      <main className={`workspace module-${activeModule}`}>
        <header className="workspace-header">
          <h1>{current.label}</h1>
          {activeModule === 'stats' && <Tabs<StatsView> current={statsView} select={setStatsView}
            items={{ games: 'Parties', analytics: 'Bilans analytiques', compare: 'Comparaison IA', simulations: 'Simulations' }} />}
          {activeModule === 'commanders' && <Tabs<CommanderView> current={commanderView} select={setCommanderView}
            items={{ edit: 'Modifier', create: 'Créer', publish: 'Proposer en production' }} />}
          {activeModule === 'grids' && <Tabs<GridView> current={gridView}
            select={id => { setGridView(id); if (id === 'new') gridComposition.controller.select(''); }}
            items={{ new: 'Nouvelle grille', load: 'Grilles enregistrées' }} />}
          {activeModule === 'audio' && <Tabs<AudioSubView> current={audioView} select={setAudioView}
            items={{ generate: 'Générer', credits: 'Crédits' }} />}
        </header>
        <div className="workspace-body">
        {activeModule === 'translations' && <TranslationsView dirty={translationDirty} onDirty={setTranslationDirty} />}
        {activeModule === 'skills' && <SkillCatalogView />}
        {activeModule === 'puzzles' && <PuzzleTranslations />}
        {activeModule === 'pawns' && (
          <PawnsView createComposition={pawnComposition} editComposition={editPawnComposition} />
        )}
        {activeModule === 'grids' && <GridStudioView {...gridComposition} view={gridView} />}
        {activeModule === 'commanders' && (
          <>
            <Activity mode={commanderView === 'create' ? 'visible' : 'hidden'}><CommanderForm {...createComposition} /></Activity>
            <Activity mode={commanderView === 'edit' ? 'visible' : 'hidden'}><EditCommanderForm {...editComposition} /></Activity>
            {commanderView === 'publish' && <PublishView />}
          </>
        )}
        {activeModule === 'stats' && (
          <>
            <GameReportDialog {...statsComposition} onCampaign={openCampaign} />
            {statsView === 'games' && <GameStatsView {...statsComposition} onCampaign={openCampaign} />}
            {statsView === 'analytics' && <AnalyticsView controller={statsComposition.analyticsController} onGame={openGame} onGames={openGames} />}
            {statsView === 'compare' && <BotComparisonView {...statsComposition} onGame={openGame} />}
            {statsView === 'simulations' && <SimulationView {...statsComposition} onCampaign={openCampaign} onGames={openGames}
              onCompare={() => setStatsView('compare')} />}
          </>
        )}
        {activeModule === 'audio' && (
          <AudioView audioController={audioComp.audioController} audioPresenter={audioComp.audioPresenter} view={audioView} />
        )}
        </div>
      </main>
    </div>
  );
}