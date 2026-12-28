import { useEffect, useSyncExternalStore } from 'react';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import type { RecordedGame, GameMode, GameStatus } from '@game-data/application';
import { CampaignSelect, LatestGame } from './CampaignHistory';
import { formatDate, formatDuration, reasons } from './GameReport';
import { Icon, inputClass, Field } from './ui-kit';
import { readingLabel } from './gamePlayerLabel';

type Composition = ReturnType<typeof gameStatsComposition>;

const MODE_LABELS: Record<GameMode, string> = {
  'bot-vs-bot': 'IA contre IA',
  'human-vs-bot': 'Humain contre IA',
  online: 'Humains en ligne',
  local: 'Humains en local',
  tutorial: 'Tutoriel',
  restored: 'Partie restaurée',
  unknown: 'Mode inconnu',
};

const STATUS_LABELS: Record<GameStatus, string> = {
  'in-progress': 'En cours',
  finished: 'Terminée',
  interrupted: 'Interrompue',
};


export function GameRow({ game, onOpen }: { game: RecordedGame; onOpen(): void }) {
  const result = game.result;
  const winner = result?.outcome === 'win' ? game.players.find(p => p.playerId === result.winnerId) : null;
  return <tr className="cursor-pointer" onClick={onOpen}>
    <td className="whitespace-nowrap">{formatDate(game.startedAt)}<span>{MODE_LABELS[game.mode]}</span></td>
    {game.players.map(p => <td key={p.playerId} className="max-w-56 wrap-anywhere">
      <b>{readingLabel(game, p)}</b><span>{p.commanderName ?? p.commanderId}</span>
    </td>)}
    <td data-status={game.status}>
      {winner ? <b className="result">{readingLabel(game, winner)} gagne</b> :
        result?.outcome === 'draw' ? 'Match nul' : STATUS_LABELS[game.status]}
      {game.reason === 'disconnect' ? <span>{reasons[game.reason]}</span> : winner && <span>{winner.healthPoints} PV restants</span>}
    </td>
    <td className="whitespace-nowrap">{game.turnCount} tour{game.turnCount !== 1 && 's'}<span>{formatDuration(game.durationMinutes)}</span></td>
    <td className="text-right">
      <button type="button" className="link-button" aria-label={'Voir le duel du ' + formatDate(game.startedAt)}
        onClick={event => { event.stopPropagation(); onOpen(); }}>Voir le duel <Icon name="arrow" className="size-4" /></button>
    </td>
  </tr>;
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="secondary"
      >
        Précédent
      </button>
      <span className="text-xs text-slate-600">Page {page} / {totalPages}</span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className="secondary"
      >
        Suivant
      </button>
    </div>
  );
}

export function GameStatsView({ statsController, statsPresenter, historyController, onCampaign }:
  Pick<Composition, 'statsController' | 'statsPresenter' | 'historyController'> & { onCampaign(id: string): void }) {
  const model = useSyncExternalStore(statsPresenter.subscribe, statsPresenter.getViewModel);
  const { latest } = useSyncExternalStore(historyController.subscribe, historyController.getViewModel);
  const { mode, status, campaignId } = model.filters;

  useEffect(() => {
    if (statsPresenter.getViewModel().status !== 'loading') void statsController.refresh();
  }, [statsController, statsPresenter]);

  const open = (id: string) => void statsController.select(id);
  const refresh = () => {
    void statsController.refresh();
    void historyController.load();
  };
  return (
    <div className="space-y-5">
      {latest && !mode && !status && !campaignId && <LatestGame game={latest} onGame={open} onCampaign={onCampaign} />}
      <section className="surface overflow-hidden">
        <header className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="section-title">Historique des parties</h2>
          <div className="flex gap-4">
            {(mode || status || campaignId) && <button type="button" className="link-button"
              onClick={() => void statsController.load()}>Effacer les filtres</button>}
            <button type="button" className="secondary" onClick={refresh} disabled={model.status === 'loading'}>
              <Icon name="refresh" className="size-4" /> Actualiser
            </button>
          </div>
        </header>
        <div className="history-filters">
        <Field label="Mode" className="w-48">
          <select className={inputClass} value={mode ?? ''} onChange={event => {
            const mode = event.target.value as GameMode | '';
            void statsController.load({ ...model.filters, page: 1, mode: mode || undefined,
              campaignId: mode && mode !== 'bot-vs-bot' ? undefined : campaignId });
          }}>
            <option value="">Tous les modes</option>
            {(Object.keys(MODE_LABELS) as GameMode[]).map((m) => (
              <option key={m} value={m}>{MODE_LABELS[m]}</option>
            ))}
          </select>
        </Field>
        <Field label="Statut" className="w-44">
          <select className={inputClass} value={status ?? ''} onChange={event => {
            void statsController.load({ ...model.filters, page: 1, status: (event.target.value as GameStatus) || undefined });
          }}>
            <option value="">Tous les statuts</option>
            {(Object.keys(STATUS_LABELS) as GameStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </Field>
        <CampaignSelect history={historyController} selected={campaignId}
          onSelect={game => void statsController.load({ page: 1, pageSize: 50, status, mode: game ? 'bot-vs-bot' : mode, campaignId: game?.campaignId })} />
        {campaignId && <button type="button" className="link-button"
          onClick={() => onCampaign(campaignId)}>Analyser la campagne</button>}
        </div>
        {(model.status === 'idle' || model.status === 'loading') && (
          <div className="grid place-items-center py-20">
            <p role="status" className="text-sm text-slate-600">Chargement des parties…</p>
          </div>
        )}

        {model.status === 'error' && (
          <div className="grid place-items-center gap-3 py-20">
            <Icon name="warning" className="size-8 text-rose-700" />
            <p role="alert" className="text-sm text-rose-700">{model.error}</p>
            <button
              type="button"
              onClick={refresh}
              className="secondary"
            >
              Réessayer
            </button>
          </div>
        )}

        {model.status === 'ready' && model.games.length === 0 && (
          <div className="grid place-items-center py-20">
            <p className="text-sm text-slate-600">{mode || status || campaignId ? 'Aucune partie ne correspond aux filtres.' : 'Aucune partie enregistrée. Actualisez après la fin de votre partie.'}</p>
            {(mode || status || campaignId) && <button type="button" className="link-button"
              onClick={() => void statsController.load()}>Afficher toutes les parties</button>}
          </div>
        )}

        {model.status === 'ready' && model.games.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="record-table">
                <thead>
                  <tr>
                    {['Début et mode', 'Siège 1', 'Siège 2', 'Résultat', 'Durée', ''].map(h => <th key={h}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {model.games.map((game) => (
                    <GameRow key={game.gameId} game={game} onOpen={() => open(game.gameId)} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2">
              <span className="text-xs text-slate-600">{model.pagination.total} partie{model.pagination.total !== 1 ? 's' : ''}</span>
              <Pagination
                page={model.pagination.page}
                totalPages={model.pagination.totalPages}
                onChange={page => void statsController.load({ ...model.filters, page })}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}