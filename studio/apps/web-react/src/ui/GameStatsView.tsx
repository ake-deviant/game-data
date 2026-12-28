import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import type { RecordedGame, GameMode, GameStatus, ParticipantNames } from '@game-data/application';
import { CampaignSelect } from './CampaignHistory';
import { formatDate, formatDuration, reasons } from './GameReport';
import { Icon, inputClass, Field } from './ui-kit';
import { readingLabel } from './gamePlayerLabel';
import { gamesHomeDate, gamesHomeLabels, gamesHomeTitle } from './gamesHomeLabels';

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

function FaceOff({ game, pseudos }: { game: RecordedGame; pseudos?: ReadonlyMap<string, string> }) {
  const { result, status, players } = game;
  const labels = gamesHomeLabels(game, pseudos);
  const winner = status === 'finished' && result?.outcome === 'win'
    ? players.find(p => p.playerId === result.winnerId) : undefined;
  const label = status !== 'finished' ? STATUS_LABELS[status] : result?.outcome === 'draw'
    ? 'Match nul' : winner ? 'contre' : 'Résultat indisponible';

  const participant = (index: 0 | 1) =>
    <div className="face-player" data-winner={players[index] === winner || undefined}>
      <div>
        <div className="face-name">
          <strong>{labels[index].name}</strong>
          {players[index] === winner && <span className="face-badge">
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h12v5c0 4-2 7-6 7s-6-3-6-7zM6 5H2c0 5 2 6 5 6m11-6h4c0 5-2 6-5 6m-5 4v5m-4 1h8"/>
            </svg>
            Vainqueur
          </span>}
        </div>
        <span className="subtle">{labels[index].detail}</span>
      </div>
      <b>{players[index].healthPoints} <small>PV</small></b>
    </div>;
  return <div className="face-off">
    {participant(0)}
    <span className="face-state" data-status={winner ? 'decided' : status}>{label}</span>
    {participant(1)}
  </div>;
}

function GameSummary({ game, pseudos, onOpen, onCampaign }: {
  game: RecordedGame; pseudos?: ReadonlyMap<string, string>; onOpen(): void; onCampaign?(campaign: string): void;
}) {
  const { startedAt, mode, reason, campaignId, turnCount } = game;
  const date = gamesHomeDate(startedAt);
  const openLabel = date ? 'Voir le duel du ' + date.full : 'Voir le duel · date inconnue';
  return <article className="game-summary">
    <div className="game-start">
      {date ? <time dateTime={startedAt} aria-label={date.full} title={date.full}>
        <span className="game-calendar" aria-hidden="true">
          <strong>{date.day}</strong>
          <span>{date.month}</span>
          {date.year !== new Date().getFullYear() && <small>{date.year}</small>}
        </span>
        <span className="game-clock" aria-hidden="true">{date.time}</span>
      </time> : <span className="subtle">Date inconnue</span>}
      <p className="game-mode">{MODE_LABELS[mode]}</p>
      {(reason === 'disconnect' || reason === 'forfeit') && <p className="subtle">{reasons[reason]}</p>}
    </div>
    <FaceOff game={game} pseudos={pseudos} />
    <div className="game-duration">
      {turnCount} tour{turnCount !== 1 && 's'}
      <p className="subtle">{formatDuration(game.durationMinutes)}</p>
    </div>
    <div className="game-links">
      <button type="button" className={onCampaign ? 'action' : 'link-button'}
        aria-label={openLabel} title={openLabel} onClick={onOpen}>Voir le duel <Icon name="arrow" className="size-4" /></button>
      {onCampaign && campaignId && <button type="button" className="link-button"
        onClick={() => onCampaign(campaignId)}>Analyser la campagne</button>}
    </div>
  </article>;
}

function usePageNames(reader: Composition['participantNames'], page?: readonly RecordedGame[]) {
  const [result, setResult] = useState<{ page: readonly RecordedGame[]; names: ParticipantNames }>();
  useEffect(() => {
    setResult(undefined);
    if (!page?.length) return;
    const request = new AbortController();
    // Au remontage, le rafraîchissement peut immédiatement remplacer la page précédente.
    void Promise.resolve().then(() => reader.execute(page, request.signal)).then(names => {
      if (!request.signal.aborted) setResult({ page, names });
    });
    return () => request.abort();
  }, [page, reader]);
  return result && result.page === page ? result.names : undefined;
}

export function GameStatsView({ statsController, statsPresenter, historyController, participantNames, onCampaign }:
  Pick<Composition, 'statsController' | 'statsPresenter' | 'historyController' | 'participantNames'> & { onCampaign(id: string): void }) {
  const model = useSyncExternalStore(statsPresenter.subscribe, statsPresenter.getViewModel, statsPresenter.getViewModel);
  const history = useSyncExternalStore(historyController.subscribe, historyController.getViewModel, historyController.getViewModel);
  const { mode, status, campaignId, page } = model.filters;
  const filtered = !!(mode || status || campaignId);
  const browsingHistory = filtered || (page ?? 1) > 1;
  const [full, setFull] = useState(browsingHistory);
  const featured = history.latest ?? model.games[0];
  const visible = useMemo(() => {
    if (full || !featured) return model.games;
    return [featured, ...model.games.filter(game => game.gameId !== featured.gameId).slice(0, 4)];
  }, [full, featured, model.games]);
  const games = full ? visible : visible.slice(1);
  const ready = model.status === 'ready' && (full || !history.loading);
  const names = usePageNames(participantNames, ready ? visible : undefined);

  useEffect(() => {
    if (statsPresenter.getViewModel().status !== 'loading') void statsController.refresh();
  }, [statsController, statsPresenter]);

  const open = (id: string) => void statsController.select(id);
  const refresh = () => {
    void statsController.refresh();
    void historyController.load();
  };
  return (
    <div className="games-home space-y-5">
      {!full && history.error && <p role="alert">{history.error}</p>}
      {!full && featured && <section className="surface games-featured">
        <h2 className="eyebrow">{history.latest ? 'Dernière partie de bots' : 'Dernière partie'}</h2>
        <GameSummary game={featured} pseudos={names?.get(featured)} onOpen={() => open(featured.gameId)} onCampaign={onCampaign} />
      </section>}
      <section className="surface games-list">
        <header className="games-header">
          <h2 className="section-title">{full ? 'Historique des parties' :
            featured && !games.length && model.status === 'ready' ? 'Historique' : 'Parties récentes'}</h2>
          <div className="flex flex-wrap gap-4">
            {full && filtered && <button type="button" className="link-button"
              onClick={() => void statsController.load()}>Effacer les filtres</button>}
            <button type="button" className="secondary" onClick={refresh} disabled={model.status === 'loading'}>
              <Icon name="refresh" className="size-4" /> Actualiser
            </button>
            <button type="button" className="secondary" onClick={() => {
              if (full && browsingHistory) void statsController.load();
              setFull(!full);
              window.scrollTo(0, 0);
            }}>
              {full ? <><Icon name="arrow" className="size-4 rotate-180" /> Retour aux parties récentes</>
                : <>Voir tout l’historique <Icon name="arrow" className="size-4" /></>}
            </button>
          </div>
        </header>
        {full && <div className="history-filters">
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
          <CampaignSelect history={historyController} selected={campaignId} title={gamesHomeTitle}
            onSelect={game => void statsController.load({ page: 1, pageSize: 50, status, mode: game ? 'bot-vs-bot' : mode, campaignId: game?.campaignId })} />
          {campaignId && <button type="button" className="link-button"
            onClick={() => onCampaign(campaignId)}>Analyser la campagne</button>}
        </div>}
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
            <p className="text-sm text-slate-600">{filtered ? 'Aucune partie ne correspond aux filtres.' : 'Aucune partie enregistrée. Actualisez après la fin de votre partie.'}</p>
            {filtered && <button type="button" className="link-button"
              onClick={() => void statsController.load()}>Afficher toutes les parties</button>}
          </div>
        )}

        {model.status === 'ready' && games.map(game =>
          <GameSummary key={game.gameId} game={game} pseudos={names?.get(game)} onOpen={() => open(game.gameId)} />)}
        {full && model.status === 'ready' && games.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2">
            <span className="text-xs text-slate-600">{model.pagination.total} partie{model.pagination.total !== 1 ? 's' : ''}</span>
            <Pagination
              page={model.pagination.page}
              totalPages={model.pagination.totalPages}
              onChange={page => {
                void statsController.load({ ...model.filters, page });
                window.scrollTo(0, 0);
              }}
            />
          </div>
        )}
      </section>
    </div>
  );
}
