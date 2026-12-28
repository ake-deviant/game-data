import { useEffect, useSyncExternalStore } from 'react';
import type { AnalyticsController, AnalyticsSection, DuelAnalysis } from '@game-data/presentation';
import { InsightsView, JourneysView } from './AnalyticsReports';
import { LatestGame, HistoryControls, reportButton } from './CampaignHistory';
import { formatDate, gameTitle, gameOutcome } from './GameReport';
import { card, table, rate } from './analyticsStyles';

const field = 'block mt-1 rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-slate-100';
const button = 'rounded-lg bg-amber-300 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-200 disabled:opacity-50';
const sources = { human: 'Duels humains en ligne', simulation: 'Campagne de bots', client: 'Parcours client' };
const sections = { confrontations: 'Confrontations', pace: 'Rythme', balance: 'Équilibrage', bots: 'Bots', quality: 'Qualité' };
const choice = 'rounded-lg border border-transparent px-3 py-2 font-semibold hover:bg-white/5 aria-pressed:border-amber-400/30 aria-pressed:bg-amber-400/10 aria-pressed:text-amber-300';

export function AnalyticsView({ controller, onGame, onGames }: {
  controller: AnalyticsController; onGame(id: string): void; onGames(id: string): void;
}) {
  const { period, versions, selected, status, result, error, source, campaignId, section, insights, journeys, games } = useSyncExternalStore(
    controller.subscribe, controller.getViewModel, controller.getViewModel,
  );
  const busy = status === 'loading';
  const client = source === 'client';
  const simulation = source === 'simulation';
  const { campaigns, latest, error: historyError, loading } = useSyncExternalStore(
    controller.history.subscribe, controller.history.getViewModel, controller.history.getViewModel,
  );
  const first = campaigns[0]?.campaignId;
  useEffect(() => {
    if (simulation && !campaignId && first) void controller.openCampaign(first);
  }, [simulation, campaignId, first, controller]);
  const available: AnalyticsSection[] = [simulation ? 'bots' : 'confrontations', 'pace', 'balance', 'quality'];
  return (
    <section className="space-y-5 text-sm text-slate-300">
      {!simulation && !client && latest && <LatestGame game={latest} onGame={onGame} onCampaign={id => void controller.openCampaign(id)} />}
      <div className={card}>
        <nav className="flex flex-wrap gap-2" aria-label="Source du bilan">
          {(['human', 'simulation', 'client'] as const).map(key =>
            <button type="button" className={choice} key={key} aria-pressed={key === source}
              onClick={() => controller.changeSource(key)}>{sources[key]}</button>)}
        </nav>
        {simulation ? <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Campagnes récentes</h2>
            <button type="button" className="text-amber-300 hover:underline" disabled={busy || loading}
              onClick={() => { void controller.history.load(); if (campaignId) void controller.openCampaign(campaignId); }}>Actualiser</button>
          </div>
          {campaigns.length > 0 && <div className="grid max-h-56 gap-2 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
            {campaigns.map(game => <button key={game.campaignId} type="button"
              className={choice + ' border-white/10 text-left'} aria-pressed={game.campaignId === campaignId}
              onClick={() => void controller.openCampaign(game.campaignId)}>
              <span className="block text-xs font-normal">{formatDate(game.startedAt)}</span>
              {gameTitle(game)}
            </button>)}
          </div>}
          <HistoryControls history={controller.history} />
          {!first && !historyError && !loading && !campaignId && <p>Aucune campagne enregistrée. Retrouvez les parties hors campagne dans l’onglet Parties.</p>}
          {games && games.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/60 p-4">
            <div>
              <p className="font-semibold text-white">{games.length === 1 ? 'Partie unique' : games.length + ' parties · Dernière partie'} · {gameTitle(games[0])}</p>
              <p className="mt-1">{formatDate(games[0].startedAt)} · {gameOutcome(games[0])}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className="text-amber-300 hover:underline" onClick={() => onGames(campaignId)}>Voir les parties</button>
              <button type="button" className={reportButton} onClick={() => onGame(games[0].gameId)}>Voir le bilan</button>
            </div>
          </div>}
          {games && !busy && !versions && !error && <p>{games.length === 0 ? 'Aucune partie trouvée pour cette campagne.'
            : 'Aucune fin de partie enregistrée. Actualisez après la fin du duel.'}</p>}
        </> : <>
        <p>{client ? 'Réception des observations en UTC. Un envoi différé peut changer de période.'
          : 'Fin de partie en UTC. Les versions sont celles chargées par le serveur.'} Période de 31 jours maximum.</p>
        <form className="flex flex-wrap items-end gap-4" onSubmit={event => {
          event.preventDefault();
          if (client) void controller.loadJourneys();
          else void controller.loadVersions();
        }}>
          {(['fromInclusive', 'toExclusive'] as const).map(key => (
            <label key={key}>{key === 'fromInclusive' ? 'Début inclus' : 'Fin exclue'}
              <input className={field} type="date" required value={period[key].slice(0, 10)} onChange={event => {
                const day = event.target.value;
                controller.changePeriod({ ...period, [key]: day ? day + 'T00:00:00Z' : '' });
              }} />
            </label>
          ))}
          <button type="submit" className={button} disabled={busy}>{client ? 'Charger les parcours' : 'Rechercher les versions'}</button>
        </form>
        </>}
        {versions && (versions.items.length === 0
          ? <p role="status">{simulation ? 'Aucune mesure de groupe enregistrée. Le bilan individuel reste accessible.' : 'Aucune paire de versions disponible sur cette période.'}</p>
          : (!simulation || versions.items.length > 1) && <div className="flex flex-wrap items-end gap-4">
              {simulation && <p>Cette campagne couvre plusieurs versions. Les mesures portent sur la version affichée.</p>}
              <label className="max-w-full">Règles et catalogue
                <select className={field + ' max-w-full'} value={selected ?? ''} onChange={event => void controller.select(Number(event.target.value))}>
                  <option value="" disabled>Choisir une paire</option>
                  {versions.items.map((v, i) => <option key={i} value={i}>{v.rulesetVersion} · {v.catalogVersion}</option>)}
                </select>
              </label>
              {!simulation && selected !== undefined && <button className={button} disabled={busy} onClick={() => void controller.select(selected)}>Actualiser</button>}
            </div>)}
        {versions && !simulation && <p>Bilans historiques seuls, sans version attribuée sur la période · {result?.quality.historyOnlyGames ?? versions.historyOnlyGames}</p>}
        {!client && (!simulation || insights) && <nav className="flex flex-wrap gap-2 border-t border-white/10 pt-3" aria-label="Indicateurs">
          {available.map(key => <button type="button" key={key} className={choice} aria-pressed={key === section}
            disabled={busy} onClick={() => void controller.changeSection(key)}>{sections[key]}</button>)}
        </nav>}
        {busy && <p role="status">Chargement…</p>}
        {error && <p role="alert" className="text-rose-300">{error}</p>}
      </div>
      {result && <DuelReport result={result} />}
      {insights && <InsightsView data={insights} section={section} />}
      {journeys && <JourneysView report={journeys} />}
    </section>
  );
}

function DuelReport({ result }: { result: DuelAnalysis }) {
  const { report, quality, rows, reconciled, reconciliation } = result;
  return (
    <>
      <div className={card}>
        <h3 className="font-bold text-white">{report.synthetic && 'DÉMONSTRATION FICTIVE · '}{quality.completeGames} duels vérifiés au combat, hors miroirs</h3>
        <p>A et B suivent l’ordre des identifiants des commandants, tous sièges confondus. Le taux décisif exclut les nuls. Le taux global les inclut.</p>
        {rows.length === 0 ? <p>Aucune confrontation éligible.</p> : <div className="overflow-x-auto">
          <table className={table}>
            <thead><tr>{['A', 'B', 'Duels', 'Victoires A', 'Victoires B', 'Nuls', 'Décisions', 'A décisif', 'B décisif', 'A global', 'B global'].map(title => <th key={title}>{title}</th>)}</tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.commanderA + '/' + row.commanderB}>
                <td>{row.commanderA}</td><td>{row.commanderB}</td><td>{row.completedGames}</td>
                <td>{row.winsA}</td><td>{row.winsB}</td><td>{row.draws}</td><td>{row.decisiveGames}</td>
                <td className="text-amber-300">{rate(row.decisiveWinRateA)}</td><td>{rate(row.decisiveWinRateB)}</td>
                <td>{rate(row.winRateA)}</td><td>{rate(row.winRateB)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
        <p className="text-xs text-slate-400">{report.generatedAt} · {report.metricVersion} · format {report.schemaVersion}</p>
      </div>
      <div className={card}>
        <h3 className="font-bold text-white">Contrôle des résultats</h3>
        <p className={reconciled ? 'text-emerald-300' : 'text-amber-300'}>
          {reconciled ? 'Aucun écart détecté entre les bilans.' : 'Écart ou données incomplètes.'} Bilans incomplets · {quality.incompleteGames} · Divergences · {quality.mismatchedGames}
        </p>
        <p>Comparaison des parties ouvertes hors miroirs, avec interruptions. Les totaux peuvent différer du tableau des combats vérifiés.</p>
        <div className="overflow-x-auto">
          <table className={table}>
            <thead><tr><th>Source</th><th>Victoires A</th><th>Victoires B</th><th>Nuls</th><th>Interruptions</th></tr></thead>
            <tbody>{(['facts', 'gameResults'] as const).map(key => {
              const balance = reconciliation[key];
              return <tr key={key}><th>{key === 'facts' ? 'Faits du moteur' : 'Historique du jeu'}</th>
                <td>{balance.winsA}</td><td>{balance.winsB}</td><td>{balance.draws}</td><td>{balance.interruptions}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <p>Hors classement · Forfaits {quality.forfeits} · Déconnexions {quality.disconnects} · Interruptions {quality.interruptions} · Miroirs {quality.mirrors}</p>
        <p className={quality.dropped ? 'text-amber-300' : undefined}>Depuis le démarrage du serveur, toutes sources · Doublons {quality.duplicates} · Pertes {quality.dropped} · En attente {quality.pending}</p>
      </div>
    </>
  );
}
