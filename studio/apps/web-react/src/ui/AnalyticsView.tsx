import { useEffect, useSyncExternalStore } from 'react';
import type { AnalyticsController, AnalyticsSection, DuelAnalysis } from '@game-data/presentation';
import { InsightsView, JourneysView } from './AnalyticsReports';
import { HistoryControls, reportButton } from './CampaignHistory';
import { formatDate, gameTitle, gameOutcome } from './GameReport';
import { card, table, rate } from './analyticsStyles';

const field = 'studio-input';
const button = 'action';
const sources = { human: 'Duels humains en ligne', simulation: 'Campagne de bots', client: 'Parcours client' };
const sections = { confrontations: 'Confrontations', pace: 'Rythme', balance: 'Équilibrage', bots: 'Bots', quality: 'Qualité' };
const questions = {
  human: 'Comparer les commandants et la durée des parties.',
  simulation: 'Étudier une série et les revanches entre IA.',
  client: 'Suivre les étapes et les erreurs signalées.',
};

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'UTC', dateStyle: 'medium' });

export function AnalyticsView({ controller, onGame, onGames }: {
  controller: AnalyticsController; onGame(id: string): void; onGames(id: string): void;
}) {
  const { period, versions, selected, status, result, error, source, campaignId, section, insights, journeys, games } = useSyncExternalStore(
    controller.subscribe, controller.getViewModel, controller.getViewModel,
  );
  const busy = status === 'loading';
  const client = source === 'client';
  const simulation = source === 'simulation';
  const { campaigns, error: historyError, loading } = useSyncExternalStore(
    controller.history.subscribe, controller.history.getViewModel, controller.history.getViewModel,
  );
  const hasSelection = selected !== undefined || !!journeys;
  const historyOnly = result?.quality.historyOnlyGames ?? versions?.historyOnlyGames;
  const first = campaigns[0]?.campaignId;
  useEffect(() => {
    if (simulation && !campaignId && first) void controller.openCampaign(first);
  }, [simulation, campaignId, first, controller]);
  const available: AnalyticsSection[] = [simulation ? 'bots' : 'confrontations', 'pace', 'balance', 'quality'];
  return (
    <section className="analytics space-y-4 text-sm">
      <nav className="analysis-sources" aria-label="Source du bilan">
        {(['human', 'simulation', 'client'] as const).map(key =>
          <button type="button" key={key} aria-pressed={key === source} onClick={() => controller.changeSource(key)}>
            <b>{sources[key]}</b><span>{questions[key]}</span>
          </button>)}
      </nav>
      <div className={card}>
        {simulation ? <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex-1 min-w-48">
              <span className="studio-label">Campagnes récentes</span>
              <select className={field} disabled={loading || !campaigns.length} value={campaignId || ''}
                onChange={event => void controller.openCampaign(event.target.value)}>
                {!campaigns.some(game => game.campaignId === campaignId) && <option value={campaignId || ''} disabled>
                  {campaignId ? 'Campagne sélectionnée' : 'Choisir une campagne'}
                </option>}
                {campaigns.map(game => <option key={game.campaignId} value={game.campaignId}>
                  {formatDate(game.startedAt)} · {gameTitle(game)}
                </option>)}
              </select>
            </label>
            <HistoryControls history={controller.history} />
            <button type="button" className="secondary" disabled={busy || loading}
              onClick={() => { void controller.history.load(); if (campaignId) void controller.openCampaign(campaignId); }}>Actualiser</button>
          </div>
          {!first && !historyError && !loading && !campaignId && <p>Aucune campagne enregistrée. Retrouvez les parties hors campagne dans l’onglet Parties.</p>}
          {games && games.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <div>
              <p className="font-semibold text-slate-900">{games.length === 1 ? 'Partie unique' : games.length + ' parties · Dernière partie'} · {gameTitle(games[0])}</p>
              <p className="mt-1">{formatDate(games[0].startedAt)} · {gameOutcome(games[0])}</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className="link-button" onClick={() => onGames(campaignId)}>Voir les parties</button>
              <button type="button" className={reportButton} onClick={() => onGame(games[0].gameId)}>Voir le duel</button>
            </div>
          </div>}
          {games && !busy && !versions && !error && <p>{games.length === 0 ? 'Aucune partie trouvée pour cette campagne.'
            : 'Aucune fin de partie enregistrée. Actualisez après la fin du duel.'}</p>}
        </> : <>
        <details open={!hasSelection} className="space-y-3">
          <summary>{hasSelection
            ? `Du ${dayLabel(period.fromInclusive)} au ${dayLabel(period.toExclusive)} exclu · UTC · Modifier les filtres`
            : 'Période du bilan'}</summary>
        <h2 className="text-base font-semibold">{client ? 'Quand les observations ont-elles été reçues ?' : 'Sur quelle période les duels se sont-ils terminés ?'}</h2>
        <form className="flex flex-wrap items-end gap-4" onSubmit={event => {
          event.preventDefault();
          if (client) void controller.loadJourneys();
          else void controller.loadVersions();
        }}>
          {(['fromInclusive', 'toExclusive'] as const).map(key => (
            <label key={key}><span className="studio-label">{key === 'fromInclusive' ? 'Début inclus' : 'Fin exclue'}</span>
              <input className={field} type="date" required value={period[key].slice(0, 10)} onChange={event => {
                const day = event.target.value;
                controller.changePeriod({ ...period, [key]: day ? day + 'T00:00:00Z' : '' });
              }} />
            </label>
          ))}
          <button type="submit" className={button} disabled={busy}>{client ? 'Charger les parcours' : 'Rechercher les versions'}</button>
          <p className="subtle self-end mb-2">31 jours maximum · UTC{client && ' · Un envoi différé peut changer de période.'}</p>
        </form>
        {versions && versions.items.length > 0 && <VersionChoice controller={controller} />}
        </details>
        </>}
        {simulation && versions && versions.items.length > 1 && <VersionChoice controller={controller} />}
        {simulation && versions?.items.length === 1 && <details>
          <summary>Version du serveur</summary>
          {versions.items[0].rulesetVersion} · {versions.items[0].catalogVersion}
        </details>}
        {versions && versions.items.length === 0 && <p role="status">{simulation
          ? 'Aucune mesure de groupe enregistrée. Le bilan individuel reste accessible.'
          : 'Aucune paire de versions disponible sur cette période.'}</p>}
        {!simulation && !!historyOnly && <p className="notice">Bilans sans version sur cette période · {historyOnly}</p>}
        <div className="flex items-center justify-between gap-3 flex-wrap">
        {!client && selected !== undefined && (!simulation || insights) && <nav className="segmented" aria-label="Indicateurs">
          {available.map(key => <button type="button" key={key} aria-pressed={key === section}
            disabled={busy} onClick={() => void controller.changeSection(key)}>{sections[key]}</button>)}
        </nav>}
        {!simulation && selected !== undefined && <button className="secondary" disabled={busy} onClick={() => void controller.select(selected)}>Actualiser</button>}
        </div>
        {busy && <p role="status">Chargement…</p>}
        {error && <p role="alert" className="text-rose-800">{error}</p>}
      </div>
      {result && <DuelReport result={result} />}
      {insights && <InsightsView data={insights} section={section} />}
      {journeys && <JourneysView report={journeys} />}
    </section>
  );
}

function VersionChoice({ controller }: { controller: AnalyticsController }) {
  const { versions, selected } = useSyncExternalStore(controller.subscribe, controller.getViewModel, controller.getViewModel);
  if (!versions?.items.length) return null;
  if (versions.items.length === 1) {
    const { rulesetVersion, catalogVersion } = versions.items[0];
    return <div className="flex items-center gap-4">
      {selected === undefined && <button type="button" className="action" onClick={() => void controller.select(0)}>Afficher le bilan</button>}
      <span className="subtle">Version du serveur · {rulesetVersion} · {catalogVersion}</span>
    </div>;
  }
  return <label className="block max-w-full">
    <span className="studio-label">Plusieurs versions disponibles · Choisir les règles et le catalogue du serveur</span>
    <select className={field} value={selected ?? ''} onChange={event => void controller.select(Number(event.target.value))}>
      <option value="" disabled>Choisir les versions</option>
      {versions.items.map((v, i) => <option key={i} value={i}>{v.rulesetVersion} · {v.catalogVersion}</option>)}
    </select>
  </label>;
}

function DuelReport({ result }: { result: DuelAnalysis }) {
  const { report, quality, rows, reconciled, reconciliation } = result;
  return (
    <>
      <div className={card}>
        <h3 className="section-title">{report.synthetic && <span className="eyebrow">DÉMONSTRATION FICTIVE · </span>}{quality.completeGames} duels vérifiés au combat, hors miroirs</h3>
        <p>Le taux de victoire exclut les nuls. Dépliez une ligne pour voir les taux avec les nuls.</p>
        {rows.length === 0 ? <p>Aucune confrontation éligible.</p> : rows.map(row => (
          <details className="matchup" key={row.commanderA + '/' + row.commanderB}>
            <summary>
              <strong>{row.commanderA}</strong>
              <span>{row.winsA} victoire{row.winsA !== 1 && 's'}</span>
              <b>{rate(row.decisiveWinRateA)}</b>
              <span className="rate-line" aria-hidden="true">
                {row.decisiveWinRateA !== null && <span style={{ width: row.decisiveWinRateA + '%' }} />}
              </span>
              <b>{rate(row.decisiveWinRateB)}</b>
              <span>{row.winsB} victoire{row.winsB !== 1 && 's'}</span>
              <strong>{row.commanderB}</strong>
              <span>{row.completedGames} duel{row.completedGames !== 1 && 's'} · {row.draws} nul{row.draws !== 1 && 's'}</span>
            </summary>
            <p>Décisions · {row.decisiveGames}. Taux sur tous les duels, nuls inclus · {row.commanderA} {rate(row.winRateA)} · {row.commanderB} {rate(row.winRateB)}.</p>
          </details>
        ))}
        <p className={reconciled ? 'subtle' : 'notice'}>{reconciled ? 'Aucun écart détecté entre les bilans.' : 'Écart ou données incomplètes.'} {!reconciled && <>Bilans incomplets · {quality.incompleteGames} · Divergences · {quality.mismatchedGames}</>}</p>
        {!!quality.dropped && <p className="notice">Pertes depuis le démarrage du serveur, toutes sources · {quality.dropped}</p>}
        <details className="report-details space-y-3">
          <summary>Contrôle des résultats et méthode</summary>
          <p>A et B suivent l’ordre des identifiants des commandants, tous sièges confondus. Les parties ouvertes hors miroirs incluent les interruptions. Les totaux peuvent différer du tableau des combats vérifiés.</p>
          <p>{report.generatedAt} · {report.metricVersion} · format {report.schemaVersion}</p>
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
        <p className={quality.dropped ? 'text-amber-800' : undefined}>Depuis le démarrage du serveur, toutes sources · Doublons {quality.duplicates} · Pertes {quality.dropped} · En attente {quality.pending}</p>
        </details>
      </div>
    </>
  );
}