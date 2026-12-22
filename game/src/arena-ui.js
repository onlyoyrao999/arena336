// BotArena UI: live duel, replay from seed, leaderboard, version comparison,
// developer page (bot interface + duel-log JSON export/import). All screens
// are driven by the real deterministic engine in duel-engine.js.
import { runDuel, replayDuelFromSeed, START_CAPACITY } from './duel-engine.js';
import { referenceBots, defineBot } from './reference-bots.js';
import { roundRobinLeaderboard, compareBotVersions } from './leaderboard-and-version-comparison.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './duel-log-export-import.js';

const params = new URLSearchParams(location.search);
const customBots = [];
const allBots = () => [...referenceBots, ...customBots];
const byId = id => allBots().find(b => b.id === id) || referenceBots[0];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  view: params.get('shot') || 'arena',
  botA: 'taktik-v2', botB: 'marge', seed: params.get('seed') || '424242',
  step: 0, playing: false, timer: null, log: null, notice: '',
};
if (!['arena', 'replay', 'leaderboard', 'compare', 'developer'].includes(state.view)) state.view = 'arena';
function newDuel(step = 0) {
  state.log = runDuel(byId(state.botA), byId(state.botB), state.seed);
  state.step = step; stopTimer();
}
function stopTimer() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
newDuel(state.view === 'arena' ? 15 : 0);
if (state.view === 'replay') { // step to the first tie / no-valid-bid order: the interesting one
  const ties = state.log.entries.map((e, i) => e.why.includes('equal bids') ? i : -1).filter(i => i >= 0);
  const k = ties.length ? ties.reduce((best, i) => Math.abs(i - 12) < Math.abs(best - 12) ? i : best) : 11;
  state.step = k + 1;
}

const app = document.getElementById('app');
const tabs = [['arena', '⚔ Arena'], ['replay', '⏮ Replay'], ['leaderboard', '🏆 Leaderboard'],
              ['compare', '⇄ Version compare'], ['developer', '</> Developer']];
function renderTabs() {
  document.getElementById('tabs').innerHTML = tabs.map(([v, label]) =>
    `<button data-view="${v}" class="${state.view === v ? 'on' : ''}">${label}</button>`).join('');
}
const seedBar = (note) => `<div class="seedbar">
  <div><div class="lab">SEED</div><div class="val">${esc(state.log.seed)}</div></div>
  <div><div class="lab">DUEL-LOG HASH</div><div class="val hash">${state.log.hash.slice(0, 12)}</div></div>
  <div class="note">${note}</div></div>`;
const botOptions = sel => allBots().map(b =>
  `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${esc(b.name)} ${esc(b.version)}</option>`).join('');
const rulesStrip = `<div class="rules">
  <span><b>30</b> orders × 2 playings, seats swapped</span>
  <span>each bot starts each playing with <b>24 capacity</b></span>
  <span>cost <b>3 / unit</b> · bid must beat cost, ≤ ceiling</span>
  <span><b>lowest valid bid</b> wins, earns bid − cost</span>
  <span>equal bids → <b>Seat A</b> (fixed priority)</span>
  <span>no valid bid → <b>nobody</b></span></div>`;

function stageHtml(entry) {
  const log = state.log;
  const seatBot = seat => entry ? byId(seat === 'A' ? entry.seatA : entry.seatB)
    : byId(seat === 'A' ? state.botA : state.botB);
  const card = seat => {
    const bot = seatBot(seat);
    const bid = entry ? (seat === 'A' ? entry.bidA : entry.bidB) : null;
    const valid = entry ? (seat === 'A' ? entry.validA : entry.validB) : false;
    const reason = entry ? (seat === 'A' ? entry.reasonA : entry.reasonB) : '';
    const cap = entry ? (seat === 'A' ? entry.capacityA : entry.capacityB) : START_CAPACITY;
    const score = entry ? (seat === 'A' ? entry.scoreA : entry.scoreB) : 0;
    const won = entry && entry.winnerSeat === seat;
    return `<div class="card ${won ? 'winner' : ''}">
      <div class="seat">SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}${won ? ' · ★ WINS ORDER' : ''}</div>
      <div class="botname">${esc(bot.name)} <small style="font-size:18px;color:#8fa3d4">${esc(bot.version)}</small></div>
      <div class="botdesc">${esc(bot.description)}</div>
      <div class="bid">${entry ? (bid === null ? 'PASS' : bid) : '—'} <small>${entry && bid !== null ? 'points bid' : ''}</small></div>
      <div class="${valid ? 'ok' : 'invalid'}">${entry ? (valid ? '✓ valid bid' + (won ? ' · profit +' + entry.profit : '') : '✗ ' + esc(reason)) : 'hidden bid, revealed together'}</div>
      <div class="bar ${seat === 'B' ? 'b' : ''}"><i style="width:${cap / START_CAPACITY * 100}%"></i></div>
      <div class="nums"><div>${cap}<span> / 24 capacity left</span></div><div>${score}<span> pts this playing</span></div></div>
    </div>`;
  };
  const verdict = !entry ? 'Press play — both hidden bids reveal together'
    : entry.winner ? '★ ' + esc(byId(entry.winner).name) + ' takes order ' + entry.order + ' (+' + entry.profit + ' pts)'
    : 'Order ' + entry.order + ' goes to nobody';
  const orderCard = `<div class="card ordercard">
    <div class="ordertitle">${entry ? 'PLAYING ' + entry.playing + ' OF 2 · ORDER ' + entry.order + ' / 30' : 'READY · 30 ORDERS × 2 PLAYINGS'}</div>
    <div class="units">${entry ? '▣'.repeat(entry.size) + '▢'.repeat(5 - entry.size) : '▣▣▢▢▢'}</div>
    <div class="ordernums">
      <div><b>${entry ? entry.size : '1–5'}</b><span>CAPACITY UNITS</span></div>
      <div><b>${entry ? entry.ceiling : '8–28'}</b><span>PRICE CEILING</span></div>
      <div><b>${entry ? entry.cost : '3×size'}</b><span>COST TO BEAT</span></div>
    </div>
    <div class="verdict">${verdict}</div>
    <div class="why">${entry ? esc(entry.why) + '.' : 'Same seed + same bots = exactly the same log, every time.'}</div>
  </div>`;
  return `<div class="stage">${card('A')}${orderCard}${card('B')}</div>`;
}
function stripHtml() {
  const rows = [1, 2].map(p => `<div class="row"><div class="rlab">Playing ${p} ${p === 1 ? '(A left)' : '(seats swapped)'}</div>` +
    state.log.entries.filter(e => e.playing === p).map(e => {
      const idx = (p - 1) * 30 + e.order;
      const cls = idx > state.step ? '' : e.winnerSeat === 'A' ? 'a' : e.winnerSeat === 'B' ? 'b' : 'none';
      return `<div class="chip ${cls} ${idx === state.step ? 'cur' : ''}" data-step="${idx}" title="Order ${e.order}">${e.order}</div>`;
    }).join('') + '</div>').join('');
  return `<div class="strip">${rows}</div>`;
}
function controlsHtml(mode) {
  return `<div class="controls">
    <label>BOT A (SEAT A FIRST)<select id="botA">${botOptions(state.botA)}</select></label>
    <label>BOT B<select id="botB">${botOptions(state.botB)}</select></label>
    <label>SEED<input id="seed" value="${esc(state.seed)}" size="10"></label>
    <button class="btn primary" id="newDuel">${mode === 'replay' ? 'Load replay' : 'New duel'}</button>
    <button class="btn" id="back">◀ Step back</button>
    <button class="btn primary" id="play">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
    <button class="btn" id="fwd">Step forward ▶</button>
    <input type="range" id="scrub" min="0" max="60" value="${state.step}">
    <b>${state.step} / 60 orders</b></div>`;
}
function totalsLine() {
  const l = state.log, done = state.step >= 60;
  const name = id => esc(byId(id).name) + ' ' + esc(byId(id).version);
  return `<div class="why" style="font-size:19px">${done
    ? `<b>Final total (both playings): ${name(l.botA)} ${l.totalA} — ${l.totalB} ${name(l.botB)}</b> · ` +
      (l.result === 'draw' ? 'draw' : '🏆 ' + name(l.result) + ' wins the duel')
    : `Duel total so far counts both playings at the end · full-log hash <code>${l.hash.slice(0, 12)}</code> is fixed by the seed`}</div>`;
}
function renderDuel(mode) {
  const entry = state.step > 0 ? state.log.entries[state.step - 1] : null;
  app.innerHTML = seedBar(mode === 'replay'
      ? 'Replay rebuilt from this seed alone — identical bids, identical hash.'
      : 'Same seed + same bots always produce this exact log hash.')
    + controlsHtml(mode) + stageHtml(entry) + stripHtml() + totalsLine() + rulesStrip
    + (mode === 'replay' ? `<div class="devstrip">Why won/lost is shown on every order above.
        Jump: <button class="btn" id="jumpTie">first equal-bid tie</button>
        <button class="btn" id="jumpNone">first order to nobody</button>
        <button class="btn" id="exportBtn">Export this duel log (JSON)</button></div>` : '');
  wireDuelControls(mode);
}
function wireDuelControls(mode) {
  const $ = id => document.getElementById(id);
  $('newDuel').onclick = () => { state.botA = $('botA').value; state.botB = $('botB').value;
    state.seed = $('seed').value.trim() || '424242';
    state.log = mode === 'replay' ? replayDuelFromSeed(byId(state.botA), byId(state.botB), state.seed)
                                  : runDuel(byId(state.botA), byId(state.botB), state.seed);
    state.step = mode === 'replay' ? 1 : 0; stopTimer(); render(); };
  $('back').onclick = () => { stopTimer(); state.step = Math.max(0, state.step - 1); render(); };
  $('fwd').onclick = () => { stopTimer(); state.step = Math.min(60, state.step + 1); render(); };
  $('scrub').oninput = e => { stopTimer(); state.step = Number(e.target.value); render(); };
  $('play').onclick = () => {
    if (state.playing) { stopTimer(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => { state.step++; if (state.step >= 60) stopTimer(); render(); }, 650);
    render();
  };
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { stopTimer(); state.step = Number(c.dataset.step); render(); });
  const jt = $('jumpTie'), jn = $('jumpNone'), ex = $('exportBtn');
  if (jt) jt.onclick = () => { const k = state.log.entries.findIndex(e => e.why.includes('equal bids')); if (k >= 0) state.step = k + 1; render(); };
  if (jn) jn.onclick = () => { const k = state.log.entries.findIndex(e => e.winner === null); if (k >= 0) state.step = k + 1; render(); };
  if (ex) ex.onclick = () => downloadDuelLog(state.log);
}
function renderLeaderboard() {
  const { table, duels } = roundRobinLeaderboard(allBots(), state.seed);
  app.innerHTML = seedBar('Round-robin league seeded from this seed; rerun any time, same table.')
    + `<div class="controls"><label>LEAGUE SEED<input id="seed" value="${esc(state.seed)}" size="10"></label>
       <button class="btn primary" id="rerun">Run round-robin</button>
       <b>${duels.length} duels</b><span class="muted">every pair meets in <b>both seat orders</b>;
       each duel plays its 30 orders twice with seats swapped · 3 pts win, 1 pt draw</span></div>
    <div class="card"><table><tr><th>#</th><th>BOT</th><th class="num">PLAYED</th><th class="num">WINS</th>
      <th class="num">DRAWS</th><th class="num">LOSSES</th><th class="num">LEAGUE PTS</th><th class="num">AVG SCORE / DUEL</th></tr>
      ${table.map((r, i) => `<tr class="${i === 0 ? 'top' : ''}"><td>${i + 1}</td>
        <td><b>${esc(r.bot.name)}</b> ${esc(r.bot.version)} <span class="muted">— ${esc(r.bot.description)}</span></td>
        <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td>
        <td class="num">${r.losses}</td><td class="num"><b>${r.points}</b></td><td class="num">${r.avgScore.toFixed(1)}</td></tr>`).join('')}
      </table></div>` + rulesStrip
    + `<div class="devstrip">Developer: a bot is <code>bid(state) → integer | null</code> — see the
       <b>Developer</b> tab for the interface, custom bots, and duel-log JSON export / import.</div>`;
  document.getElementById('rerun').onclick = () => { state.seed = document.getElementById('seed').value.trim() || '424242'; newDuel(15); render(); };
}
function renderCompare() {
  const x = byId('taktik-v1'), y = byId('taktik-v2');
  const opponents = [byId('sprint'), byId('marge'), byId('zufall-fix')];
  const seeds = [state.seed, String(Number(state.seed) + 1), String(Number(state.seed) + 2)];
  const cmp = compareBotVersions(x, y, opponents, seeds);
  app.innerHTML = seedBar('Both versions face the same 3 opponents on seeds ' + seeds.join(', ') + ' — only the bot version changes.')
    + `<div class="grid2">
      <div class="card"><div class="seat">VERSION COMPARISON · SAME OPPONENTS, SAME SEEDS</div>
        <div class="botname">Taktik v1 → v2</div>
        <div class="bigdiff">${cmp.diff >= 0 ? '+' : ''}${cmp.diff} pts</div>
        <div class="muted">Total score v1 <b>${cmp.xScore}</b> vs v2 <b>${cmp.yScore}</b> over
          ${opponents.length * seeds.length} duels · duel wins v1 ${cmp.xWins} · v2 ${cmp.yWins}</div>
        <table><tr><th>OPPONENT</th><th class="num">v1 SCORE</th><th class="num">v2 SCORE</th><th class="num">DIFF</th><th class="num">WINS v1/v2</th></tr>
        ${cmp.perOpponent.map(r => `<tr><td><b>${esc(r.opponent.name)}</b></td><td class="num">${r.xScore}</td>
          <td class="num">${r.yScore}</td><td class="num"><b>${r.diff >= 0 ? '+' : ''}${r.diff}</b></td>
          <td class="num">${r.xWins} / ${r.yWins}</td></tr>`).join('')}</table></div>
      <div class="card"><div class="seat">ORDERS WHERE THE RESULT CHANGED (${cmp.changedOrders.length})</div>
        <div class="changed">${cmp.changedOrders.slice(0, 40).map(c =>
          `<div>vs <b>${esc(c.opponent)}</b> · seed ${esc(c.seed)} · playing ${c.playing} order ${c.order}
           (size ${c.size}, ceiling ${c.ceiling}): v1 bid ${c.xBid ?? 'pass'} → ${c.xOutcome}${c.xProfit ? ' +' + c.xProfit : ''};
           v2 bid ${c.yBid ?? 'pass'} → <b>${c.yOutcome}${c.yProfit ? ' +' + c.yProfit : ''}</b></div>`).join('') ||
          '<div>No order changed outcome.</div>'}</div></div>
    </div>` + rulesStrip;
}
function renderDeveloper() {
  app.innerHTML = seedBar('Export the current duel, or import a log and replay it move by move.')
    + `<div class="grid2">
      <div class="card"><div class="seat">BOT INTERFACE</div>
<pre>// A bot is a JS object with one function.
// It sees only its own visible state and
// returns ONE hidden integer bid, or null.
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  description: 'What it tries to do',
  bid(state) {
    // state: { orderIndex, ordersLeft, size,
    //   ceiling, cost, capacityLeft, score,
    //   seat, playing, rng }  // rng is seeded
    if (state.capacityLeft &lt; state.size) return null;
    if (state.ceiling &lt;= state.cost) return null;
    return state.cost + 2; // must beat cost
  }
};
// Add it: list it in referenceBots
// (game/src/reference-bots.js), or paste a
// bid body below to try it instantly.</pre>
        <label class="muted">Custom bot name <input id="customName" value="MyBot"></label>
        <textarea id="customBody">if (state.capacityLeft < state.size) return null;
return Math.min(state.ceiling, state.cost + 2);</textarea>
        <button class="btn primary" id="addBot">Register custom bot</button>
        <span class="muted">${esc(state.notice)}</span></div>
      <div class="card"><div class="seat">DUEL-LOG JSON EXPORT / IMPORT</div>
        <p class="muted">Full log: seed, both bots, all 30 orders, every bid in both
        playings, winner + reason per order, totals and log hash. Import verifies the hash.</p>
        <textarea id="logJson">${esc(exportDuelLogJson(state.log).slice(0, 900))}…</textarea>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button class="btn primary" id="dl">Download full log JSON</button>
          <button class="btn" id="copyLog">Copy full log</button>
          <button class="btn" id="importLog">Import pasted log → Replay</button></div>
        <p class="muted" id="importMsg"></p></div>
    </div>` + rulesStrip;
  const $ = id => document.getElementById(id);
  $('dl').onclick = () => downloadDuelLog(state.log);
  $('copyLog').onclick = async () => { await navigator.clipboard.writeText(exportDuelLogJson(state.log)); $('importMsg').textContent = 'Copied full duel log JSON.'; };
  $('importLog').onclick = () => {
    try { state.log = importDuelLogJson($('logJson').value); state.seed = state.log.seed;
      state.botA = state.log.botA; state.botB = state.log.botB; state.step = 1; state.view = 'replay'; render(); }
    catch (e) { $('importMsg').textContent = 'Import failed: ' + e.message; }
  };
  $('addBot').onclick = () => {
    try {
      const fn = new Function('state', $('customBody').value);
      const name = $('customName').value.trim() || 'MyBot';
      const bot = defineBot('custom-' + customBots.length, name, 'custom', 'Your pasted bid(state) function.', s => fn(s));
      customBots.push(bot); state.botB = bot.id; state.notice = name + ' registered — now duelling as Bot B.';
      newDuel(0); state.view = 'arena'; render();
    } catch (e) { state.notice = 'Custom bot error: ' + e.message; render(); }
  };
}
function render() {
  renderTabs();
  if (state.view === 'arena') renderDuel('arena');
  else if (state.view === 'replay') renderDuel('replay');
  else if (state.view === 'leaderboard') renderLeaderboard();
  else if (state.view === 'compare') renderCompare();
  else renderDeveloper();
}
document.getElementById('tabs').onclick = e => {
  const v = e.target.dataset && e.target.dataset.view;
  if (v) { stopTimer(); state.view = v; render(); }
};
render();
