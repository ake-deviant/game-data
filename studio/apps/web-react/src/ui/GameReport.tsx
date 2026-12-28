import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { DuelReport, GameReason, RecordedGame } from '@game-data/application';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import { gamePlayerLabel } from './gamePlayerLabel';
import { DuelPerformance } from './DuelPerformance';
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
  return game.players.map(p => [p.botId, p.commanderName ?? p.commanderId].filter(Boolean).join(' · ')).join(' contre ');
}

export function gameOutcome(game: RecordedGame) {
  if (game.status === 'in-progress') return 'Partie en cours';
  if (game.status === 'interrupted') return 'Partie interrompue';
  const { result } = game;
  if (result?.outcome === 'draw') return 'Match nul';
  const winner = result && game.players.find(p => p.playerId === result.winnerId);
  return winner ? 'Victoire de ' + gamePlayerLabel(game, winner) : 'Résultat indisponible';
}

export function GameReport({ game, report, onCampaign }: { game: RecordedGame; report?: DuelReport; onCampaign: Props['onCampaign'] }) {
  const { campaignId } = game;
  return <div className="space-y-5">
    <div>
      <h3 className="text-2xl font-semibold text-white">{gameOutcome(game)}</h3>
      <p className="mt-1 text-slate-400">{game.turnCount} tour{game.turnCount !== 1 && 's'} · {formatDuration(game.durationMinutes)} · {formatDate(game.startedAt)}{game.reason && ' · ' + reasons[game.reason]}</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {game.players.map((player, index) => {
        const winner = game.result?.outcome === 'win' && game.result.winnerId === player.playerId;
        return <div key={player.playerId} className={'rounded-xl border p-4 ' + (winner
          ? 'border-amber-400/40 bg-amber-400/10' : 'border-slate-700 bg-slate-950/60')}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-400">Siège {index + 1} · {player.commanderName ?? player.commanderId}</p>
              <p className="mt-1 flex items-center gap-1 break-words text-base font-semibold" style={{ color: index ? '#fda4af' : '#7dd3fc' }}>
                {winner && <Icon name="crown" className="size-4 text-amber-300" />}{gamePlayerLabel(game, player)}
              </p>
            </div>
            <p className="text-2xl font-semibold tabular-nums">{player.healthPoints} <span className="text-sm">PV</span></p>
          </div>
        </div>;
      })}
    </div>
    <DuelPerformance game={game} report={report} />
    <details className="break-all text-xs text-slate-400">
      <summary className="cursor-pointer">Détails techniques</summary>
      {game.endedAt && <p>Fin le {formatDate(game.endedAt)}</p>}
      <p>Partie · {game.gameId}</p>
      {campaignId && <p>Campagne · {campaignId}</p>}
      {game.players.map(p => <p key={p.playerId}>{gamePlayerLabel(game, p)} · {p.controller} · PV bruts {p.rawHealthPoints ?? 'inconnus'}</p>)}
    </details>
    {campaignId && <button type="button" className="font-semibold text-amber-300 hover:underline"
      onClick={() => onCampaign(campaignId)}>Bilan de la campagne →</button>}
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
    className="m-auto w-[min(96vw,72rem)] max-h-[94vh] rounded-2xl border border-white/15 bg-slate-900 px-5 pb-5 text-sm text-slate-100 shadow-2xl backdrop:bg-black/70">
    <header className="sticky top-0 z-10 flex items-center justify-between bg-slate-900 py-3">
      <h2 id="game-report-title" className="text-xs font-bold uppercase tracking-widest text-amber-300">Bilan de la partie</h2>
      <button type="button" className="flex items-center gap-1 rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-800" onClick={close}>
        Fermer <Icon name="close" className="size-4" />
      </button>
    </header>
    {detailStatus === 'loading' && <p role="status">Chargement du bilan…</p>}
    {detailStatus === 'error' && <p role="alert">{detailError}</p>}
    {selectedGame && <GameReport game={selectedGame} report={report} onCampaign={id => { close(); onCampaign(id); }} />}
  </dialog>;
}
