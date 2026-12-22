// JSON export / import of a full duel log (seed, orders, every bid, hash).
import { hashDuelLog } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify({ app: 'BotArena', version: 1, seed: log.seed, botA: log.botA,
    botB: log.botB, tiePrioritySeat: log.tiePrioritySeat, orders: log.orders,
    entries: log.entries, totalA: log.totalA, totalB: log.totalB,
    result: log.result, hash: log.hash }, null, 2);
}
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.app !== 'BotArena' || !Array.isArray(log.entries) || log.entries.length !== 60)
    throw new Error('Not a BotArena duel log (expected 60 entries: 30 orders x 2 playings).');
  const recomputed = hashDuelLog(log);
  if (log.hash && log.hash !== recomputed)
    throw new Error('Log hash mismatch: file says ' + log.hash + ', recomputed ' + recomputed + '.');
  log.hash = recomputed;
  return log;
}
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'botarena-seed-' + log.seed + '-' + log.hash.slice(0, 8) + '.json';
  a.click(); URL.revokeObjectURL(a.href);
}
