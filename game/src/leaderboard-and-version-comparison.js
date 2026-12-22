// Leaderboard (round-robin, both seat orders) and version comparison
// (two versions vs the same three opponents on the same seeds).
import { runDuel } from './duel-engine.js';

export function roundRobinLeaderboard(bots, baseSeed) {
  const rows = new Map(bots.map(b => [b.id,
    { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreTotal: 0 }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    // Each pair meets in both seat orders; each duel itself swaps seats
    // between its two playings, so tie priority is exercised both ways.
    for (const [x, y, off] of [[bots[i], bots[j], 0], [bots[j], bots[i], 1000]]) {
      const log = runDuel(x, y, String(Number(baseSeed) + off + i * 37 + j));
      duels.push(log);
      const rx = rows.get(x.id), ry = rows.get(y.id);
      rx.played++; ry.played++;
      rx.scoreTotal += log.totalA; ry.scoreTotal += log.totalB;
      if (log.result === 'draw') { rx.draws++; ry.draws++; rx.points += 1; ry.points += 1; }
      else if (log.result === x.id) { rx.wins++; ry.losses++; rx.points += 3; }
      else { ry.wins++; rx.losses++; ry.points += 3; }
    }
  }
  const table = [...rows.values()].map(r => ({ ...r, avgScore: r.scoreTotal / r.played }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.bot.name.localeCompare(b.bot.name));
  return { table, duels };
}

export function compareBotVersions(botX, botY, opponents, seeds) {
  const perOpponent = [], changedOrders = [];
  let xScore = 0, yScore = 0, xWins = 0, yWins = 0, draws = 0;
  for (const opp of opponents) {
    let ox = 0, oy = 0, ow = 0, yw = 0, od = 0;
    for (const seed of seeds) {
      const logX = runDuel(botX, opp, seed);   // identical seed + opponent
      const logY = runDuel(botY, opp, seed);   // only the version differs
      ox += logX.totalA; oy += logY.totalA;
      if (logX.result === botX.id) ow++; else if (logX.result === 'draw') od++;
      if (logY.result === botY.id) yw++;
      logX.entries.forEach((ex, k) => {
        const ey = logY.entries[k];
        const cat = (e, me) => e.winner === me ? 'won' : e.winner === null ? 'nobody' : 'lost';
        const cx = cat(ex, botX.id), cy = cat(ey, botY.id);
        if (cx !== cy) {
          changedOrders.push({ opponent: opp.name, seed, playing: ex.playing, order: ex.order,
            size: ex.size, ceiling: ex.ceiling, xBid: ex.playing === 1 ? ex.bidA : ex.bidB,
            yBid: ey.playing === 1 ? ey.bidA : ey.bidB, xOutcome: cx, yOutcome: cy,
            xProfit: cx === 'won' ? ex.profit : 0, yProfit: cy === 'won' ? ey.profit : 0 });
        }
      });
    }
    perOpponent.push({ opponent: opp, xScore: ox, yScore: oy, diff: oy - ox, xWins: ow, yWins: yw, draws: od });
    xScore += ox; yScore += oy; xWins += ow; yWins += yw; draws += od;
  }
  return { botX, botY, opponents, seeds, perOpponent, changedOrders,
    xScore, yScore, diff: yScore - xScore, xWins, yWins, draws };
}
