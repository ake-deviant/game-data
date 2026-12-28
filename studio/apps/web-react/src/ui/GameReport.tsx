import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { DuelReport, GameReason, RecordedGame } from '@game-data/application';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import { gamePlayerLabel, readingLabel } from './gamePlayerLabel';
import { DuelPerformance, seatColors } from './DuelPerformance';
import { Icon } from './ui-kit';

type Props = Pick<ReturnType<typeof gameStatsComposition>, 'statsPresenter' | 'statsController'> & {
  onCampaign(campaignId: string): void;
};

export const reasons: Record<NonNullable<GameReason>, string> = {
  combat: 'Combat', forfeit: 'Abandon', disconnect: 'Défaite par déconnexion', removed: 'Interruption',
};

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'medium' });
}

export function formatDuration(minutes: number | null) {
  if (minutes === null) return 'Durée inconnue';
  const seconds = Math.round(minutes * 60);
  if (seconds < 60) return seconds + ' s';
  return Math.floor(seconds / 60) + ' min ' + String(seconds % 60).padStart(2, '0') + ' s';
}

export function gameTitle(game: RecordedGame) {
  return game.players.map(p => [readingLabel(game, p), p.commanderName ?? p.commanderId].filter(Boolean).join(' · ')).join(' contre ');
}

export function gameOutcome(game: RecordedGame) {
  if (game.status === 'in-progress') return 'Partie en cours';
  if (game.status === 'interrupted') return 'Partie interrompue';
  const { result } = game;
  if (result?.outcome === 'draw') return 'Match nul';
  const winner = result && game.players.find(p => p.playerId === result.winnerId);
  if (!winner) return 'Résultat indisponible';
  const name = readingLabel(game, winner);
  return 'Victoire de ' + (name.startsWith('IA v') ? 'l’' : '') + name;
}

export function GameReport({ game, report }: { game: RecordedGame; report?: DuelReport; onCampaign: Props['onCampaign'] }) {
  const { campaignId } = game;
  return <div className="space-y-4">
    <div className="report-result">
      <div>
        <h3 className="text-2xl font-semibold tracking-tight">{gameOutcome(game)}</h3>
        <p className="subtle mt-1">{game.turnCount} tour{game.turnCount !== 1 && 's'} · {formatDuration(game.durationMinutes)} · {formatDate(game.startedAt)}{game.reason && ' · ' + reasons[game.reason]}</p>
      </div>
      <div className="flex items-center flex-wrap gap-6">
        {game.players.map((player, index) => <div key={player.playerId} className="report-score">
          <div>
            <b style={{ color: seatColors[index] }}>{readingLabel(game, player)}</b>
            <p className="subtle">{player.commanderName ?? player.commanderId}</p>
          </div>
          <strong>{player.healthPoints} <span className="text-sm">PV</span></strong>
        </div>)}
      </div>
    </div>
    <DuelPerformance key={game.gameId} game={game} report={report} />
    <details className="break-all subtle">
      <summary className="cursor-pointer">Détails techniques</summary>
      {game.endedAt && <p>Fin le {formatDate(game.endedAt)}</p>}
      <p>Partie · {game.gameId}</p>
      {campaignId && <p>Campagne · {campaignId}</p>}
      {game.players.map((p, index) => <p key={p.playerId}>Siège {index + 1} · {gamePlayerLabel(game, p)} · {p.controller} · PV bruts {p.rawHealthPoints ?? 'inconnus'}</p>)}
    </details>

  </div>;
}

export function GameReportDialog({ statsController, statsPresenter, onCampaign }: Props) {
  const { detailStatus, detailError, selectedGame, report } = useSyncExternalStore(statsPresenter.subscribe, statsPresenter.getViewModel);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = detailStatus !== 'idle';
  useEffect(() => {
    if (open) { dialog.current?.showModal(); dialog.current?.scrollTo(0, 0); }
    else dialog.current?.close();
  }, [open]);
  const close = () => statsController.clearDetail();
  return <dialog ref={dialog} onCancel={close} aria-labelledby="game-report-title"
    className="report">
    <header>

      <button type="button" className="secondary" onClick={close}>
        <Icon name="arrow" className="size-4 rotate-180" /> Retour
      </button>
      <h2 id="game-report-title" className="eyebrow">Bilan de la partie</h2>
      {selectedGame?.campaignId && <button type="button" className="link-button ml-auto"
        onClick={() => { close(); onCampaign(selectedGame.campaignId!); }}>Analyser la campagne <Icon name="arrow" className="size-4" /></button>}
    </header>
    {detailStatus === 'loading' && <p role="status">Chargement du bilan…</p>}
    {detailStatus === 'error' && <p role="alert">{detailError}</p>}
    {selectedGame && <GameReport game={selectedGame} report={report} onCampaign={id => { close(); onCampaign(id); }} />}
  </dialog>;
}