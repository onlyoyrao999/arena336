// Bot interface: a bot is a plain object { id, name, version, description,
// bid(state) } where bid returns one hidden integer bid, or null to pass.
// state = { orderIndex, ordersLeft, size, ceiling, cost, capacityLeft,
// score, seat, playing, rng } — only what that bot may see. Add your own bot
// by exporting an object of this shape and listing it in referenceBots.
export function defineBot(id, name, version, description, bid) {
  return { id, name, version, description, bid };
}
const canBid = s => s.capacityLeft >= s.size && s.ceiling > s.cost;
const clampBid = (s, bid) => Math.max(s.cost + 1, Math.min(s.ceiling, Math.round(bid)));

export const sprintBot = defineBot('sprint', 'Sprint', 'v1',
  'Bids cost + 1 to win volume; passes only when no valid bid exists.',
  s => canBid(s) ? s.cost + 1 : null);

export const margeBot = defineBot('marge', 'Marge', 'v1',
  'Bids for margin: bids near the ceiling, keeping most of the gap.',
  s => canBid(s) ? clampBid(s, s.cost + (s.ceiling - s.cost) * 0.85) : null);

// Taktik v1: cautious fixed margin, hoards capacity for late orders.
export const taktikV1Bot = defineBot('taktik-v1', 'Taktik', 'v1',
  'Cautious: fixed 42% margin, skips bulky low-ceiling orders.',
  s => {
    if (!canBid(s)) return null;
    if (s.size >= 4 && s.ceiling / s.size < 4.2) return null;
    return clampBid(s, s.cost + (s.ceiling - s.cost) * 0.42);
  });

// Taktik v2: adapts to remaining capacity and orders left — it only spends
// capacity on orders paying enough per unit (threshold relaxes late), and
// raises its margin when capacity is plentiful relative to orders left.
export const taktikV2Bot = defineBot('taktik-v2', 'Taktik', 'v2',
  'Adaptive: value-per-unit threshold + margin from capacity vs orders left.',
  s => {
    if (!canBid(s)) return null;
    const valuePerUnit = s.ceiling / s.size;
    const threshold = s.ordersLeft > 15 ? 4.6 : s.ordersLeft > 8 ? 4.1 : s.ordersLeft > 3 ? 3.5 : 0;
    if (valuePerUnit < threshold) return null;                    // wait for better orders
    const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);  // capacity per order left
    let share = 0.65 + Math.min(0.22, pressure * 0.14);
    if (s.ordersLeft <= 4) share = Math.max(share, 0.9);          // late: capacity left is worthless
    return clampBid(s, s.cost + (s.ceiling - s.cost) * share);
  });

export const zufallFixBot = defineBot('zufall-fix', 'Zufall-fix', 'v1',
  'Seeded pseudo-random bids (state.rng); same seed, same bids, every time.',
  s => {
    if (!canBid(s)) return null;
    if (s.rng() < 0.12) return null;
    return clampBid(s, s.cost + 1 + s.rng() * (s.ceiling - s.cost));
  });

export const referenceBots = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];
export function botById(id) { return referenceBots.find(b => b.id === id) || sprintBot; }
