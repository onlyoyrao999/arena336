# arena336

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/onlyoyrao999/arena336/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/onlyoyrao999/arena336/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a replayable duel arena for autonomous bots. Two bot strategies
bid blind on sealed delivery orders; watch the duel live, replay a loss order
by order from its seed, run a round-robin leaderboard, and compare two
versions of your bot on identical opponents and seeds.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders** (size 1–5 capacity units, price
  ceiling 8–28 points), played **twice with the seats swapped**.
- Each bot starts **each playing with 24 capacity units**. Cost is
  **3 points per capacity unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid or pass. A bid is valid only if
  it is **above cost**, **not above the ceiling**, and capacity suffices.
- The **lowest valid bid** wins, spends the capacity and earns bid − cost.
  **Equal bids go to Seat A** (fixed tie priority, shown in the app). An order
  with **no valid bid goes to nobody**.
- Higher total over both playings wins; equal totals are a draw.
- **Deterministic:** the same seed and the same two bots always produce
  exactly the same duel log. The seed and a short duel-log hash are shown on
  the arena and replay screens.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play / pause / step forward and
   back through all 60 orders with both bids, winner, capacity and score.
2. **Replay** — rebuild any finished duel from its seed, step through every
   order, see why each order was won or lost (including ties and no-valid-bid
   orders), jump to the first tie or first order to nobody.
3. **Leaderboard** — round-robin of all built-in bots, each pair in both seat
   orders: wins, draws, losses, league points (3/1/0) and average score.
4. **Version comparison** — Taktik v1 vs v2 against the same three opponents
   on the same seeds: score difference plus every order whose result changed.
5. **Developer** — the bot interface, paste-a-bot registration, and JSON
   export / import of a full duel log (import verifies the log hash).

Built-in bots: **Sprint** (cost + 1, wins volume), **Marge** (bids near the
ceiling), **Taktik v1** (cautious fixed margin), **Taktik v2** (adaptive
value-per-unit threshold + capacity-aware margin), **Zufall-fix** (seeded
pseudo-random). All deterministic.

## How to run

No build step, no network requests. Serve `game/` with any static server:

```sh
node serve.ts          # then open http://localhost:8080
```

(ES modules need http; opening `game/index.html` via `file://` will not load
them in Chrome.)

## Bot interface

A bot is a JavaScript object with one function. It receives only its visible
state and returns one hidden integer bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  description: 'What it tries to do',
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, score, seat, playing, rng }
    if (state.capacityLeft < state.size) return null;
    if (state.ceiling <= state.cost) return null;
    return state.cost + 2; // a valid bid must beat cost
  }
};
```

Add a bot by listing it in `referenceBots` in
`game/src/reference-bots.js`, or paste a `bid(state)` body into the Developer
tab to try it instantly. `state.rng` is a seeded PRNG, so pseudo-random bots
stay deterministic per seed.

## Layout

- `game/index.html` + `game/src/arena-ui.js` — the five screens
- `game/src/duel-engine.js` — orders, bid validity, `runDuel`, log hash
- `game/src/reference-bots.js` — bot interface + built-in bots
- `game/src/leaderboard-and-version-comparison.js` — league + version diff
- `game/src/duel-log-export-import.js` — duel-log JSON export/import
- `main.ts` — copies `game/` and `screenshots/` to `/output`, writes `dossier.json`

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>
