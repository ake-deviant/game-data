import { useSyncExternalStore } from 'react';
import type { CampaignGame, CampaignHistoryController } from '@game-data/presentation';
import type { RecordedGame } from '@game-data/application';
import { formatDate, gameTitle, gameOutcome } from './GameReport';
import { Field, inputClass } from './ui-kit';

type Props = { history: CampaignHistoryController };
export const reportButton = 'action';

export function HistoryControls({ history }: Props) {
  const { nextPage, loading, error } = useSyncExternalStore(history.subscribe, history.getViewModel, history.getViewModel);
  if (loading) return <p role="status" className="text-sm text-slate-600">Recherche des campagnes…</p>;
  return <>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {(error || nextPage) && <button type="button" className="link-button"
      onClick={() => void history.load(nextPage)}>{error ? 'Réessayer' : 'Charger les campagnes plus anciennes'}</button>}
  </>;
}

export function CampaignSelect({ history, selected, onSelect, title }: Props & {
  selected?: string; onSelect(game?: CampaignGame): void; title?(game: CampaignGame): string;
}) {
  const { campaigns } = useSyncExternalStore(history.subscribe, history.getViewModel, history.getViewModel);
  return <>
    {(campaigns.length > 0 || selected) && <Field label="Campagne de bots" className="min-w-0 flex-1">
      <select className={inputClass} value={selected ?? ''}
        onChange={event => onSelect(campaigns.find(g => g.campaignId === event.target.value))}>
        <option value="">Toutes les campagnes</option>
        {selected && !campaigns.some(g => g.campaignId === selected) && <option value={selected}>Campagne sélectionnée</option>}
        {campaigns.map(game => <option key={game.campaignId} value={game.campaignId}>
          {title ? title(game) : formatDate(game.startedAt) + ' · ' + gameTitle(game)}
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
  return <section className="latest-game">
    <div>
      <h2 className="eyebrow">Dernière partie de bots</h2>
      <h3>{gameTitle(game)}</h3>
      <p className="subtle">{gameOutcome(game)} · {game.turnCount} tour{game.turnCount !== 1 && 's'} · {formatDate(game.startedAt)}</p>
    </div>
    <div className="flex flex-wrap items-center gap-4">
      {campaignId && onCampaign && <button type="button" className="link-button"
        onClick={() => onCampaign(campaignId)}>Analyser la campagne</button>}
      <button type="button" className={reportButton} onClick={() => onGame(game.gameId)}>Voir le duel</button>
    </div>
  </section>;
}
