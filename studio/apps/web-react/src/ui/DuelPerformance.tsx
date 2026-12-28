import { useState } from 'react';
import type { DuelMetric, DuelReport, RecordedGame } from '@game-data/application';
import { gamePlayerLabel } from './gamePlayerLabel';

type Turns = Extract<DuelReport, { kind: 'turns' }>['data'];
type Combined = Extract<DuelReport, { kind: 'combined' }>['data'];
const metrics: [DuelMetric, string][] = [
  ['backlineDamage', 'Dégâts bruts infligés'], ['healthLost', 'PV perdus'],
  ['bonusMoves', 'Mouvements bonus'], ['matches', 'Alignements'], ['maxCascadeDepth', 'Profondeur max. des cascades'],
  ['spGained', 'SP gagnés'], ['spSpent', 'SP dépensés'], ['ipGained', 'IP gagnés'],
  ['pawnPlacements', 'Pions posés'], ['officerPlacements', 'Officiers posés'], ['commanderPlacements', 'Commandants posés'],
  ['removals', 'Retraits'], ['recruited', 'Pions recrutés'], ['skillActivations', 'Compétences activées'],
  ['pawnSkillActivations', 'Compétences de pion activées'], ['skillTriggers', 'Déclenchements de compétence'],
];
const panel = 'rounded-xl border border-white/10 bg-slate-950/50 p-4';
const colors = ['#7dd3fc', '#fda4af'];
const heading = 'text-base font-semibold text-slate-100';

function HealthChart({ data, selected, select }: { data: Turns; selected: number; select(turn: number): void }) {
  const { turns, turnCount } = data;
  const maximum = Math.max(1, ...turns.flatMap(t => t.seats.flatMap(s => [s.healthBefore ?? 0, s.healthAfter ?? 0])));
  const x = (n: number) => 38 + 480 * n / turnCount;
  const y = (v: number) => 148 - v * 130 / maximum;
  return <svg viewBox="0 0 540 180" className="my-2 w-full" role="img" aria-label="PV des deux bots en fin de tour. Choisissez un tour pour lire ses valeurs.">
    {[0, Math.round(maximum / 2), maximum].map((v, i) => <g key={i}>
      <line x1={x(0)} x2={x(turnCount)} y1={y(v)} y2={y(v)} stroke="#334155" />
      <text x="30" y={y(v) + 4} textAnchor="end" fill="#94a3b8" fontSize="12">{v}</text>
    </g>)}
    <text x={x(0)} y="169" fill="#94a3b8" fontSize="12">Départ</text>
    <line x1={x(selected)} x2={x(selected)} y1="8" y2="151" stroke="#fcd34d" strokeDasharray="3 3" />
    {turns.map(({ turnNumber: n, seats }) => <g key={n}>
      {seats.map(({ seat, healthBefore: a, healthAfter: b }) => a === null || b === null ? null : <g key={seat}>
        <line x1={x(n - 1)} y1={y(a)} x2={x(n)} y2={y(b)} stroke={colors[seat]} strokeWidth="2.5" strokeDasharray={seat ? '6 3' : undefined} />
        <circle cx={x(n)} cy={y(b)} r={n === selected ? 5 : 2.5} fill={colors[seat]} />
      </g>)}
      {(n === turnCount || (n >= turnCount / 7 && n % Math.ceil(turnCount / 6) === 0 && n < turnCount * 0.92)) &&
        <text x={x(n)} y="169" textAnchor="middle" fill="#94a3b8" fontSize="12">T{n}</text>}
      <rect x={x(n - 0.5)} y="0" width={480 / turnCount} height="150" fill="transparent" cursor="pointer" onClick={() => select(n)} />
    </g>)}
  </svg>;
}

function ByTurn({ data, game }: { data: Turns; game: RecordedGame }) {
  const { quality, peak, turnCount, turns, totals, firstLoss, leadChange } = data;
  const [selected, select] = useState(peak?.turn ?? turnCount);
  const [byTurn, setByTurn] = useState(false);
  const labels = game.players.map(p => gamePlayerLabel(game, p));
  const { seats } = turns[selected - 1];
  return <>
    {!quality.complete && <p role="status" className="text-amber-200">Bilan partiel · {quality.observedTurns} tours observés sur {turnCount}.
      Lacunes de séquence · {quality.sequenceGaps}. Écarts de ressources · {quality.unreconciled}.
      Les totaux et les repères couvrent uniquement les valeurs connues. Un tiret indique une valeur absente.</p>}
    <div className="grid items-start gap-4 lg:grid-cols-[1.25fr_1fr]">
      <div className={panel}>
        <h4 className={heading}>Évolution des PV</h4>
        <HealthChart data={data} selected={selected} select={select} />
        <label className="flex items-center gap-3 font-semibold text-amber-300">Tour {selected}
          <input type="range" min={1} max={turnCount} value={selected} aria-label="Tour observé"
            className="min-w-0 flex-1 accent-amber-300" onChange={event => select(event.target.valueAsNumber)} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          {seats.map(s => <div key={s.seat} className="rounded-lg bg-slate-900 p-3">
            <p style={{ color: colors[s.seat] }}>{labels[s.seat]}</p>
            <p className="mt-1 text-base font-semibold">{s.healthBefore ?? '—'} → {s.healthAfter ?? '—'} PV</p>
            <p className="text-slate-300">Dégâts infligés · {s.backlineDamage ?? '—'}</p>
            <p className="text-slate-300">Mouvements bonus · {s.bonusMoves ?? '—'}</p>
          </div>)}
        </div>
        <h4 className={heading + ' mt-4'}>Repères du duel</h4>
        {peak && <button type="button" className="mt-2 text-left text-amber-300 hover:underline" onClick={() => select(peak.turn)}>
          Tour {peak.turn} · Plus forte perte observée, {peak.loss} PV pour {labels[peak.seat]}
        </button>}
        {leadChange && <button type="button" className="mt-2 block text-left text-slate-300 hover:underline" onClick={() => select(leadChange.turn)}>
          Tour {leadChange.turn} · Dernier changement de leader observé, {labels[leadChange.seat]} passe devant en PV
        </button>}
        {firstLoss.map((turn, index) => turn && <button type="button" key={index} className="mt-2 block text-left text-slate-300 hover:underline" onClick={() => select(turn)}>
          Tour {turn} · Première perte de PV observée pour {labels[index]}
        </button>)}
      </div>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className={heading}>Comparaison</h4>
          <div className="flex rounded-lg bg-slate-800 p-1 text-xs">
            {[false, true].map(single => <button key={String(single)} type="button" aria-pressed={byTurn === single}
              className="rounded-md px-3 py-1.5 aria-pressed:bg-amber-300 aria-pressed:font-semibold aria-pressed:text-slate-950"
              onClick={() => setByTurn(single)}>{single ? 'Tour ' + selected : 'Partie entière'}</button>)}
          </div>
        </div>
        <table className="mt-2 w-full text-left text-xs tabular-nums [&_td]:py-1 [&_tr]:border-b [&_tr]:border-white/5">
          <thead><tr><th>Mesure</th>{labels.map((label, i) => <th key={i} style={{ color: colors[i] }} className="py-2 text-right">{label}</th>)}</tr></thead>
          <tbody>{metrics.map(([key, title]) => <tr key={key}>
            <td className="text-slate-300">{title}</td>
            {(byTurn ? seats : totals).map((seat, i) => <td key={i} className="text-right font-semibold">{seat[key] ?? '—'}</td>)}
          </tr>)}</tbody>
        </table>
        <p className="mt-3 text-xs text-slate-400">Les dégâts bruts peuvent dépasser les PV restants. Les SP gagnés et dépensés sont des flux. Les IP indiquent la progression.</p>
      </div>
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
    <p className="text-slate-300">Cette campagne contient uniquement ce duel. Le serveur actuel ne fournit pas le détail par bot et par tour.</p>
    {report.quality.sequenceGaps > 0 && <p className="text-amber-300">Données partielles · {report.quality.sequenceGaps} lacunes de séquence</p>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {([['Mouvements bonus en cascade', moves?.gained ?? '—'], ['SP gagnés', sum('SP', 'gained')],
        ['SP dépensés', sum('SP', 'spent')], ['IP gagnés', sum('IP', 'gained')]] as const).map(([label, amount]) =>
        <div key={label} className="rounded-xl bg-slate-900 p-4">
          <p className="text-2xl font-semibold text-amber-300">{amount}</p><p className="mt-1 text-slate-300">{label}</p>
        </div>)}
    </div>
    <h4 className={heading}>Recrutement</h4>
    {(['recruit-free', 'recruit-paid'] as const).map(option => {
      const row = recruitment.find(r => r.option === option);
      return <p key={option}>{option === 'recruit-free' ? 'Gratuit' : 'Payant'} · {row
        ? <strong>utilisé sur {row.usedEligibleSeatTurns} des {row.eligibleSeatTurns} tours éligibles</strong> : 'Indisponible'}</p>;
    })}
    <p className="text-xs text-slate-400">Un tour éligible est compté pour chaque bot disposant de cette option. Un tiret indique une mesure absente.</p>
  </div>;
}

export function DuelPerformance({ report, game }: { report?: DuelReport; game: RecordedGame }) {
  if (!report) return <p role="status">Chargement des mesures du duel…</p>;
  if (report.kind === 'missing') return <p role="status" className={panel + ' text-amber-200'}>{report.reason}</p>;
  if (report.kind === 'combined') return <CombinedReport data={report.data} />;
  return <ByTurn data={report.data} game={game} />;
}
