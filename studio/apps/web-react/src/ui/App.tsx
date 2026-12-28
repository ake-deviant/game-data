import { PuzzleTranslations } from './translations/PuzzleTranslations';
import { TranslationsView } from './translations/TranslationsView';
import { useEffect, useState } from 'react';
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

const modules: ModuleDef[] = [
  { id: 'commanders', label: 'Commandants', icon: 'spark' },
  { id: 'pawns',      label: 'Pions',       icon: 'shield' },
  { id: 'skills',     label: 'Compétences', icon: 'skills' },
  { id: 'puzzles', label: 'Puzzles', icon: 'grid' },
  { id: 'translations', label: 'Traductions', icon: 'languages' },
  { id: 'grids',      label: 'Grilles',     icon: 'grid' },
  { id: 'stats',      label: 'Statistiques',icon: 'stats' },
  { id: 'audio',      label: 'Audio',       icon: 'audio' },
];

const commanderViews: { id: CommanderView; label: string; icon: IconName }[] = [
  { id: 'create',  label: 'Créer',                icon: 'spark' },
  { id: 'edit',    label: 'Modifier',              icon: 'identity' },
  { id: 'publish', label: 'Proposer en production', icon: 'upload' },
];

function ComingSoon({ label }: { label: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
      <div className="grid place-items-center py-24 text-center">
        <div className="grid size-14 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.03] text-slate-600">
          <Icon name="spark" className="size-6" />
        </div>
        <p className="mt-5 text-base font-semibold text-slate-300">{label}</p>
        <p className="mt-2 text-sm text-slate-500">Cette fonctionnalité est en cours de développement.</p>
        <span className="mt-4 inline-flex items-center rounded-full border border-amber-400/20 bg-amber-400/[0.07] px-3 py-1 text-xs font-semibold text-amber-400/70">
          À venir
        </span>
      </div>
    </div>
  );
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

  const hasSubNav = activeModule === 'commanders' || activeModule === 'grids' || activeModule === 'stats' || activeModule === 'audio';
  const isWide = activeModule === 'translations' || activeModule === 'grids' || activeModule === 'stats' || activeModule === 'pawns' || activeModule === 'skills';

  return (
    <div className="min-h-screen bg-[#090d18] text-slate-200">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(245,158,11,0.08),transparent_28%),radial-gradient(circle_at_90%_20%,rgba(56,189,248,0.05),transparent_24%)]" />

      {/* Top navbar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#090d18]/90 backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-3 sm:gap-6 sm:px-6">
          <div className="flex shrink-0 items-center gap-3">
            <div className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20">
              <Icon name="spark" className="size-3.5" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-sm font-bold leading-none tracking-tight text-white">Game Data Studio</h1>
              <p className="mt-0.5 text-[10px] leading-none text-slate-500">Outil local · données de jeu</p>
            </div>
          </div>

          <div className="h-5 w-px shrink-0 bg-white/[0.08]" />

          <nav className="flex min-w-0 items-center gap-1 overflow-x-auto">
            {modules.map((mod) => {
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    if (activeModule === 'translations' && mod.id !== 'translations' &&
                      translationDirty && !window.confirm('Quitter sans enregistrer le texte en cours ?')) return;
                    if (mod.id !== 'translations') setTranslationDirty(false);
                    setActiveModule(mod.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                    isActive
                      ? 'border-amber-400/20 bg-amber-400/[0.12] text-amber-300'
                      : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  <Icon name={mod.icon} className="size-4 shrink-0" />
                  {mod.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sub-nav — only when module has sub-views */}
        {hasSubNav && (
          <div className="border-t border-white/[0.04] bg-[#05080f]">
            <div className="flex items-center overflow-x-auto whitespace-nowrap px-6">
              {activeModule === 'commanders' && commanderViews.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setCommanderView(v.id)}
                  className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${
                    commanderView === v.id ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Icon name={v.icon} className="size-3" />
                  {v.label}
                </button>
              ))}
              {activeModule === 'grids' && (
                <>
                  <button type="button" onClick={() => { setGridView('new'); gridComposition.controller.select(''); }}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${gridView === 'new' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="spark" className="size-3" /> Nouvelle
                  </button>
                  <button type="button" onClick={() => setGridView('load')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${gridView === 'load' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="upload" className="size-3" /> Gérer
                  </button>
                </>
              )}
              {activeModule === 'stats' && (
                <>
                  <button type="button" onClick={() => setStatsView('games')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${statsView === 'games' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="stats" className="size-3" /> Parties
                  </button>
                  <button type="button" onClick={() => setStatsView('compare')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${statsView === 'compare' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="crown" className="size-3" /> Comparaison IA
                  </button>
                  <button type="button" onClick={() => setStatsView('simulations')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${statsView === 'simulations' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="grid" className="size-3" /> Simulations
                  </button>
                  <button type="button" onClick={() => setStatsView('analytics')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${statsView === 'analytics' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="stats" className="size-3" /> Bilans analytiques
                  </button>
                </>
              )}
              {activeModule === 'audio' && (
                <>
                  <button type="button" onClick={() => setAudioView('generate')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${audioView === 'generate' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="audio" className="size-3" /> Générer
                  </button>
                  <button type="button" onClick={() => setAudioView('credits')}
                    className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors ${audioView === 'credits' ? 'border-amber-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
                    <Icon name="check" className="size-3" /> Crédits
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Content */}
      <main className={`px-6 py-8 ${isWide ? '' : 'max-w-4xl'}`}>
        {activeModule === 'translations' && <TranslationsView dirty={translationDirty} onDirty={setTranslationDirty} />}
        {activeModule === 'skills' && <SkillCatalogView />}
        {activeModule === 'puzzles' && <PuzzleTranslations />}
        {activeModule === 'pawns' && (
          <PawnsView createComposition={pawnComposition} editComposition={editPawnComposition} />
        )}
        {activeModule === 'grids' && <GridStudioView {...gridComposition} view={gridView} />}
        {activeModule === 'commanders' && (
          <>
            {commanderView === 'create'  && <CommanderForm {...createComposition} />}
            {commanderView === 'edit'    && <EditCommanderForm {...editComposition} />}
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
      </main>
    </div>
  );
}
