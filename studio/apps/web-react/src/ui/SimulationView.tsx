import { botLabel } from './gamePlayerLabel';
import { useEffect, useSyncExternalStore } from 'react';
import { simulationLimits, type Campaign, type SimulationOptions, type SimulationConfig } from '@game-data/application';
import { campaignMatchup } from '@game-data/presentation';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import { LatestGame, reportButton } from './CampaignHistory';
import { Field, inputClass } from './ui-kit';

type Props = ReturnType<typeof gameStatsComposition> & { onCampaign(id: string): void; onGames(id: string): void; onCompare(): void };
const statusNames: Record<Campaign['status'], string> = {
  running: 'En cours', stopping: 'Arrêt demandé', stopped: 'Arrêtée', failed: 'Échec', completed: 'Terminée',
};
const button = 'secondary';

function Settings({ config, options, edit }: {
  config: SimulationConfig;
  options: SimulationOptions;
  edit(config: SimulationConfig): void;
}) {
  return (
    <>
      <div className="space-y-3 mt-4">
        {config.players.map((player, index) => {
          const side = index === 0 ? 'A' : 'B';
          const change = (patch: Partial<typeof player>) => {
            const updated = { ...player, ...patch };
            edit({ ...config, players: index === 0 ? [updated, config.players[1]] : [config.players[0], updated] });
          };
          return (
            <div key={side} className="grid gap-4 grid-cols-2">
              <Field label={`Bot ${side}`}>
                <select required className={inputClass} value={player.botId} onChange={event => change({ botId: event.target.value })}>
                  <option value="">Choisir un bot</option>
                  {options.bots.map(bot => <option key={bot.id} value={bot.id}>{botLabel(bot.id)}</option>)}
                </select>
              </Field>
              <Field label={`Commandant ${side}`}>
                <select required className={inputClass} value={player.commanderId} onChange={event => change({ commanderId: event.target.value })}>
                  <option value="">Choisir un commandant</option>
                  {options.commanders.map(cmd => <option key={cmd.id} value={cmd.id}>{cmd.name === cmd.id ? cmd.name : `${cmd.name} (${cmd.id})`}</option>)}
                </select>
              </Field>
            </div>
          );
        })}
      </div>
      <div className="mt-5 grid gap-4 grid-cols-2 border-t border-slate-200 pt-4">
        {([['games', 'Nombre de parties'], ['budgetMs', 'Temps par bot et par tour (ms)'], ['seed', 'Graine']] as const).map(([key, label]) => (
          <Field key={key} label={label} hint={key === 'seed' ? 'Point de départ du tirage aléatoire.' : key === 'budgetMs' ? '1 000 ms = 1 seconde.' : undefined}>
            <input required className={inputClass} type="number" step={1} {...simulationLimits[key]}
              value={Number.isNaN(config[key]) ? '' : config[key]}
              onChange={event => edit({ ...config, [key]: event.target.valueAsNumber })} />
          </Field>
        ))}
        <Field label="Grille de départ">
          <select className={inputClass} value={config.initialGridMode}
            onChange={event => edit({ ...config, initialGridMode: event.target.value === 'shared' ? 'shared' : 'independent' })}>
            <option value="shared">Partagée</option>
            <option value="independent">Indépendante</option>
          </select>
        </Field>
      </div>
      <label className="mt-5 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="size-4 accent-teal-700" checked={config.swapSeats}
          onChange={event => edit({ ...config, swapSeats: event.target.checked })} />
        Inverser les sièges une partie sur deux
      </label>
      {config.swapSeats && config.games % 2 === 1 && (
        <p className="mt-2 text-xs text-teal-800">La dernière partie n’aura pas de revanche.</p>
      )}
    </>
  );
}

function Results({ campaign, options }: { campaign: Campaign; options: SimulationOptions }) {
  const { config, completed, interrupted, winsA, winsB, draws } = campaign;
  const processed = completed + interrupted;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm text-slate-700">{config.games} partie{config.games > 1 && 's'} prévue{config.games > 1 && 's'}</h3>
        <p role="status" className="text-sm font-semibold text-teal-800">
          {statusNames[campaign.status]} · {processed} / {config.games}
        </p>
      </div>
      <progress className="my-3 h-2 w-full accent-teal-700" aria-label="Parties traitées" max={config.games} value={processed} />
      <div className="grid gap-3 sm:grid-cols-2">
        {config.players.map((player, index) => {
          const wins = index === 0 ? winsA : winsB;
          const commander = options.commanders.find(cmd => cmd.id === player.commanderId);
          return (
            <div key={index} className="rounded-lg bg-slate-50 p-4">
              <p className="text-sm text-slate-700">{index === 0 ? 'A' : 'B'} · {botLabel(player.botId)} · {commander?.name ?? player.commanderId}</p>
              <p className="mt-2 text-xl font-semibold text-slate-900">{wins} victoire{wins > 1 ? 's' : ''}
                <span className="ml-3 text-sm text-slate-600">{completed ? (100 * wins / completed).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %' : '—'}</span>
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-slate-700">{completed} terminées · {draws} nulles · {interrupted} interrompues</p>
      <p className="mt-2 text-xs text-slate-600">Taux sur les parties terminées, nulles comprises. {config.budgetMs} ms · Graine {config.seed} · Grille {config.initialGridMode === 'shared' ? 'partagée' : 'indépendante'} · {config.swapSeats ? 'Sièges alternés' : 'Sièges fixes'}</p>
      {campaign.error && <p role="alert" className="mt-3 text-sm text-rose-800">{campaign.error}</p>}
    </>
  );
}

export function SimulationView({ simulationController, simulationPresenter, statsController, comparisonController, historyController, onCampaign, onCompare, onGames }: Props) {
  const { options, campaign, config, pending, active, error } = useSyncExternalStore(simulationPresenter.subscribe, simulationPresenter.getViewModel);
  const { latest, error: historyError } = useSyncExternalStore(historyController.subscribe, historyController.getViewModel);
  useEffect(() => {
    if (campaign?.lastGameId && !active) void historyController.load();
  }, [campaign?.lastGameId, active, historyController]);
  useEffect(() => { void simulationController.load(); }, [simulationController]);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => void simulationController.poll(), 2000);
    return () => window.clearInterval(timer);
  }, [active, simulationController]);

  return (
    <div className="task-columns simulation">
      <section className="surface space-y-4 p-6">
      {campaign && options && (
        <>
          <h2 className="section-title">{active ? 'Campagne en cours' : 'Dernière campagne'}</h2>
          <Results campaign={campaign} options={options} />
          <p className="subtle">A et B désignent les participants, quel que soit leur siège.</p>
          <div className="flex flex-wrap gap-4 items-center border-t border-slate-200 pt-4">
            {campaign.lastGameId ? <>
              <button type="button" className={reportButton}
                onClick={() => void statsController.select(campaign.lastGameId!)}>
                {campaign.config.games === 1 ? 'Voir le duel' : 'Voir le dernier duel'}
              </button>
              <button type="button" className="link-button"
                onClick={() => onCampaign(campaign.campaignId)}>Analyser la campagne</button>
            </> : <p className="text-sm text-slate-700">{active ? 'Le bilan apparaîtra à la fin de la première partie.' : 'Aucune partie enregistrée pour cette campagne.'}</p>}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className={button} onClick={() => onGames(campaign.campaignId)}>Voir les parties</button>
            <button type="button" className={button} onClick={() => {
              void comparisonController.compare(campaignMatchup(campaign));
              onCompare();
            }}>Comparer cette campagne</button>
          </div>
        </>
      )}
      {!campaign && latest && <LatestGame game={latest} onGame={id => void statsController.select(id)} onCampaign={onCampaign} />}
      {!campaign && historyError && <p role="alert" className="text-sm text-rose-800">{historyError}</p>}
      {!campaign && !latest && !historyError && <p className="subtle">Les résultats apparaîtront ici dès qu’une campagne sera disponible.</p>}
      </section>
      <section className="surface p-6">
        <h2 className="section-title">{active ? 'Paramètres du duel' : 'Nouvelle campagne'}</h2>
        <p className="subtle mt-1">Le serveur joue sans Unity et enregistre les parties. Les participants peuvent être identiques.</p>
        {options && config && (
          <form onSubmit={event => event.preventDefault()}>
            <fieldset disabled={active || !!pending}>
              <Settings options={options} config={config} edit={value => simulationPresenter.edit(value)} />
            </fieldset>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {active ? (
                <button type="button" className={button + ' border-rose-400/40 text-rose-800'}
                  disabled={!!pending || campaign?.status !== 'running'} onClick={() => void simulationController.stop()}>
                  {pending === 'stop' || campaign?.status === 'stopping' ? 'Arrêt demandé…' : 'Arrêter la campagne'}
                </button>
              ) : (
                <button type="button" onClick={event => {
                  if (event.currentTarget.form?.reportValidity()) void simulationController.start();
                }} className="action"
                  disabled={!!pending || config.players.some(p => !p.botId || !p.commanderId)}>
                  {pending === 'start' ? 'Démarrage…' : 'Démarrer la campagne'}
                </button>
              )}
              <button type="button" disabled={!!pending} className={button} onClick={() => void simulationController.load()}>Actualiser</button>
            </div>
          </form>
        )}
        {pending === 'options' && <p role="status" className="mt-2 text-sm text-slate-600">Chargement des options…</p>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-800">{error}</p>}
        {error && !options && <button className={button + ' mt-3'} type="button" onClick={() => void simulationController.load()}>Réessayer</button>}
      </section>
    </div>
  );
}