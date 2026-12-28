import { useEffect, useSyncExternalStore } from 'react';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import type { RecordedGame, GameMode, GameStatus } from '@game-data/application';
import { CampaignSelect, LatestGame } from './CampaignHistory';
import { formatDate, formatDuration, reasons } from './GameReport';
import { Icon, inputClass, Field } from './ui-kit';
import { gamePlayerLabel } from './gamePlayerLabel';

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

const STATUS_COLORS: Record<GameStatus, string> = {
  'in-progress': 'text-sky-300 bg-sky-400/10 border-sky-400/20',
  finished: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  interrupted: 'text-slate-400 bg-slate-400/10 border-slate-400/20',
};

function StatusBadge({ status }: { status: GameStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLORS[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

function GameRow({ game, onOpen }: { game: RecordedGame; onOpen(): void }) {
  const winResult = game.result?.outcome === 'win' ? game.result : null;
  const winner = winResult ? game.players.find((p) => p.playerId === winResult.winnerId) : null;

  return (
    <tr
      className="cursor-pointer border-b border-white/[0.04] transition hover:bg-white/[0.02]"
      onClick={onOpen}
    >
      <td className="px-4 py-3 whitespace-nowrap">
        <button type="button" className="rounded-lg border border-amber-300/30 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-300/10"
          onClick={event => { event.stopPropagation(); onOpen(); }}>Voir le bilan</button>
      </td>
      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{formatDate(game.startedAt)}</td>
      <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
        {MODE_LABELS[game.mode]}
      </td>
      <td className="px-4 py-3 text-xs">
        {game.players.map((p) => (
          <div key={p.playerId} className="max-w-[14rem]">
            <div className="truncate text-slate-300">
              {gamePlayerLabel(game, p)}
              <span className="ml-1 text-slate-600">({p.controller})</span>
            </div>
            <div className="truncate text-slate-500">{p.commanderName ?? p.commanderId}</div>
          </div>
        ))}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={game.status} />
        {game.reason === 'disconnect' && <div className="mt-1 text-xs text-slate-400">{reasons[game.reason]}</div>}
      </td>
      <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">
        {game.result === null
          ? '—'
          : game.result.outcome === 'draw'
            ? 'Égalité'
            : winner
              ? `${gamePlayerLabel(game, winner)} — ${winner.healthPoints} PV`
              : '—'}
      </td>
      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{game.turnCount} tours</td>
      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{formatDuration(game.durationMinutes)}</td>
    </tr>
  );
}

function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06]">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-slate-400 transition hover:border-white/[0.16] hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
      >
        Précédent
      </button>
      <span className="text-xs text-slate-500">Page {page} / {totalPages}</span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-slate-400 transition hover:border-white/[0.16] hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-30"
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
    <div className="space-y-6">
      {latest && !mode && !status && !campaignId && <LatestGame game={latest} onGame={open} onCampaign={onCampaign} />}
      <div className="flex flex-wrap items-end gap-3">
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
        {campaignId && <button type="button" className="py-2.5 text-sm text-amber-300"
          onClick={() => onCampaign(campaignId)}>Bilan de la campagne</button>}
        <button
          type="button"
          onClick={refresh}
          disabled={model.status === 'loading'}
          className="flex items-center gap-2 rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-sm text-slate-400 transition hover:border-white/[0.16] hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon name="upload" className="size-4 rotate-180" />
          Actualiser
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-slate-900/65 shadow-2xl shadow-black/10">
        {(model.status === 'idle' || model.status === 'loading') && (
          <div className="grid place-items-center py-20">
            <p role="status" className="text-sm text-slate-400">Chargement des parties…</p>
          </div>
        )}

        {model.status === 'error' && (
          <div className="grid place-items-center gap-3 py-20">
            <Icon name="warning" className="size-8 text-rose-400/60" />
            <p role="alert" className="text-sm text-rose-300">{model.error}</p>
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg border border-amber-400/30 px-3 py-2 text-sm text-amber-300 hover:border-amber-400/50 transition"
            >
              Réessayer
            </button>
          </div>
        )}

        {model.status === 'ready' && model.games.length === 0 && (
          <div className="grid place-items-center py-20">
            <p className="text-sm text-slate-500">{mode || status || campaignId ? 'Aucune partie ne correspond aux filtres.' : 'Aucune partie enregistrée. Actualisez après la fin de votre partie.'}</p>
            {(mode || status || campaignId) && <button type="button" className="mt-3 text-sm text-amber-300"
              onClick={() => void statsController.load()}>Afficher toutes les parties</button>}
          </div>
        )}

        {model.status === 'ready' && model.games.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    {['Bilan', 'Date', 'Mode', 'Joueurs', 'Statut', 'Résultat', 'Tours', 'Durée'].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {model.games.map((game) => (
                    <GameRow key={game.gameId} game={game} onOpen={() => open(game.gameId)} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2">
              <span className="text-xs text-slate-500">{model.pagination.total} partie{model.pagination.total !== 1 ? 's' : ''}</span>
              <Pagination
                page={model.pagination.page}
                totalPages={model.pagination.totalPages}
                onChange={page => void statsController.load({ ...model.filters, page })}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
