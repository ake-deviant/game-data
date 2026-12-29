import { botLabel, displayText } from './gamePlayerLabel';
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
      <p>Fenêtre commune moyenne · {measure(p.meanWindowMs, 'ms')} sur {p.commonTurns} tours. Chaque tour compte une seule fois.</p>
      <p>Décisions expirées · {p.expiredWithAction} avec action · {p.expiredWithoutAction} sans action</p>
      <p>Clôtures contrôlées · {p.spClosuresChecked} · Écarts de SP · {p.spMismatches} · Versements multiples · {p.spDuplicateGrants}</p>
    </details>
  </>;
}

const outcomeColumns = ['Victoires A', 'Victoires B', 'Nuls', 'Taux hors nuls', 'Détails'];
function outcome(row: InsightAnalysis['matchups'][number] | NonNullable<InsightAnalysis['pairs']>[number]) {
  const rates = (a: number | null, b: number | null) => <span className="pair-rates">A · {rate(a)}<br/>B · {rate(b)}</span>;
  return [row.winsA, row.winsB, row.draws, rates(row.decisiveA, row.decisiveB), <details>
    <summary>{'grid' in row ? 'Grille et taux' : 'Taux globaux'}</summary>
    {'botA' in row && <p>{displayText(row.botA, 'Bot A')} · {displayText(row.botB, 'Bot B')}</p>}
    {'grid' in row && <>
      <p>Grille · {row.grid ?? 'Inconnu'}</p>
      <p>Niveaux · A {row.levelA ?? 'Inconnu'} · B {row.levelB ?? 'Inconnu'}</p>
    </>}
    <p>Décisions · {row.decisions}</p>
    <p>Nuls inclus</p>{rates(row.globalA, row.globalB)}
  </details>];
}

function CommanderResults({ data, title }: { data: InsightAnalysis; title: string }) {
  const duels = data.matchups.filter(row => row.commanderA !== row.commanderB);
  const mirrors = data.matchups.filter(row => row.commanderA === row.commanderB);
  return <>
    {(duels.length > 0 || !mirrors.length) && <Rows title={title} items={duels}
      columns={['Commandant A', 'Commandant B', 'Combats', ...outcomeColumns]}
      cells={row => [row.commanderA, row.commanderB, row.completedGames, ...outcome(row)]}>
      <p>A et B suivent l’ordre des identifiants des commandants. Le taux décisif exclut les nuls. Le taux global les inclut.
        La grille est une empreinte des positions initiales.</p>
    </Rows>}
    {mirrors.length > 0 && <Rows title="Duels avec le même commandant" items={mirrors}
      columns={['Commandant', 'Grille', 'Niveaux', 'Combats', 'Décisions', 'Nuls']}
      cells={row => [row.commanderA, row.grid, [row.levelA ?? '—', row.levelB ?? '—'].join(' et '),
        row.completedGames, row.decisions, row.draws]} />}
  </>;
}

function Balance({ data }: { data: InsightAnalysis }) {
  const [detail, setDetail] = useState('Commandants');
  return <>
    <nav className="flex gap-4" aria-label="Détail de l’équilibrage">
      {['Commandants', 'Recrutement', 'Ressources'].map(label => <button key={label} className="link-button aria-pressed:underline underline-offset-4" type="button"
        aria-pressed={detail === label} onClick={() => setDetail(label)}>{label}</button>)}
    </nav>
    <div hidden={detail !== 'Commandants'}>
    <CommanderResults data={data} title="Confrontations par commandants, grille et niveaux" />
    </div>
    <div hidden={detail !== 'Recrutement'}>
    <Rows title="Recrutement par option" items={data.recruitment}
      columns={['Option', 'Tours éligibles', 'Influence suffisante', 'Utilisations sur tours éligibles', 'Adoption']}
      cells={row => [row.option, row.eligibleSeatTurns, row.accessibleSeatTurns, row.usedEligibleSeatTurns, rate(row.adoption)]}>
      <p>Chaque joueur disposant de l’option compte pour un tour éligible. L’adoption mesure la part de ces tours où le joueur l’a utilisée.
        L’influence suffisante est comptée séparément.</p>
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
    {section === 'bots' && report.bots && <>
      {pairs && pairs.length > 0 ? <Rows title="Résultats par bot"
        columns={['Bot A', 'Bot B', 'Combats', ...outcomeColumns]} items={pairs}
        cells={row => [botLabel(row.botA), botLabel(row.botB), row.decisions + row.draws, ...outcome(row)]}>
        <p>Combats inclus dans ces résultats · {report.bots.pairedGames} sur {report.completedGames}</p>
      </Rows> : <CommanderResults data={data} title="Résultats des duels individuels" />}
    </>}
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
      columns={['Parcours', 'Étape', 'Événements', 'Tentatives', 'Temps moyen', 'Détails']}
      items={report.items.filter(row => !kind || row.kind === kind)}
      cells={row => [kinds[row.kind], stages[row.stage], row.events, row.attempts, measure(row.meanElapsedMs, 'ms'),
        <details><summary>{row.contentId ?? 'Versions'}</summary>
          Client · {row.clientVersion}<br/>Version du contenu · {row.contentVersion ?? '—'}
        </details>]}>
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
