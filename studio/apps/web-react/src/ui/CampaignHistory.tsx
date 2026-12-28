import { useSyncExternalStore } from 'react';
import type { CampaignGame, CampaignHistoryController } from '@game-data/presentation';
import type { RecordedGame } from '@game-data/application';
import { formatDate, gameTitle, gameOutcome } from './GameReport';
import { Field, inputClass } from './ui-kit';

type Props = { history: CampaignHistoryController };
export const reportButton = 'rounded-xl bg-amber-300 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-200';

export function HistoryControls({ history }: Props) {
  const { nextPage, loading, error } = useSyncExternalStore(history.subscribe, history.getViewModel, history.getViewModel);
  if (loading) return <p role="status" className="text-sm text-slate-400">Recherche des campagnes…</p>;
  return <>
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    {(error || nextPage) && <button type="button" className="py-2.5 text-sm text-amber-300 hover:underline"
      onClick={() => void history.load(nextPage)}>{error ? 'Réessayer' : 'Charger les campagnes plus anciennes'}</button>}
  </>;
}

export function CampaignSelect({ history, selected, onSelect }: Props & {
  selected?: string; onSelect(game?: CampaignGame): void;
}) {
  const { campaigns } = useSyncExternalStore(history.subscribe, history.getViewModel);
  return <>
    {(campaigns.length > 0 || selected) && <Field label="Campagne de bots" className="w-full max-w-lg">
      <select className={inputClass} value={selected ?? ''}
        onChange={event => onSelect(campaigns.find(g => g.campaignId === event.target.value))}>
        <option value="">Toutes les campagnes</option>
        {selected && !campaigns.some(g => g.campaignId === selected) && <option value={selected}>Campagne sélectionnée</option>}
        {campaigns.map(game => <option key={game.campaignId} value={game.campaignId}>
          {formatDate(game.startedAt)} · {gameTitle(game)}
        </option>)}
      </select>
    </Field>}
    <HistoryControls history={history} />
  </>;
}

export function LatestGame({ game, onGame, onCampaign }: {
  game: RecordedGame; onGame(id: string): void; onCampaign?(id: string): void;
}) {
  const { campaignId } = game;
  return <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/25 bg-amber-300/5 p-5 text-sm">
    <div>
      <h2 className="text-xs font-bold uppercase tracking-widest text-amber-300">Dernière partie de bots</h2>
      <p className="mt-2 text-base font-semibold text-white">{gameTitle(game)}</p>
      <p className="mt-1 text-slate-300">{formatDate(game.startedAt)} · {gameOutcome(game)}</p>
    </div>
    <div className="flex flex-wrap items-center gap-4">
      {campaignId && onCampaign && <button type="button" className="text-amber-300 hover:underline"
        onClick={() => onCampaign(campaignId)}>Bilan de la campagne</button>}
      <button type="button" className={reportButton} onClick={() => onGame(game.gameId)}>Voir le bilan</button>
    </div>
  </section>;
}
