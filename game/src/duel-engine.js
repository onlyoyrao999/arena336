// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts EACH of the two
// playings with 24 capacity, cost is 3 points per capacity unit, a bid is
// valid only if integer, above cost, at most the ceiling, and capacity
// suffices. Lowest valid bid wins; equal bids go to Seat A (fixed priority,
// shown in the UI). No valid bid -> the order goes to nobody. The sequence
// is played twice with seats swapped; higher total wins, equal is a draw.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A'; // fixed: Seat A wins equal bids

export function hashStringToSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRandom(seedText) { // mulberry32, deterministic
  let a = hashStringToSeed(String(seedText));
  return function nextRandom() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function ordersFromSeed(seed) {
  const rnd = seededRandom('orders:' + seed);
  const sizeDeck = [1, 1, 2, 2, 2, 3, 3, 3, 4, 5]; // sizes 1..5, small orders common
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => {
    const size = sizeDeck[Math.floor(rnd() * sizeDeck.length)];
    // Ceiling 8..28, usually scaled to size; ~1 in 8 is a low-ceiling dud
    // where a large order may leave no bid above cost (goes to nobody).
    const ceiling = rnd() < 0.12
      ? 8 + Math.floor(rnd() * 8)
      : Math.max(8, Math.min(28, Math.round(size * (3.2 + rnd() * 3.6) + (rnd() * 4 - 2))));
    return { index: i + 1, size, ceiling };
  });
}
export function bidValidity(bid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  if (bid === null || bid === undefined) return { valid: false, reason:
    capacityLeft < order.size ? 'passed (only ' + capacityLeft + ' capacity left, needs ' + order.size + ')'
    : order.ceiling <= cost ? 'passed (ceiling ' + order.ceiling + ' cannot beat cost ' + cost + ')'
    : 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity (' + capacityLeft + ' < ' + order.size + ')' };
  if (bid <= cost) return { valid: false, reason: 'bid ' + bid + ' is not above cost ' + cost };
  if (bid > order.ceiling) return { valid: false, reason: 'bid ' + bid + ' exceeds ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid bid' };
}
// A bot is { id, name, version, description, bid(state) -> integer | null }.
// state is only what a bot may see: the order, its own capacity and score,
// orders left, its seat and playing, plus a seeded rng for pseudo-random bots.
export function runDuel(botA, botB, seed) {
  const orders = ordersFromSeed(seed);
  const entries = [];
  const totals = { [botA.id]: 0, [botB.id]: 0 };
  for (let playing = 1; playing <= 2; playing++) {
    const seatA = playing === 1 ? botA : botB;   // seats swap for playing 2
    const seatB = playing === 1 ? botB : botA;
    const capacity = { A: START_CAPACITY, B: START_CAPACITY }; // reset: 24 each playing
    const score = { A: 0, B: 0 };
    const rng = { A: seededRandom(seed + ':' + seatA.id + ':' + playing),
                  B: seededRandom(seed + ':' + seatB.id + ':' + playing) };
    for (const order of orders) {
      const cost = COST_PER_UNIT * order.size;
      const ask = (bot, seat) => {
        let bid = null;
        try {
          bid = bot.bid({ orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index + 1,
            size: order.size, ceiling: order.ceiling, cost, capacityLeft: capacity[seat],
            score: score[seat], seat, playing, rng: rng[seat] });
        } catch { bid = null; }
        return bid === undefined ? null : bid;
      };
      const bidA = ask(seatA, 'A'), bidB = ask(seatB, 'B');
      const vA = bidValidity(bidA, order, capacity.A);
      const vB = bidValidity(bidB, order, capacity.B);
      let winnerSeat = null, why;
      if (vA.valid && vB.valid) {
        if (bidA < bidB) { winnerSeat = 'A'; why = 'lowest valid bid (' + bidA + ' < ' + bidB + ')'; }
        else if (bidB < bidA) { winnerSeat = 'B'; why = 'lowest valid bid (' + bidB + ' < ' + bidA + ')'; }
        else { winnerSeat = TIE_PRIORITY_SEAT; why = 'equal bids ' + bidA + ' — fixed tie priority: Seat ' + TIE_PRIORITY_SEAT + ' wins'; }
      } else if (vA.valid) { winnerSeat = 'A'; why = 'only valid bid (Seat B ' + vB.reason + ')'; }
      else if (vB.valid) { winnerSeat = 'B'; why = 'only valid bid (Seat A ' + vA.reason + ')'; }
      else why = 'no valid bid — order goes to nobody (A: ' + vA.reason + '; B: ' + vB.reason + ')';
      let profit = 0;
      if (winnerSeat) {
        const winBid = winnerSeat === 'A' ? bidA : bidB;
        profit = winBid - cost;                    // winner earns bid minus cost
        capacity[winnerSeat] -= order.size;        // and spends the capacity
        score[winnerSeat] += profit;
      }
      entries.push({ playing, order: order.index, size: order.size, ceiling: order.ceiling, cost,
        seatA: seatA.id, seatB: seatB.id, bidA, bidB, validA: vA.valid, validB: vB.valid,
        reasonA: vA.reason, reasonB: vB.reason, winnerSeat,
        winner: winnerSeat === 'A' ? seatA.id : winnerSeat === 'B' ? seatB.id : null,
        profit, why, capacityA: capacity.A, capacityB: capacity.B, scoreA: score.A, scoreB: score.B });
    }
    totals[seatA.id] += score.A; totals[seatB.id] += score.B;
  }
  const totalA = totals[botA.id], totalB = totals[botB.id];
  const log = { app: 'BotArena', version: 1, seed: String(seed), botA: botA.id, botB: botB.id,
    tiePrioritySeat: TIE_PRIORITY_SEAT, orders, entries, totalA, totalB,
    result: totalA > totalB ? botA.id : totalB > totalA ? botB.id : 'draw' };
  log.hash = hashDuelLog(log);
  return log;
}
export function hashDuelLog(log) { // short stable hash of the canonical log
  const canonical = JSON.stringify([log.seed, log.botA, log.botB,
    log.entries.map(e => [e.playing, e.order, e.size, e.ceiling, e.bidA, e.bidB, e.winner, e.profit]),
    log.totalA, log.totalB]);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
export function replayDuelFromSeed(botA, botB, seed) { return runDuel(botA, botB, seed); }
