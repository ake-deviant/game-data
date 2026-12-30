import type { RecordedGame } from '@game-data/application';
import { displayText } from './gamePlayerLabel';

// Certaines anciennes parties peuvent reprendre un identifiant dans un champ d’affichage.
const opaqueId = /[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|[a-f\d]{24,}|^(?:[ab]|player\s+.+|(?:player|user|bot|commander|guest)[-_:].+|heuristic-v\d+)$/i;

export function gamesHomeLabels(game: RecordedGame, pseudos?: ReadonlyMap<string, string>) {
  const ids = [game.gameId, game.campaignId, ...game.players.map(p => p.playerId)]
    .map(id => id?.trim().toLowerCase());
  function readable(value?: string | null) {
    if (!value || /[\p{Cc}\p{Cf}]/u.test(value)) return;
    const text = displayText(value.trim(), '');
    if (!/\p{L}/u.test(text) || opaqueId.test(text) || ids.includes(text.toLowerCase())) return;
    return text;
  }

  const labels = game.players.map((player, index) => {
    const number = 'Joueur ' + (index + 1);
    const isBot = player.controller === 'bot' || (player.controller === 'unknown' && !!player.botId);
    const bot = player.botId && /^heuristic-v\d+$/.test(player.botId) ? player.botId : 'Bot';
    const pseudo = player.controller === 'human' ? readable(pseudos?.get(player.playerId)) : undefined;
    const name = isBot ? bot : pseudo ?? number;
    const commander = readable(player.commanderName) ?? 'Commandant inconnu';
    return { name, commander, number, isBot };
  });
  const [a, b] = labels;
  const sameName = a.name.toLowerCase() === b.name.toLowerCase();
  const sameCommander = a.commander.toLowerCase() === b.commander.toLowerCase();
  return labels.map(({ name, commander, number, isBot }) => ({
    name,
    detail: sameName && (!isBot || sameCommander) && name !== number ? number + ' · ' + commander : commander,
  }));
}

const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' });
const month = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const calendar = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
const clock = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' });

export function gamesHomeDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  const time = clock.format(date);
  return {
    day: day.format(date), month: month.format(date).replace(/\.$/, ''), time,
    year: date.getFullYear(), full: calendar.format(date) + ' à ' + time,
  };
}

export function gamesHomeTitle(game: RecordedGame) {
  const date = gamesHomeDate(game.startedAt)?.full ?? 'Date inconnue';
  return date + ' · ' + gamesHomeLabels(game).map(label => label.name + ' · ' + label.detail).join(' contre ');
}
