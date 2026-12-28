import { useState } from 'react';
import type { DuelMetric, DuelReport } from '@game-data/application';

type Turns = Extract<DuelReport, { kind: 'turns' }>['data'];
type Combined = Extract<DuelReport, { kind: 'combined' }>['data'];
const cascadeHelp = 'Nombre maximal d’étapes avec des matchs dans une même cascade, étape initiale comprise si elle contient des matchs.';
const groups: { label: string; metrics: [DuelMetric, string][]; help?: string }[] = [
  { label: 'Combat', metrics: [
    ['backlineDamage', 'Dégâts bruts infligés'], ['healthLost', 'PV perdus'],
    ['bonusMoves', 'Mouvements bonus'], ['matches', 'Matchs'], ['maxCascadeDepth', 'Plus longue cascade'],
  ], help: 'Les dégâts bruts peuvent dépasser les PV restants. La cascade compte chaque étape avec au moins un match, y compris la première.' },
  { label: 'Pions', metrics: [
    ['elitePlacements', 'Pions d’élite mobilisés'], ['officerPlacements', 'Officiers mobilisés'], ['commanderPlacements', 'Généraux mobilisés'],
    ['removals', 'Retraits'], ['recruited', 'Pions recrutés'],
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
  const maximum = Math.max(1, ...turns.flatMap(t => t.seats.flatMap(s => [s.healthBefore ?? 0, s.healthAfter ?? 0])));
  const x = (n: number) => 38 + 480 * n / turnCount;
  const y = (v: number) => 148 - v * 130 / maximum;
  return <svg viewBox="0 0 540 180" className="my-2 w-full" role="img" aria-label="PV des deux bots en fin de tour. Choisissez un tour pour lire ses valeurs.">
    {[0, Math.round(maximum / 2), maximum].map((v, i) => <g key={i}>
      <line x1={x(0)} x2={x(turnCount)} y1={y(v)} y2={y(v)} stroke="#dce3e6" />
      <text x="30" y={y(v) + 4} textAnchor="end" fill="#526573" fontSize="12">{v}</text>
    </g>)}
    <text x={x(0)} y="169" fill="#526573" fontSize="12">Départ</text>
    <line x1={x(selected)} x2={x(selected)} y1="8" y2="151" stroke="#516272" strokeDasharray="3 3" />
    {turns.map(({ turnNumber: n, seats }) => <g key={n}>
      {seats.map(({ seat, healthBefore: a, healthAfter: b }) => a === null || b === null ? null : <g key={seat}>
        <line x1={x(n - 1)} y1={y(a)} x2={x(n)} y2={y(b)} stroke={seatColors[seat]} strokeWidth="2.5" strokeDasharray={seat ? '6 3' : undefined} />
        <circle cx={x(n)} cy={y(b)} r={n === selected ? 5 : 2.5} fill={seatColors[seat]} />
      </g>)}
      {(n === turnCount || (n >= turnCount / 7 && n % Math.ceil(turnCount / 6) === 0 && n < turnCount * 0.92)) &&
        <text x={x(n)} y="169" textAnchor="middle" fill="#526573" fontSize="12">T{n}</text>}
      <rect x={x(n - 0.5)} y="0" width={480 / turnCount} height="150" fill="transparent" cursor="pointer" onClick={() => select(n)} />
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
  const { seats } = turns[selected - 1];
  return <>
    {!quality.complete && <p role="status" className="notice">Bilan partiel · {quality.observedTurns} tours observés sur {turnCount}.
      Lacunes de séquence · {quality.sequenceGaps}. Écarts de ressources · {quality.unreconciled}.
      Les totaux et les repères couvrent uniquement les valeurs connues. Un tiret indique une valeur absente.</p>}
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
        <div className="mt-4 grid grid-cols-2 gap-3">
          {seats.map(s => <div key={s.seat} className="rounded-lg bg-slate-50 p-3">
            <b style={{ color: seatColors[s.seat] }}>{labels[s.seat]}</b>
            <p className="mt-1 text-lg font-semibold">{s.healthBefore ?? '—'} → {s.healthAfter ?? '—'} PV</p>
            <p className="subtle">Dégâts bruts infligés · {s.backlineDamage ?? '—'}</p>
            <p className="subtle">Mouvements bonus · {s.bonusMoves ?? '—'}</p>
            {firstLoss[s.seat] && <button type="button" className="first-loss"
              aria-label={labels[s.seat] + ' · Première perte de PV observée au tour ' + firstLoss[s.seat]}
              aria-pressed={selected === firstLoss[s.seat]} onClick={() => select(firstLoss[s.seat]!)}>
              Première perte de PV · Tour {firstLoss[s.seat]}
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
              <th scope="row" title={key === 'maxCascadeDepth' ? cascadeHelp : undefined}>{title}</th>
              {(byTurn ? seats : totals).map((seat, j) => <td key={j}>{seat[key] ?? '—'}</td>)}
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
  return <ByTurn data={report.data} labels={labels} />;
}
