// Steak — shared engine: wallet, bets, sound, effects, router.
// Play money only. Nothing here touches real money.
'use strict';

window.Steak = (() => {
  const START = 1000;
  const EDGE = 0.99; // 1% house edge, for flavor
  const BONUS = 100;
  const BONUS_MS = 4 * 3600e3;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const round2 = (n) => Math.round(n * 100) / 100;
  const fmt = (n) => Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

  // ---------- Game registry ----------
  const games = [];
  function register(g) { games.push(g); games.sort((a, b) => a.order - b.order); }

  // ---------- Wallet ----------
  const readBalance = () => Number(localStorage.getItem('steak.balance') ?? START);
  let shown = readBalance();
  let balRaf = 0;
  const wallet = {
    get balance() { return readBalance(); },
    set balance(v) { localStorage.setItem('steak.balance', String(Math.max(0, round2(v)))); animateBalance(); },
  };

  function animateBalance() {
    const target = wallet.balance, from = shown, t0 = performance.now();
    cancelAnimationFrame(balRaf);
    if (target > from + 0.001) {
      const w = $('.wallet');
      w.classList.remove('pulse'); void w.offsetWidth; w.classList.add('pulse');
    }
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 450);
      shown = from + (target - from) * (1 - Math.pow(1 - p, 3));
      $('#balance').textContent = fmt(shown);
      if (p < 1) balRaf = requestAnimationFrame(step); else shown = target;
    };
    balRaf = requestAnimationFrame(step);
  }

  /** Validates and deducts a bet. With no amount, reads #bet. Returns the amount or null. */
  function takeBet(amount) {
    if (amount === undefined) amount = parseFloat($('#bet')?.value);
    amount = round2(amount);
    if (!(amount > 0)) { toast('Enter a valid bet amount'); return null; }
    if (amount > wallet.balance) { toast('Not enough balance — claim the bonus or hit Refill'); return null; }
    wallet.balance -= amount;
    sfx('click');
    return amount;
  }

  // ---------- Stats ----------
  const freshStats = () => ({ bets: 0, wagered: 0, profit: 0, wins: 0, best: 0, curve: [0] });
  let stats = load('steak.stats', freshStats());
  const saveStats = () => localStorage.setItem('steak.stats', JSON.stringify(stats));

  /** Pays out bet × mult, records it, and plays feedback. Returns the payout. */
  function settle(game, bet, mult, opts = {}) {
    mult = Math.max(0, mult);
    const payout = round2(bet * mult);
    if (payout > 0) wallet.balance += payout;
    const profit = round2(payout - bet);

    stats.bets++;
    stats.wagered = round2(stats.wagered + bet);
    stats.profit = round2(stats.profit + profit);
    if (profit > 0) { stats.wins++; stats.best = Math.max(stats.best, mult); }
    stats.curve.push(stats.profit);
    if (stats.curve.length > 300) stats.curve.shift();
    saveStats();

    const row = { game, player: 'You', bet, mult, profit };
    addRow($('#my-bets'), row, false);
    addRow($('#live-bets'), row, true, true);

    if (!opts.quiet) {
      if (profit > 0 && mult >= 10) { sfx('big'); bigWin(mult, profit); confetti(180); }
      else if (profit > 0 && mult >= 3) { sfx('big'); confetti(70); }
      else if (profit > 0) sfx('win');
      else if (profit < 0) sfx('lose');
    }
    return payout;
  }

  function addRow(tbody, b, withPlayer, mine = false) {
    const tr = document.createElement('tr');
    if (mine) tr.className = 'mine-row';
    tr.innerHTML = `<td>${b.game}</td>` + (withPlayer ? `<td>${b.player}</td>` : '') +
      `<td>${fmt(b.bet)}</td><td>${b.mult.toFixed(2)}×</td>` +
      `<td class="${b.profit >= 0 ? 'pos' : 'neg'}">${b.profit >= 0 ? '+' : ''}${fmt(b.profit)}</td>`;
    tbody.prepend(tr);
    while (tbody.children.length > 12) tbody.lastChild.remove();
  }

  // ---------- Simulated live feed (fake players, for atmosphere) ----------
  const NAMES = ['MediumRare', 'SirLoin', 'TBoneTony', 'RibeyeRita', 'FlankFrank', 'BrisketBoss', 'WagyuWendy',
    'PorterhousePete', 'GrillGremlin', 'SizzleQueen', 'Chuckster', 'FiletFiona', 'Marbled', 'SearSorcerer', 'BastedBen', 'Hidden'];
  function fakeBet() {
    if (games.length && !document.hidden) {
      const g = games[Math.floor(Math.random() * games.length)];
      const bet = round2([0.5, 1, 2, 5, 10, 20, 50, 100, 250][Math.floor(Math.random() * 9)] * (0.5 + Math.random()));
      const r = Math.random();
      const mult = r < 0.52 ? 0 : r < 0.85 ? round2(1.1 + Math.random() * 1.5) : r < 0.97 ? round2(2.5 + Math.random() * 8) : round2(10 + Math.random() * 90);
      addRow($('#live-bets'), { game: g.name, player: NAMES[Math.floor(Math.random() * NAMES.length)], bet, mult, profit: round2(bet * mult - bet) }, true);
    }
    setTimeout(fakeBet, 900 + Math.random() * 1800);
  }

  // ---------- Sound (synthesized, no files) ----------
  let ac = null;
  let muted = localStorage.getItem('steak.muted') === '1';
  let lastTick = 0;
  function sfx(type) {
    if (muted) return;
    try { ac ??= new AudioContext(); } catch { return; }
    if (ac.state === 'suspended') ac.resume();
    const now = ac.currentTime;
    if (type === 'tick') { if (performance.now() - lastTick < 45) return; lastTick = performance.now(); }
    const tone = (f, d, wave = 'sine', v = 0.08, delay = 0) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(f, now + delay);
      g.gain.setValueAtTime(v, now + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + d);
      o.connect(g).connect(ac.destination);
      o.start(now + delay);
      o.stop(now + delay + d + 0.02);
    };
    switch (type) {
      case 'click': tone(520, 0.05, 'square', 0.025); break;
      case 'tick': tone(1400, 0.025, 'square', 0.015); break;
      case 'card': tone(320, 0.05, 'triangle', 0.05); break;
      case 'gem': tone(880, 0.09, 'sine', 0.07); tone(1320, 0.08, 'sine', 0.04, 0.04); break;
      case 'win': tone(660, 0.12, 'triangle'); tone(880, 0.16, 'triangle', 0.08, 0.08); break;
      case 'big': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.09)); break;
      case 'lose': tone(200, 0.22, 'sawtooth', 0.035); break;
      case 'boom': tone(80, 0.45, 'sawtooth', 0.12); tone(55, 0.5, 'square', 0.06, 0.03); break;
    }
  }
  function renderMute() { $('#mute-btn').textContent = muted ? '🔇' : '🔊'; }

  // ---------- Effects ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  const fx = { parts: [], raf: 0 };
  function confetti(n = 80) {
    const c = $('#fx');
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#ff6b3d', '#ffb347', '#7ed957', '#c45cff', '#f4e9e4'];
    for (let i = 0; i < n; i++) {
      fx.parts.push({
        x: innerWidth / 2 + (Math.random() - 0.5) * 240, y: innerHeight * 0.35,
        vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 15 - 4,
        r: Math.random() * 6 + 4, c: colors[i % colors.length], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, life: 0,
      });
    }
    if (!fx.raf) fx.raf = requestAnimationFrame(stepFx);
  }
  function stepFx() {
    const c = $('#fx'), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    fx.parts = fx.parts.filter((p) => p.y < c.height + 20 && p.life < 260);
    for (const p of fx.parts) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    fx.raf = fx.parts.length ? requestAnimationFrame(stepFx) : 0;
  }

  let bigTimer;
  function bigWin(mult, profit) {
    const el = $('#bigwin');
    el.innerHTML = `<div><small>BIG WIN</small><b>${mult.toFixed(2)}×</b><span>+${fmt(profit)} SC</span></div>`;
    el.classList.add('show');
    clearTimeout(bigTimer);
    bigTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  // ---------- Shared UI pieces ----------
  const betField = () => `<label>Bet amount<div class="bet-row">
      <input type="number" id="bet" min="0.01" step="0.01" value="${localStorage.getItem('steak.lastBet') || '1.00'}" />
      <button class="btn btn-small" data-bet="half">½</button><button class="btn btn-small" data-bet="double">2×</button>
      <button class="btn btn-small" data-bet="max">Max</button></div></label>`;

  const autoField = () => `<label>Auto bet<div class="bet-row">
      <input type="number" id="auto-count" min="1" max="1000" value="10" title="Number of bets" />
      <button class="btn btn-small" id="auto-btn">Start auto</button></div></label>`;

  /** Wires the auto-bet control. playOnce returns false to stop (e.g. not enough balance). Returns a stop fn. */
  function bindAuto(root, playOnce, delay = 350) {
    const btn = $('#auto-btn', root), input = $('#auto-count', root);
    let timer = null, left = 0, original = 10;
    const stop = () => {
      clearTimeout(timer); timer = null;
      btn.textContent = 'Start auto'; btn.classList.remove('running');
      input.value = original; input.disabled = false;
    };
    const run = () => {
      if (left-- <= 0 || playOnce() === false) return stop();
      input.value = left;
      timer = setTimeout(run, delay);
    };
    btn.addEventListener('click', () => {
      if (timer) return stop();
      original = Math.max(1, parseInt(input.value) || 1);
      left = original;
      input.disabled = true;
      btn.textContent = 'Stop'; btn.classList.add('running');
      run();
    });
    return stop;
  }

  /** Draws a pie wheel whose segment i is centered at the top pointer when angle = -i * (2π / n). */
  function drawWheel(ctx, segs, angle, opts = {}) {
    const { width: W, height: H } = ctx.canvas;
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 14;
    const n = segs.length, a = (Math.PI * 2) / n;
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(cx, cy, R + 8, 0, Math.PI * 2); ctx.fillStyle = '#2d211e'; ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
    segs.forEach((s, i) => {
      const a0 = -Math.PI / 2 + i * a - a / 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a0 + a); ctx.closePath();
      ctx.fillStyle = s.color; ctx.fill();
      ctx.strokeStyle = '#17110f'; ctx.lineWidth = 1.5; ctx.stroke();
      if (s.label) {
        ctx.save(); ctx.rotate(a0 + a / 2 + Math.PI / 2);
        ctx.fillStyle = s.text || '#fff';
        ctx.font = `bold ${opts.font || 13}px system-ui`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s.label, 0, -R + (opts.inset || 20));
        ctx.restore();
      }
    });
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R * (opts.hub || 0.3), 0, Math.PI * 2); ctx.fillStyle = '#221917'; ctx.fill();
    ctx.strokeStyle = '#3d2d29'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(cx - 13, 2); ctx.lineTo(cx + 13, 2); ctx.lineTo(cx, 30); ctx.closePath(); ctx.fill();
  }

  /** Spins a wheel so segment k ends under the pointer. state = { angle, raf, dead }. */
  function spinWheel(ctx, segs, state, k, { duration = 3000, turns = 5, opts = {} } = {}) {
    const a = (Math.PI * 2) / segs.length, TAU = Math.PI * 2;
    const cur = state.angle;
    const target = -k * a + (Math.random() - 0.5) * a * 0.6;
    const end = cur + (((target - cur) % TAU) + TAU) % TAU + turns * TAU;
    return new Promise((resolve) => {
      const t0 = performance.now();
      let lastSeg = Math.floor(cur / a);
      const step = (now) => {
        if (state.dead) return resolve(false);
        const p = Math.min(1, (now - t0) / duration);
        state.angle = cur + (end - cur) * (1 - Math.pow(1 - p, 4));
        drawWheel(ctx, segs, state.angle, opts);
        const seg = Math.floor(state.angle / a + 0.5);
        if (seg !== lastSeg) { lastSeg = seg; sfx('tick'); }
        if (p < 1) state.raf = requestAnimationFrame(step); else resolve(true);
      };
      state.raf = requestAnimationFrame(step);
    });
  }

  // ---------- Daily-style bonus ----------
  function bonusLeft() { return Number(localStorage.getItem('steak.bonusAt') || 0) + BONUS_MS - Date.now(); }
  function claimBonus() {
    if (bonusLeft() > 0) return;
    localStorage.setItem('steak.bonusAt', String(Date.now()));
    wallet.balance += BONUS;
    sfx('big'); confetti(60);
    toast(`+${BONUS} SC bonus claimed!`);
    renderBonus();
  }
  function renderBonus() {
    const b = $('#bonus-btn');
    if (!b) return;
    const left = bonusLeft();
    if (left <= 0) { b.disabled = false; b.textContent = `🎁 Claim ${BONUS} SC bonus`; return; }
    const h = Math.floor(left / 3600e3), m = Math.floor((left % 3600e3) / 60e3), s = Math.floor((left % 60e3) / 1e3);
    b.disabled = true;
    b.textContent = `⏳ Next bonus in ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ---------- Stats modal ----------
  function renderStats() {
    const winRate = stats.bets ? ((stats.wins / stats.bets) * 100).toFixed(1) + '%' : '—';
    const tiles = [['Bets', stats.bets.toLocaleString()], ['Wagered', fmt(stats.wagered)], ['Profit', (stats.profit >= 0 ? '+' : '') + fmt(stats.profit)],
      ['Win rate', winRate], ['Best win', stats.best ? stats.best.toFixed(2) + '×' : '—'], ['Balance', fmt(wallet.balance)]];
    $('#stats-grid').innerHTML = tiles.map(([k, v]) =>
      `<div class="stat"><small>${k}</small><b class="${k === 'Profit' ? (stats.profit >= 0 ? 'pos' : 'neg') : ''}">${v}</b></div>`).join('');

    const c = $('#stats-canvas'), ctx = c.getContext('2d'), W = c.width, H = c.height, pts = stats.curve;
    ctx.clearRect(0, 0, W, H);
    const min = Math.min(0, ...pts), max = Math.max(0, ...pts), span = max - min || 1;
    const x = (i) => 10 + (i / Math.max(1, pts.length - 1)) * (W - 20);
    const y = (v) => H - 14 - ((v - min) / span) * (H - 28);
    ctx.strokeStyle = '#3d2d29'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(10, y(0)); ctx.lineTo(W - 10, y(0)); ctx.stroke(); ctx.setLineDash([]);
    const up = pts[pts.length - 1] >= 0;
    ctx.strokeStyle = up ? '#7ed957' : '#e5484d'; ctx.lineWidth = 2.5;
    ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v)))); ctx.stroke();
    ctx.lineTo(x(pts.length - 1), y(0)); ctx.lineTo(x(0), y(0));
    ctx.fillStyle = up ? 'rgba(126,217,87,.12)' : 'rgba(229,72,77,.12)'; ctx.fill();
    ctx.fillStyle = '#a8948d'; ctx.font = '12px system-ui'; ctx.fillText('Profit over your last ' + (pts.length - 1) + ' bets', 12, 16);
  }

  // ---------- Router ----------
  let cleanup = null;

  function renderLobby(view) {
    view.innerHTML = `
      <section class="hero">
        <div>
          <h1>Welcome to <span class="accent">Steak</span></h1>
          <p>Medium-rare odds, well-done fun. ${games.length} original games, and every chip is pretend — play as much as you like.</p>
          <div class="hero-actions">
            <button class="btn btn-primary" data-nav="${games[0].id}">Start playing</button>
            <button class="btn btn-ghost" id="bonus-btn"></button>
          </div>
        </div>
        <div class="hero-art">🥩</div>
      </section>
      <div class="lobby-bar">
        <h2>Steak Originals</h2>
        <input type="search" id="game-search" placeholder="🔍  Search games…" />
      </div>
      <div class="game-grid">
        ${games.map((g) => `<button class="game-card" data-nav="${g.id}" data-name="${g.name.toLowerCase()} ${g.tagline.toLowerCase()}"
            style="--c1:${g.colors[0]};--c2:${g.colors[1]}"><span>${g.icon}</span><b>${g.name}</b><small>${g.tagline}</small></button>`).join('')}
      </div>
      <p class="empty hidden" id="no-games">No games match that search.</p>`;
    $('#bonus-btn', view).addEventListener('click', claimBonus);
    renderBonus();
    $('#game-search', view).addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      let shownCount = 0;
      $$('.game-card', view).forEach((c) => { const ok = c.dataset.name.includes(q); c.classList.toggle('hidden', !ok); shownCount += ok; });
      $('#no-games', view).classList.toggle('hidden', shownCount > 0);
    });
  }

  function navigate(name) {
    if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
    const view = $('#view');
    const g = games.find((x) => x.id === name);
    if (!g) {
      name = 'lobby';
      renderLobby(view);
    } else {
      view.innerHTML = `<div class="game-title"><span class="gt-icon">${g.icon}</span><div><h2>${g.name}</h2><small>${g.tagline}</small></div>
        <span class="hint">${g.hint || 'Press <kbd>Space</kbd> to play'}</span></div>` + g.html();
      cleanup = g.init(view) || null;
    }
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
    $('.nav-item.active')?.scrollIntoView({ block: 'nearest' });
    if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
    window.scrollTo(0, 0);
  }

  // ---------- Global wiring ----------
  function boot() {
    $('#nav-games').innerHTML = `<button class="nav-item" data-nav="lobby"><span class="nav-icon">🏠</span>Lobby</button>` +
      games.map((g) => `<button class="nav-item" data-nav="${g.id}"><span class="nav-icon">${g.icon}</span>${g.name}</button>`).join('');

    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { sfx('click'); return navigate(nav.dataset.nav); }
      const b = e.target.closest('[data-bet]');
      if (b) {
        const input = $('#bet');
        const v = parseFloat(input.value) || 0;
        const next = b.dataset.bet === 'half' ? Math.max(0.01, v / 2) : b.dataset.bet === 'double' ? Math.min(wallet.balance, v * 2) : wallet.balance;
        input.value = Math.max(0.01, next).toFixed(2);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const tab = e.target.closest('[data-tab]');
      if (tab) {
        $$('.tab').forEach((t) => t.classList.toggle('active', t === tab));
        $$('.tab-body').forEach((t) => t.classList.toggle('hidden', t.dataset.body !== tab.dataset.tab));
      }
      if (e.target.closest('[data-close]') || e.target.classList.contains('modal')) $('#stats-modal').classList.remove('show');
    });

    document.addEventListener('input', (e) => { if (e.target.id === 'bet') localStorage.setItem('steak.lastBet', e.target.value); });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') $('#stats-modal').classList.remove('show');
      if (e.code !== 'Space' || e.target.closest?.('input, select, textarea, button')) return;
      const b = $('#view [data-primary]');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    });

    $('#refill').addEventListener('click', () => { wallet.balance = START; toast(`Balance reset to ${fmt(START)} SC`); });
    $('#mute-btn').addEventListener('click', () => { muted = !muted; localStorage.setItem('steak.muted', muted ? '1' : '0'); renderMute(); });
    $('#stats-btn').addEventListener('click', () => { renderStats(); $('#stats-modal').classList.add('show'); });
    $('#stats-reset').addEventListener('click', () => { stats = freshStats(); saveStats(); renderStats(); toast('Stats reset'); });
    addEventListener('hashchange', () => navigate(location.hash.slice(1)));
    setInterval(renderBonus, 1000);

    $('#balance').textContent = fmt(shown);
    renderMute();
    navigate(location.hash.slice(1) || 'lobby');
    for (let i = 0; i < 8; i++) setTimeout(fakeBet, i * 60);
  }
  document.addEventListener('DOMContentLoaded', boot);

  return { EDGE, $, $$, round2, fmt, sleep, register, wallet, takeBet, settle, toast, sfx, confetti,
    betField, autoField, bindAuto, drawWheel, spinWheel };
})();
