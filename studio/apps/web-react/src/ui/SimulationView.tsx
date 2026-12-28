import { useEffect, useSyncExternalStore } from 'react';
import { simulationLimits, type Campaign, type SimulationOptions, type SimulationConfig } from '@game-data/application';
import { campaignMatchup } from '@game-data/presentation';
import type { gameStatsComposition } from '../composition/gameStatsComposition';
import { LatestGame, reportButton } from './CampaignHistory';
import { Field, inputClass, Section } from './ui-kit';

type Props = ReturnType<typeof gameStatsComposition> & { onCampaign(id: string): void; onGames(id: string): void; onCompare(): void };
const statusNames: Record<Campaign['status'], string> = {
  running: 'En cours', stopping: 'Arrêt demandé', stopped: 'Arrêtée', failed: 'Échec', completed: 'Terminée',
};
const button = 'rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40';

function Settings({ config, options, edit }: {
  config: SimulationConfig;
  options: SimulationOptions;
  edit(config: SimulationConfig): void;
}) {
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {config.players.map((player, index) => {
          const side = index === 0 ? 'A' : 'B';
          const change = (patch: Partial<typeof player>) => {
            const updated = { ...player, ...patch };
            edit({ ...config, players: index === 0 ? [updated, config.players[1]] : [config.players[0], updated] });
          };
          return (
            <div key={side} className="grid gap-3 rounded-xl border border-white/10 bg-slate-950/30 p-4 sm:grid-cols-2">
              <Field label={`Bot ${side}`}>
                <select required className={inputClass} value={player.botId} onChange={event => change({ botId: event.target.value })}>
                  <option value="">Choisir un bot</option>
                  {options.bots.map(bot => <option key={bot.id} value={bot.id}>{bot.id}</option>)}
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
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {([['games', 'Nombre de parties'], ['budgetMs', 'Temps par bot et par tour (ms)'], ['seed', 'Graine']] as const).map(([key, label]) => (
          <Field key={key} label={label}>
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
      <label className="mt-5 flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" className="size-4 accent-amber-400" checked={config.swapSeats}
          onChange={event => edit({ ...config, swapSeats: event.target.checked })} />
        Inverser les sièges une partie sur deux
      </label>
      {config.swapSeats && config.games % 2 === 1 && (
        <p className="mt-2 text-xs text-amber-300">La dernière partie n’aura pas de revanche.</p>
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
        <h3 className="text-sm text-slate-300">{config.games} partie{config.games > 1 && 's'} prévue{config.games > 1 && 's'}</h3>
        <p role="status" className="text-sm font-semibold text-amber-300">
          {statusNames[campaign.status]} · {processed} / {config.games}
        </p>
      </div>
      <progress className="my-3 h-2 w-full accent-amber-400" aria-label="Parties traitées" max={config.games} value={processed} />
      <div className="grid gap-3 sm:grid-cols-2">
        {config.players.map((player, index) => {
          const wins = index === 0 ? winsA : winsB;
          const commander = options.commanders.find(cmd => cmd.id === player.commanderId);
          return (
            <div key={index} className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
              <p className="text-sm text-slate-300">{index === 0 ? 'A' : 'B'} · {player.botId} · {commander?.name ?? player.commanderId}</p>
              <p className="mt-2 text-xl font-semibold text-white">{wins} victoire{wins > 1 ? 's' : ''}
                <span className="ml-3 text-sm text-slate-400">{completed ? (100 * wins / completed).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %' : '—'}</span>
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-slate-300">{completed} terminées · {draws} nulles · {interrupted} interrompues</p>
      <p className="mt-2 text-xs text-slate-400">Taux sur les parties terminées, nulles comprises. {config.budgetMs} ms · Graine {config.seed} · Grille {config.initialGridMode === 'shared' ? 'partagée' : 'indépendante'} · {config.swapSeats ? 'Sièges alternés' : 'Sièges fixes'}</p>
      {campaign.error && <p role="alert" className="mt-3 text-sm text-rose-300">{campaign.error}</p>}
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
    <div className="mx-auto max-w-6xl space-y-6">
      {campaign && options && (
        <Section icon="stats" eyebrow="Résultats" title={active ? 'Campagne en cours' : 'Dernière campagne'}
          description="A et B désignent les participants, quel que soit leur siège.">
          <div className="mb-5 flex flex-wrap items-center gap-4">
            {campaign.lastGameId ? <>
              <button type="button" className={reportButton}
                onClick={() => void statsController.select(campaign.lastGameId!)}>
                {campaign.config.games === 1 ? 'Voir le bilan' : 'Voir le bilan de la dernière partie'}
              </button>
              <button type="button" className="text-sm font-semibold text-amber-300 hover:underline"
                onClick={() => onCampaign(campaign.campaignId)}>Bilan de la campagne</button>
            </> : <p className="text-sm text-slate-300">{active ? 'Le bilan apparaîtra à la fin de la première partie.' : 'Aucune partie enregistrée pour cette campagne.'}</p>}
          </div>
          <Results campaign={campaign} options={options} />
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className={button} onClick={() => onGames(campaign.campaignId)}>Voir les parties</button>
            <button type="button" className={button} onClick={() => {
              void comparisonController.compare(campaignMatchup(campaign));
              onCompare();
            }}>Comparer cette campagne</button>
          </div>
        </Section>
      )}
      {!campaign && latest && <LatestGame game={latest} onGame={id => void statsController.select(id)} onCampaign={onCampaign} />}
      {!campaign && historyError && <p role="alert" className="text-sm text-rose-300">{historyError}</p>}
      <Section icon="grid" eyebrow="Simulations" title={active ? 'Paramètres du duel' : 'Nouvelle campagne'}
        description="Le serveur joue sans Unity et enregistre les parties dans l’historique. Les deux participants peuvent utiliser le même bot et le même commandant.">
        {options && config && (
          <form onSubmit={event => event.preventDefault()}>
            <fieldset disabled={active || !!pending}>
              <Settings options={options} config={config} edit={value => simulationPresenter.edit(value)} />
            </fieldset>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {active ? (
                <button type="button" className={button + ' border-rose-400/40 text-rose-300'}
                  disabled={!!pending || campaign?.status !== 'running'} onClick={() => void simulationController.stop()}>
                  {pending === 'stop' || campaign?.status === 'stopping' ? 'Arrêt demandé…' : 'Arrêter la campagne'}
                </button>
              ) : (
                <button type="button" onClick={event => {
                  if (event.currentTarget.form?.reportValidity()) void simulationController.start();
                }} className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                  disabled={!!pending || config.players.some(p => !p.botId || !p.commanderId)}>
                  {pending === 'start' ? 'Démarrage…' : 'Démarrer la campagne'}
                </button>
              )}
              <button type="button" disabled={!!pending} className={button} onClick={() => void simulationController.load()}>Actualiser</button>
            </div>
          </form>
        )}
        {pending === 'options' && <p role="status" className="mt-2 text-sm text-slate-400">Chargement des options…</p>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        {error && !options && <button className={button + ' mt-3'} type="button" onClick={() => void simulationController.load()}>Réessayer</button>}
      </Section>
    </div>
  );
}
