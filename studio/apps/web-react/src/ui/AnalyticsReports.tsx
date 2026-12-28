import { useState, type ReactNode } from 'react';
import type { JourneyReport } from '@game-data/application';
import type { AnalyticsSection, InsightAnalysis } from '@game-data/presentation';
import { card, measure, rate, table } from './analyticsStyles';

function ReportHeader({ report, children }: { report: InsightAnalysis['report'] | JourneyReport; children: ReactNode }) {
  return <header className="flex flex-wrap items-baseline justify-between gap-2">
    <h2 className="break-all text-lg font-semibold ">
      {report.synthetic && <span className="text-teal-800">DÉMONSTRATION FICTIVE · </span>}{children}
    </h2>
    <details className="subtle"><summary>Informations de calcul</summary>
      Calcul du {report.generatedAt} · {report.metricVersion} · format {report.schemaVersion}
    </details>
  </header>;
}

function Summary({ items }: { items: [string, ReactNode, ReactNode][] }) {
  return <dl className="analysis-summary surface">
    {items.map(([label, value, detail]) => <div key={label}>
      <dt>{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums text-teal-800">{value}</dd>
      <dd className="subtle">{detail}</dd>
    </div>)}
  </dl>;
}

function Rows<T>({ title, columns, items, cells, children }: {
  title: string; columns: string[]; items: readonly T[]; cells: (item: T) => ReactNode[]; children?: ReactNode;
}) {
  const size = 25;
  const [offset, setOffset] = useState(0);
  return <section className={card}>
    <h3 className="font-bold ">{title}</h3>
    {children}
    {items.length === 0 ? <p>Aucune observation disponible.</p> : <div className="overflow-x-auto">
      <table className={table} aria-label={title}>
        <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{items.slice(offset, offset + size).map((row, i) => <tr key={offset + i}>
          {cells(row).map((value, j) => <td key={columns[j]}>{value ?? 'Inconnu'}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
    {items.length > size && <div className="flex flex-wrap items-center justify-end gap-4">
      <button className="text-teal-800 disabled:text-slate-500" disabled={offset === 0}
        onClick={() => setOffset(offset - size)}>Précédent</button>
      <span>{offset + 1} – {Math.min(offset + size, items.length)} sur {items.length}</span>
      <button className="text-teal-800 disabled:text-slate-500" disabled={offset + size >= items.length}
        onClick={() => setOffset(offset + size)}>Suivant</button>
    </div>}
  </section>;
}

function Pace({ data }: { data: InsightAnalysis }) {
  const { completedGames, pace: p } = data.report;
  return <>
    <Summary items={[
      ['Durée brute moyenne', measure(p.meanMinutes, 'min'), <>{!data.report.bots && 'Cible de 25 min · '}{p.durationKnown} durées sur {completedGames}</>],
      ['Entre 15 et 50 min inclus', rate(data.inRange), <>{p.from15To50} sur {p.durationKnown} durées connues</>],
      ['Durée active moyenne', measure(p.meanActiveMinutes, 'min'), <>{p.activeKnown} parties sur {completedGames} · suspensions déduites</>],
      ['Décisions expirées', rate(data.expiryRate), <>{data.expired} sur {p.timedSeatTurns} décisions chronométrées</>],
    ]} />
    <details className={card}>
      <summary>Distribution des durées, décisions et SP de clôture</summary>
      <h3 className="font-semibold">Durées brutes, absences incluses</h3>
      <p>Médiane · {measure(p.medianMinutes, 'min')} · 90ᵉ percentile · {measure(p.p90Minutes, 'min')}</p>
      <p>Moins de 15 min · {p.below15} · Plus de 50 min · {p.above50} · Durée inconnue · {completedGames - p.durationKnown}</p>
      <h3 className="font-semibold ">Décisions et SP de clôture</h3>
      <p>Fenêtre commune moyenne · {measure(p.meanWindowMs, 'ms')} sur {p.commonTurns} tours. Chaque tour compte une fois pour les deux sièges.</p>
      <p>Expirations par siège · {p.expiredWithAction} avec action · {p.expiredWithoutAction} sans action</p>
      <p>Clôtures contrôlées · {p.spClosuresChecked} · Écarts de SP · {p.spMismatches} · Versements multiples · {p.spDuplicateGrants}</p>
    </details>
  </>;
}

const outcomeColumns = ['Victoires A', 'Victoires B', 'Nuls', 'Décisions', 'Taux décisifs', 'Nuls inclus'];
function outcome(row: InsightAnalysis['matchups'][number] | NonNullable<InsightAnalysis['pairs']>[number]) {
  const rates = (a: number | null, b: number | null) => <span className="pair-rates">A · {rate(a)}<br/>B · {rate(b)}</span>;
  return [row.winsA, row.winsB, row.draws, row.decisions, rates(row.decisiveA, row.decisiveB), rates(row.globalA, row.globalB)];
}

function Balance({ data }: { data: InsightAnalysis }) {
  const [detail, setDetail] = useState('Commandants');
  return <>
    <nav className="flex gap-4" aria-label="Détail de l’équilibrage">
      {['Commandants', 'Recrutement', 'Ressources'].map(label => <button key={label} className="link-button aria-pressed:underline underline-offset-4" type="button"
        aria-pressed={detail === label} onClick={() => setDetail(label)}>{label}</button>)}
    </nav>
    <div hidden={detail !== 'Commandants'}>
    <Rows title="Confrontations par siège et grille" items={data.matchups}
      columns={['Commandant A', 'Commandant B', 'Siège de A', 'Grille initiale', 'Combats', ...outcomeColumns]}
      cells={row => [<>{row.commanderA}<br/>Niv. {row.levelA ?? 'Inconnu'}</>, <>{row.commanderB}<br/>Niv. {row.levelB ?? 'Inconnu'}</>, row.seatA, row.grid, row.completedGames, ...outcome(row)]}>
      <p>A et B suivent l’ordre des identifiants des commandants. Le taux décisif exclut les nuls. Le taux global les inclut.
        La grille est une empreinte des positions initiales.</p>
    </Rows>
    </div>
    <div hidden={detail !== 'Recrutement'}>
    <Rows title="Recrutement par tour et par siège" items={data.recruitment}
      columns={['Option', 'Tours éligibles', 'Influence suffisante', 'Utilisations sur tours éligibles', 'Adoption']}
      cells={row => [row.option, row.eligibleSeatTurns, row.accessibleSeatTurns, row.usedEligibleSeatTurns, rate(row.adoption)]}>
      <p>L’adoption rapporte les tours avec utilisation aux tours éligibles. L’accessibilité par influence se lit séparément.</p>
    </Rows>
    </div>
    <div hidden={detail !== 'Ressources'}>
    <Rows title="Mouvements de ressources" items={data.report.balance.resources}
      columns={['Ressource', 'Cause', 'Gains', 'Dépenses', 'Variations']}
      cells={row => [row.resource, row.cause, row.gained, row.spent, row.changes]} />
    </div>
  </>;
}

function Quality({ data }: { data: InsightAnalysis }) {
  const { completedGames, quality: q } = data.report;
  const { coverage } = data;
  return <>
    <Summary items={[
      ['Reprises confirmées', rate(data.returnRate), <>{q.resumedEpisodes} sur {q.absenceEpisodes} épisodes éligibles</>],
      ['Blocage moyen', measure(q.meanBlockedMs, 'ms'), <>{q.blockedSamples} observations</>],
      ['Absences renseignées', rate(coverage.absences), <>{q.knownAbsenceGames} parties sur {completedGames}</>],
      ['Lacunes de séquence', q.sequenceGaps, 'Sur la sélection'],
    ]} />
    <Rows title="Couverture par source" columns={['Source', 'Parties renseignées', 'Parties retenues', 'Couverture']}
      items={[
        ['Tours', q.withTurnFacts, coverage.turns], ['Moteur', q.withEngineFacts, coverage.engine],
        ['Manifeste chargé', q.withManifest, coverage.manifest], ['Expérience de jeu', q.withExperience, coverage.experience],
      ] as const} cells={([source, observed, fraction]) => [source, observed, completedGames, rate(fraction)]}>
      <p>Une observation valide suffit pour compter une partie. Des lacunes restent possibles dans une source présente.</p>
    </Rows>
  </>;
}

export function InsightsView({ data, section }: { data: InsightAnalysis; section: AnalyticsSection }) {
  const { report, pairs } = data;
  return <>
    <ReportHeader report={report}>
      {report.completedGames} {report.completedGames === 1 ? 'combat vérifié' : 'combats vérifiés'} · {report.campaignId ? 'Campagne de bots' : 'Duels humains hors miroirs'}
    </ReportHeader>
    {section === 'pace' && <Pace data={data} />}
    {section === 'balance' && <Balance data={data} />}
    {section === 'quality' && <Quality data={data} />}
    {section === 'bots' && report.bots && !report.bots.pairedGames && <p className={card}>
      Aucun aller-retour à comparer. Il faut deux manches avec inversion des sièges pour former une paire.
      Le bouton « Voir le duel » donne le résultat individuel.
    </p>}
    {section === 'bots' && report.bots && report.bots.pairedGames > 0 && pairs && <Rows title="Résultats des paires avec inversion des sièges"
      columns={['Bot A', 'Bot B', 'Paires', ...outcomeColumns]} items={pairs}
      cells={row => [row.botA, row.botB, row.pairs, ...outcome(row)]}>
      <p>Manches appariées · {report.bots.pairedGames} sur {report.completedGames} · Hors paires · {report.bots.unpairedGames}</p>
      <p>Chaque paire regroupe deux manches. A et B désignent les bots malgré le changement de siège.
        Le taux décisif exclut les nuls. Le taux global les inclut.</p>
    </Rows>}
  </>;
}

const kinds = { search: 'Recherche', tutorial: 'Tutoriel', puzzle: 'Puzzle', replay: 'Replay',
  spectator: 'Spectateur', availability: 'Disponibilité', error: 'Erreur' };
const stages: Record<string, string> = {
  started: 'Début', cancelled: 'Annulation', matched: 'Adversaire trouvé', ready: 'Prêt', failed: 'Échec',
  step: 'Étape', hint: 'Indice', resumed: 'Reprise', completed: 'Fin', exited: 'Sortie', partial: 'Partiel',
  progress: 'Progression', network: 'Réseau', timeout: 'Délai dépassé', load: 'Chargement',
  protocol: 'Protocole', render: 'Rendu', other: 'Autre', blocked: 'Blocage', unblocked: 'Déblocage',
};

export function JourneysView({ report }: { report: JourneyReport }) {
  const [kind, setKind] = useState('');
  return <>
    <ReportHeader report={report}>{report.receivedEvents} événements reçus · Tentatives incomplètes · {report.incompleteAttempts}</ReportHeader>
    <Rows key={kind} title="Étapes déclarées par le client"
      columns={['Client', 'Parcours', 'Étape', 'Contenu', 'Version du contenu', 'Événements', 'Tentatives', 'Temps écoulé moyen']}
      items={report.items.filter(row => !kind || row.kind === kind)}
      cells={row => [row.clientVersion, kinds[row.kind], stages[row.stage], row.contentId ?? '—', row.contentVersion ?? '—',
        row.events, row.attempts, measure(row.meanElapsedMs, 'ms')]}>
      <p>Le filtre agit sur les lignes. Les totaux couvrent toute la période. Une tentative peut traverser plusieurs étapes. Les tentatives sans début ou sans fin apparaissent dans le total des parcours incomplets.
        Les erreurs et la disponibilité sont comptées séparément.</p>
      <label>Afficher les lignes du parcours
        <select className="studio-input ml-3 max-w-xs" value={kind}
          onChange={event => setKind(event.target.value)}>
          <option value="">Tous</option>
          {Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </Rows>
  </>;
}