import { botLabel, displayText } from './gamePlayerLabel';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import type { BotMatchup } from '@game-data/application';
import { matchupProblem } from '@game-data/presentation';
import { CampaignSelect } from './CampaignHistory';
import { GameRow, Pagination } from './GameStatsView';
import { Icon, inputClass, Field } from './ui-kit';

type Composition = ReturnType<typeof gameStatsComposition>;

function formatRate(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('fr-FR')} %`;
}

export function BotComparisonView({ comparisonController, comparisonPresenter, historyController, onGame }:
  Pick<Composition, 'comparisonController' | 'comparisonPresenter' | 'historyController'> & { onGame(id: string): void }) {
  const model = useSyncExternalStore(comparisonPresenter.subscribe, comparisonPresenter.getViewModel, comparisonPresenter.getViewModel);
  const { campaigns } = useSyncExternalStore(historyController.subscribe, historyController.getViewModel, historyController.getViewModel);
  const known = campaigns.flatMap(game => game.players);
  const bots = [...new Set(known.flatMap(p => p.botId ? [p.botId] : []))];
  const commanders = new Map(known.map(p => [p.commanderId, p.commanderName]));
  const [draft, setDraft] = useState(model.matchup);
  const matchesOnlyFinished = model.matchesStatusFilter === 'finished';
  const filters: BotMatchup = {
    botA: draft.botA.trim(), botB: draft.botB.trim(),
    commanderA: draft.commanderA?.trim() || undefined, commanderB: draft.commanderB?.trim() || undefined,
    campaignId: draft.campaignId?.trim() || undefined,
  };
  const problem = matchupProblem(filters);

  useEffect(() => {
    if (comparisonPresenter.getViewModel().comparisonStatus !== 'loading') void comparisonController.refresh();
  }, [comparisonController, comparisonPresenter]);

  const handleStatusToggle = (finished: boolean) => {
    void comparisonController.loadMatches(1, finished ? 'finished' : undefined);
  };

  const handlePageChange = (page: number) => {
    void comparisonController.loadMatches(page, matchesOnlyFinished ? 'finished' : undefined);
  };

  const { comparison, matchup } = model;
  const totalsOnly = !matchup.campaignId && matchup.botA === matchup.botB && matchup.commanderA === matchup.commanderB;

  return (
    <div className="space-y-5">
      <div className="task-columns">
        <section className="surface p-5 space-y-3">
          <h2 className="section-title">Qui comparer ?</h2>
          <p className="subtle">Choisissez une campagne ou une IA suggérée. Vous pouvez aussi saisir un identifiant.</p>
          <form className="space-y-3" onSubmit={event => {
            event.preventDefault();
            if (!problem) void comparisonController.compare(filters, model.matchesStatusFilter);
          }}>
            <CampaignSelect history={historyController} selected={draft.campaignId} onSelect={game => {
              if (!game) return setDraft({ ...draft, campaignId: undefined });
              const [a, b] = game.players[0].playerId === 'B' ? [game.players[1], game.players[0]] : game.players;
              setDraft({ campaignId: game.campaignId, botA: a.botId ?? '', botB: b.botId ?? '',
                commanderA: a.commanderId, commanderB: b.commanderId });
            }} />
            <datalist id="known-bots">{bots.map(id => <option key={id} value={id}>{botLabel(id)}</option>)}</datalist>
            <datalist id="known-commanders">{[...commanders].map(([id, name]) => <option key={id} value={id}>{displayText(name ?? id, id)}</option>)}</datalist>
            {(['A', 'B'] as const).map(side => (
              <div key={side} className="grid grid-cols-2 gap-3">
                <Field label={`Bot ${side}`}>
                  <input list="known-bots" className={inputClass} value={draft[`bot${side}`]}
                    onChange={event => setDraft({ ...draft, [`bot${side}`]: event.target.value })} />
                </Field>
                <Field label={`Commandant ${side}`}>
                  <input list="known-commanders" className={inputClass} placeholder="Tous" value={draft[`commander${side}`] ?? ''}
                    onChange={event => setDraft({ ...draft, [`commander${side}`]: event.target.value })} />
                </Field>
              </div>
            ))}
            <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={!!problem || model.comparisonStatus === 'loading'}
              className="action"
            >
              <Icon name="stats" className="size-4" />
              Comparer
            </button>
            <button
              type="button"
              onClick={() => { setDraft(matchup); void comparisonController.refresh(); }}
              disabled={model.comparisonStatus === 'loading'}
              className="secondary"
            >
              <Icon name="refresh" className="size-4" />
              Actualiser
            </button>
            </div>
          </form>
          {problem && <p className="notice">{problem}</p>}
        </section>

        <section className="surface p-5 space-y-4">
          <h2 className="section-title">Résultats de la comparaison</h2>
          <p className="subtle">{matchup.campaignId ? 'Campagne sélectionnée' : 'Toutes les parties'}</p>
          {(Object.keys(filters) as (keyof BotMatchup)[]).some(key => filters[key] !== matchup[key]) &&
            <p className="notice">Cliquez sur « Comparer » pour appliquer les changements.</p>}
      {model.comparisonStatus === 'loading' && (
        <p role="status" className="text-sm text-slate-600">Chargement de la comparaison…</p>
      )}
      {model.comparisonStatus === 'error' && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.05] px-4 py-3">
          <Icon name="warning" className="size-5 shrink-0 text-rose-700" />
          <p className="text-sm text-rose-700">{model.comparisonError}</p>
        </div>
      )}
      {model.comparisonStatus === 'ready' && comparison && comparison.totalGames > 0 && (
        <>
          {totalsOnly ? <p>{botLabel(matchup.botA)} · {matchup.commanderA} — Les deux bots sont identiques.
            Choisissez une campagne pour distinguer leurs résultats.</p> : <table className="analysis-table text-sm">
            <thead><tr><th>IA et commandant</th><th>Victoires</th><th>Défaites</th><th>Hors nuls</th><th>Nuls inclus</th></tr></thead>
            <tbody>{comparison.bots.map((bot, i) => <tr key={i}>
              <th scope="row">{i === 0 ? 'A' : 'B'} · {botLabel(bot.botId)}
                <p className="font-normal">{bot.commanderId ?? 'Tous les commandants'}</p>
              </th>
              <td className="text-xl font-semibold">{bot.wins}</td><td>{bot.losses}</td>
              <td className="font-semibold">{formatRate(bot.decisiveWinRatePercent)}</td><td>{formatRate(bot.winRatePercent)}</td>
            </tr>)}</tbody>
          </table>}
          <p className="text-sm">Total · {comparison.totalGames} &nbsp; Terminées · {comparison.finishedGames} &nbsp; Décisives · {comparison.decidedGames} &nbsp; Nuls · {comparison.draws}</p>
          <p className="subtle">En cours · {comparison.inProgressGames} &nbsp; Interrompues · {comparison.interruptedGames}</p>
          {!totalsOnly && <details className="report-details"><summary>Comment lire les taux ?</summary>
            Le taux de victoire hors nuls porte sur les parties décisives. Le second inclut toutes les parties terminées. Un tiret indique un taux indisponible.
            {matchup.campaignId && <p className="break-all">Campagne · {displayText(matchup.campaignId, 'Campagne sélectionnée')}</p>}
          </details>}
        </>
      )}
      {model.comparisonStatus === 'ready' && comparison && comparison.totalGames === 0 && (
        <p className="text-sm text-slate-600">Aucune confrontation enregistrée entre ces deux bots.</p>
      )}

        </section>
      </div>
      <div className="surface overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3">
          <h3 className="section-title">Parties de la comparaison</h3>
          <div className="segmented">
            {(['', 'finished'] as const).map((val) => {
              const active = (val === 'finished') === matchesOnlyFinished;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleStatusToggle(val === 'finished')}
                  aria-pressed={active}
                >
                  {val === 'finished' ? 'Terminées' : 'Toutes'}
                </button>
              );
            })}
          </div>
        </div>

        {model.matchesStatus === 'loading' && (
          <div className="grid place-items-center py-12">
            <p role="status" className="text-sm text-slate-600">Chargement des confrontations…</p>
          </div>
        )}
        {model.matchesStatus === 'error' && (
          <div className="grid place-items-center gap-3 py-12">
            <Icon name="warning" className="size-6 text-rose-700" />
            <p className="text-sm text-rose-700">{model.matchesError}</p>
          </div>
        )}
        {model.matchesStatus === 'ready' && model.matches.length === 0 && (
          <div className="grid place-items-center py-12">
            <p className="text-sm text-slate-600">Aucune confrontation enregistrée.</p>
          </div>
        )}
        {model.matchesStatus === 'ready' && model.matches.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="record-table">
                <thead><tr>{['Début et mode', 'Adversaires', 'Résultat', 'Durée', ''].map(h => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {model.matches.map(game => <GameRow key={game.gameId} game={game} onOpen={() => onGame(game.gameId)} />)}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2">
              <span className="text-xs text-slate-600">{model.matchesPagination.total} confrontation{model.matchesPagination.total !== 1 ? 's' : ''}</span>
              <Pagination
                page={model.matchesPagination.page}
                totalPages={model.matchesPagination.totalPages}
                onChange={handlePageChange}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
