import { useState } from 'react';
import type { DuelMetric, DuelReport } from '@game-data/application';

type Turns = Extract<DuelReport, { kind: 'turns' }>['data'];
type Combined = Extract<DuelReport, { kind: 'combined' }>['data'];
const sourceLabels = {
  engine: 'Moteur de jeu', replay: 'Relecture', archive: 'Archive', mixed: 'Sources croisées',
  none: 'Aucune mesure disponible',
};
const cascadeHelp = 'Chaque action ou mouvement automatique de la grille en début de tour forme une cascade. Le maximum compte tous les matchs d’une même cascade, dès la première étape, même si elle est la seule.';
const groups: { label: string; metrics: [DuelMetric, string][]; help?: string }[] = [
  { label: 'Combat', metrics: [
    ['backlineDamage', 'Dégâts bruts infligés'], ['healthLost', 'PV perdus'],
    ['bonusMoves', 'Mouvements bonus'], ['matches', 'Matchs'], ['maxMatchesInCascade', 'Maximum de matchs en une action'],
  ], help: 'Les dégâts bruts peuvent dépasser les PV restants. ' + cascadeHelp },
  { label: 'Pions', metrics: [
    ['elitePlacements', 'Pions d’élite mobilisés'], ['officerPlacements', 'Officiers mobilisés'], ['commanderPlacements', 'Généraux mobilisés'],
    ['removals', 'Suppressions de pions'], ['recruited', 'Pions recrutés'],
  ], help: 'Le total des élites additionne les poses d’officiers et de généraux. Les déplacements sont exclus.' },
  { label: 'Ressources', metrics: [
    ['spGained', 'SP gagnés'], ['spSpent', 'SP dépensés'], ['ipReached', 'IP atteints'],
  ], help: 'Les IP indiquent le seuil atteint en fin de tour. Pour la partie entière, seul le dernier tour compte. Un tiret indique une valeur indisponible.' },
  { label: 'Compétences', metrics: [
    ['skillActivations', 'Compétences du Commander activées'], ['pawnSkillActivations', 'Compétences de pion d’élite activées'],
    ['skillTriggers', 'Déclenchements de compétence'],
  ] },
];
const panel = 'surface p-5';
export const seatColors = ['#006997', '#af471f'];
const heading = 'section-title';

function HealthChart({ data, selected, select }: { data: Turns; selected: number; select(turn: number): void }) {
  const { turns, turnCount } = data;
  // Garder les points lisibles et le DOM borné pour les longues parties.
  const width = Math.min(100, turnCount);
  const offset = Math.min(turnCount - width, Math.max(0, selected - Math.ceil(width / 2)));
  const visible = turns.slice(offset, offset + width);
  const health = visible.flatMap(t => t.seats.flatMap(s => [s.healthBefore, s.healthAfter])).filter(v => v !== null);
  if (!health.length) return <p className="subtle py-6">{width === turnCount
    ? 'Aucun relevé de PV par tour.' : 'Aucun relevé de PV sur cette portion de la partie.'}</p>;
  const maximum = Math.max(1, ...health);
  const x = (n: number) => 38 + 480 * (n - offset) / width;
  const y = (v: number) => 148 - v * 130 / maximum;
  return <svg viewBox="0 0 540 180" className="my-2 w-full" role="img" aria-label={`PV observés du tour ${offset + 1} au tour ${offset + width}. Les mesures absentes laissent un espace.`}>
    {[...new Set([0, Math.round(maximum / 2), maximum])].map(v => <g key={v}>
      <line x1={x(offset)} x2={x(offset + width)} y1={y(v)} y2={y(v)} stroke="#dce3e6" />
      <text x="30" y={y(v) + 4} textAnchor="end" fill="#526573" fontSize="12">{v}</text>
    </g>)}
    <text x={x(offset)} y="169" fill="#526573" fontSize="12">{offset ? 'T' + offset : 'Départ'}</text>
    <line x1={x(selected)} x2={x(selected)} y1="8" y2="151" stroke="#516272" strokeDasharray="3 3" />
    {visible.map(({ turnNumber: n, seats }, index) => <g key={n}>
      {seats.map(({ seat, healthBefore: a, healthAfter: b }) => <g key={seat}>
        {a !== null && b !== null &&
          <line x1={x(n - 1)} y1={y(a)} x2={x(n)} y2={y(b)} stroke={seatColors[seat]} strokeWidth="2.5" strokeDasharray={seat ? '6 3' : undefined} />}
        {a !== null && (index === 0 || visible[index - 1].seats[seat].healthAfter !== a) &&
          <circle cx={x(n - 1)} cy={y(a)} r={2.5} fill={seatColors[seat]} />}
        {b !== null && <circle cx={x(n)} cy={y(b)} r={n === selected ? 5 : 2.5} fill={seatColors[seat]} />}
      </g>)}
      {(n === offset + width || ((index + 1) % Math.ceil(width / 6) === 0 && index + 1 < width * 0.88)) &&
        <text x={x(n)} y="169" textAnchor="middle" fill="#526573" fontSize="12">T{n}</text>}
      <rect x={x(n - 0.5)} y="0" width={480 / width} height="150" fill="transparent" cursor="pointer" onClick={() => select(n)} />
    </g>)}
  </svg>;
}

function KeyTurns({ data, labels, selected, select }: {
  data: Turns; labels: readonly string[]; selected: number; select(turn: number): void;
}) {
  const { leadChange, peak } = data;
  const markers = data.turns.filter(t => t.turnNumber === leadChange?.turn || t.turnNumber === peak?.turn);
  return <section className="story" aria-label="Tours clés">
    <h4 className="eyebrow">Tours clés</h4>
    {!markers.length && <span className="subtle">—</span>}
    {markers.map(({ turnNumber: n }) => <button key={n} type="button" aria-pressed={selected === n}
      onClick={() => select(n)}>
      <strong>Tour {n}</strong>
      <span>
        {leadChange?.turn === n && <span title="Dernière inversion observée de l’avantage en PV">
          {labels[leadChange.seat]} passe devant en PV.
        </span>}
        {peak?.turn === n && <span title="Plus forte perte nette de PV observée">
          {labels[peak.seat]} perd {peak.loss} PV.
        </span>}
      </span>
    </button>)}
  </section>;
}

function ByTurn({ data, labels }: { data: Turns; labels: readonly string[] }) {
  const { quality, peak, turnCount, turns, totals, firstLoss } = data;
  const [selected, select] = useState(peak?.turn ?? turnCount);
  const [topic, setTopic] = useState(0);
  const [byTurn, setByTurn] = useState(false);
  const { seats, source, attackObserved } = turns[selected - 1];
  return <>
    {!quality.complete && <p role="status" className="notice">
      <b>Bilan partiel</b> · {quality.observedTurns} tour{quality.observedTurns !== 1 && 's'} avec des mesures sur {turnCount}.
      {' '}Un tiret indique une valeur inconnue. Les repères et les chiffres partiels portent sur les tours observés.
      {quality.sequenceGaps > 0 && <> Lacunes de séquence · {quality.sequenceGaps}.</>}
      {quality.unreconciled > 0 && <> Écarts de ressources · {quality.unreconciled}.</>}
    </p>}
    <KeyTurns data={data} labels={labels} selected={selected} select={select} />
    <div className="report-grid">
      <section className="surface">
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <h4 className={heading}>Évolution des PV</h4>
          {labels.map((label, i) => <span key={i} style={{ color: seatColors[i] }} className="font-semibold flex items-center gap-2">
            <span className={'w-6 border-t-[3px] ' + (i ? 'border-dashed' : '')} />{label}
          </span>)}
        </div>
        <HealthChart data={data} selected={selected} select={select} />
        <label className="flex items-center gap-4 font-semibold">Tour {selected} sur {turnCount}
          <input type="range" min={1} max={turnCount} value={selected} aria-label="Tour observé"
            className="min-w-0 flex-1" onChange={event => select(event.target.valueAsNumber)} />
        </label>
        {source && <p className="subtle mt-1" role="status">
          {sourceLabels[source]}{attackObserved !== undefined &&
            (attackObserved ? ' · Attaque de fin de tour observée' : ' · Attaque de fin de tour non observée')}
        </p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {seats.map(s => <div key={s.seat} className="rounded-lg bg-slate-50 p-3">
            <b style={{ color: seatColors[s.seat] }}>{labels[s.seat]}</b>
            <p className="mt-1 text-lg font-semibold">{s.healthBefore ?? '—'} → {s.healthAfter ?? '—'} PV</p>
            <p className="subtle">Dégâts bruts infligés · {s.backlineDamage ?? '—'}</p>
            <p className="subtle">Mouvements bonus · {s.bonusMoves ?? '—'}</p>
            {firstLoss[s.seat] && <button type="button" className="first-loss"
              aria-label={labels[s.seat] + ' · Première perte de PV observée au tour ' + firstLoss[s.seat]}
              aria-pressed={selected === firstLoss[s.seat]} onClick={() => select(firstLoss[s.seat]!)}>
              Première perte de PV observée · Tour {firstLoss[s.seat]}
            </button>}
          </div>)}
        </div>
      </section>
      <section className="surface">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className={heading}>Comparaison</h4>
          <div className="segmented">
            {[false, true].map(single => <button key={String(single)} type="button" aria-pressed={byTurn === single}
              onClick={() => setByTurn(single)}>{single ? 'Tour ' + selected : 'Partie entière'}</button>)}
          </div>
        </div>
        <div className="flex flex-wrap my-3 gap-x-4 border-b border-slate-200">
          {groups.map(({ label }, i) => <button key={label} type="button" aria-pressed={i === topic} onClick={() => setTopic(i)}
            className="py-2 border-b-2 border-transparent aria-pressed:border-teal-700 aria-pressed:text-teal-800 aria-pressed:font-semibold">{label}</button>)}
        </div>
        {groups.map(({ label, metrics, help }, i) => <div key={label} hidden={i !== topic}>
          <table aria-label={label}>
            <thead><tr><th>Mesure</th>{labels.map((name, seat) => <th key={seat} style={{ color: seatColors[seat] }}>{name}</th>)}</tr></thead>
            <tbody>{metrics.map(([key, title]) => <tr key={key} className={key === 'officerPlacements' || key === 'commanderPlacements' ? 'elite-detail' : undefined}>
              <th scope="row" title={key === 'maxMatchesInCascade' ? cascadeHelp : undefined}>{title}</th>
              {(byTurn ? seats : totals).map((seat, j) => {
                const covered = !byTurn && data.coverage[j][key];
                return <td key={j}>{seat[key] ?? '—'}
                  {covered && <small className="report-coverage">sur {covered}/{turnCount} tours</small>}
                </td>;
              })}
            </tr>)}</tbody>
          </table>
          {help && <p className="subtle mt-2">{help}</p>}
        </div>)}
      </section>
    </div>
  </>;
}

function CombinedReport({ data }: { data: Combined }) {
  const { report, recruitment } = data;
  const { resources } = report.balance;
  const moves = resources.find(r => r.resource === 'moves' && r.cause === 'cascade');
  const sum = (resource: string, key: 'gained' | 'spent') => {
    const rows = resources.filter(r => r.resource === resource);
    return rows.length ? rows.reduce((acc, r) => acc + r[key], 0) : '—';
  };
  return <div className={panel + ' space-y-4'}>
    <h4 className={heading}>Deux bots réunis</h4>
    <p className="subtle">Cette campagne contient uniquement ce duel. Le serveur actuel ne fournit pas le détail par bot et par tour.</p>
    {report.quality.sequenceGaps > 0 && <p className="text-teal-800">Données partielles · {report.quality.sequenceGaps} lacunes de séquence</p>}
    <div className="grid grid-cols-3 gap-3">
      {([['Mouvements bonus en cascade', moves?.gained ?? '—'], ['SP gagnés', sum('SP', 'gained')],
        ['SP dépensés', sum('SP', 'spent')]] as const).map(([label, amount]) =>
        <div key={label} className="rounded-xl bg-slate-50 p-4">
          <p className="text-2xl font-semibold text-teal-800">{amount}</p><p className="mt-1 subtle">{label}</p>
        </div>)}
    </div>
    <h4 className={heading}>Recrutement</h4>
    {(['recruit-free', 'recruit-paid'] as const).map(option => {
      const row = recruitment.find(r => r.option === option);
      return <p key={option}>{option === 'recruit-free' ? 'Gratuit' : 'Payant'} · {row
        ? <strong>utilisé sur {row.usedEligibleSeatTurns} des {row.eligibleSeatTurns} tours éligibles</strong> : 'Indisponible'}</p>;
    })}
    <p className="text-xs subtle">Un tour éligible est compté pour chaque bot disposant de cette option. Un tiret indique une mesure absente.</p>
  </div>;
}

export function DuelPerformance({ report, labels }: { report?: DuelReport; labels: readonly string[] }) {
  if (!report) return <p role="status">Chargement des mesures du duel…</p>;
  if (report.kind === 'missing') return <p role="status" className={panel + ' notice'}>{report.reason}</p>;
  if (report.kind === 'combined') return <CombinedReport data={report.data} />;
  if (!report.data.turnCount) return <p className={panel} role="status">Aucun tour enregistré pour cette partie.</p>;
  if (!report.data.quality.observedTurns) {
    const attacks = report.data.turns.filter(t => t.attackObserved).length;
    return <p className={panel} role="status">
      Aucune mesure par tour n’a été retrouvée.
      {attacks > 0 && <> Une attaque de fin de tour a été observée sur {attacks} tour{attacks !== 1 && 's'}.</>}
    </p>;
  }
  return <ByTurn data={report.data} labels={labels} />;
}
