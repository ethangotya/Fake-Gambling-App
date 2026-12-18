// Steak — a play-money casino. No real money is involved anywhere.
'use strict';

const START_BALANCE = 1000;
const EDGE = 0.99; // 1% house edge, for flavor

// ---------- Wallet ----------
const wallet = {
  get balance() { return Number(localStorage.getItem('steak.balance') ?? START_BALANCE); },
  set balance(v) { localStorage.setItem('steak.balance', String(Math.max(0, round2(v)))); renderBalance(); },
};
const round2 = (n) => Math.round(n * 100) / 100;
const fmt = (n) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const $ = (sel, root = document) => root.querySelector(sel);

function renderBalance() { $('#balance').textContent = fmt(wallet.balance); }

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2000);
}

/** Reads and validates the bet input, deducting it from the balance. Returns the amount or null. */
function takeBet() {
  const amt = round2(parseFloat($('#bet').value));
  if (!(amt > 0)) { toast('Enter a valid bet amount'); return null; }
  if (amt > wallet.balance) { toast('Not enough balance — hit Refill'); return null; }
  wallet.balance -= amt;
  return amt;
}

function settle(game, bet, mult) {
  const payout = round2(bet * mult);
  if (payout > 0) wallet.balance += payout;
  const row = document.createElement('tr');
  const profit = payout - bet;
  row.innerHTML = `<td>${game}</td><td>${fmt(bet)}</td><td>${mult.toFixed(2)}×</td>` +
    `<td class="${profit >= 0 ? 'pos' : 'neg'}">${profit >= 0 ? '+' : ''}${fmt(profit)}</td>`;
  const tbody = $('#bets');
  tbody.prepend(row);
  while (tbody.children.length > 10) tbody.lastChild.remove();
}

$('#refill').addEventListener('click', () => {
  wallet.balance = START_BALANCE;
  toast(`Balance reset to ${fmt(START_BALANCE)} SC`);
});

// ---------- Router ----------
let cleanup = null;
const games = { lobby: () => null, dice: initDice, mines: initMines, plinko: initPlinko, crash: initCrash };

function navigate(name) {
  if (!games[name]) name = 'lobby';
  if (cleanup) { cleanup(); cleanup = null; }
  const view = $('#view');
  view.replaceChildren($(`#tpl-${name}`).content.cloneNode(true));
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  cleanup = games[name]() || null;
  if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
  window.scrollTo(0, 0);
}

document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) return navigate(nav.dataset.nav);
  const b = e.target.closest('[data-bet]');
  if (b) {
    const input = $('#bet');
    const v = parseFloat(input.value) || 0;
    input.value = (b.dataset.bet === 'half' ? Math.max(0.01, v / 2) : Math.min(wallet.balance, v * 2)).toFixed(2);
    input.dispatchEvent(new Event('input'));
  }
});

// ---------- Dice ----------
function initDice() {
  const slider = $('#dice-slider'), track = $('#dice-track'), marker = $('#dice-marker');
  const result = $('#dice-result'), btn = $('#dice-roll');

  function update() {
    const target = Number(slider.value);
    const chance = 100 - target;
    const mult = (EDGE * 100) / chance;
    track.style.background = `linear-gradient(90deg, var(--lose) ${target}%, var(--win) ${target}%)`;
    $('#dice-target').value = target.toFixed(2);
    $('#dice-chance').value = chance.toFixed(2) + '%';
    $('#dice-mult').value = mult.toFixed(4) + '×';
    const bet = parseFloat($('#bet').value) || 0;
    $('#dice-profit').value = fmt(bet * mult - bet);
    return { target, mult };
  }
  slider.addEventListener('input', update);
  $('#bet').addEventListener('input', update);
  update();

  btn.addEventListener('click', () => {
    const { target, mult } = update();
    const bet = takeBet();
    if (bet === null) return;
    const roll = Math.floor(Math.random() * 10001) / 100;
    const win = roll > target;
    result.textContent = roll.toFixed(2);
    result.className = 'dice-result ' + (win ? 'win' : 'lose');
    marker.textContent = roll.toFixed(2);
    marker.style.left = roll + '%';
    marker.classList.add('show');
    settle('Dice', bet, win ? mult : 0);
  });
}

// ---------- Mines ----------
function initMines() {
  const grid = $('#mines-grid'), select = $('#mines-count'), btn = $('#mines-action'), info = $('#mines-info');
  for (let i = 1; i <= 24; i++) select.add(new Option(i, i, false, i === 3));
  let round = null;

  const multFor = (mines, picks) => {
    let m = EDGE;
    for (let i = 0; i < picks; i++) m *= (25 - i) / (25 - mines - i);
    return picks === 0 ? 1 : m;
  };

  function drawGrid() {
    grid.replaceChildren();
    for (let i = 0; i < 25; i++) {
      const t = document.createElement('button');
      t.className = 'tile';
      t.disabled = !round;
      t.addEventListener('click', () => pick(i, t));
      grid.append(t);
    }
  }

  function updateInfo() {
    if (!round) { info.textContent = `Next tile: ${multFor(Number(select.value), 1).toFixed(2)}×`; return; }
    const cur = multFor(round.mines, round.picks);
    const next = multFor(round.mines, round.picks + 1);
    info.textContent = `Current: ${cur.toFixed(2)}× · Next tile: ${next.toFixed(2)}×`;
    btn.textContent = round.picks ? `Cash out ${fmt(round.bet * cur)}` : 'Pick a tile';
    btn.disabled = round.picks === 0;
  }

  function reveal(hitIndex) {
    [...grid.children].forEach((t, i) => {
      t.disabled = true;
      if (!t.textContent) {
        t.textContent = round.mineSet.has(i) ? '💣' : '🥩';
        t.classList.add(round.mineSet.has(i) ? 'mine' : 'gem', 'dim');
      }
      if (i === hitIndex) t.classList.remove('dim');
    });
  }

  function end() {
    round = null;
    btn.textContent = 'Bet';
    btn.className = 'btn btn-primary btn-big';
    btn.disabled = false;
    select.disabled = false;
    updateInfo();
  }

  function pick(i, tile) {
    if (!round || tile.textContent) return;
    if (round.mineSet.has(i)) {
      tile.textContent = '💣';
      tile.classList.add('mine');
      reveal(i);
      settle('Mines', round.bet, 0);
      toast('Boom! You hit a mine.');
      return end();
    }
    tile.textContent = '🥩';
    tile.classList.add('gem');
    tile.disabled = true;
    round.picks++;
    if (round.picks === 25 - round.mines) return cashOut();
    updateInfo();
  }

  function cashOut() {
    const mult = multFor(round.mines, round.picks);
    reveal(-1);
    settle('Mines', round.bet, mult);
    toast(`Cashed out ${fmt(round.bet * mult)} SC`);
    end();
  }

  btn.addEventListener('click', () => {
    if (round) return cashOut();
    const bet = takeBet();
    if (bet === null) return;
    const mines = Number(select.value);
    const cells = [...Array(25).keys()];
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    round = { bet, mines, picks: 0, mineSet: new Set(cells.slice(0, mines)) };
    select.disabled = true;
    btn.className = 'btn btn-cash btn-big';
    drawGrid();
    updateInfo();
  });

  select.addEventListener('change', updateInfo);
  drawGrid();
  updateInfo();
  // Leaving mid-round forfeits nothing extra: the bet was already taken, so refund it if no picks yet.
  return () => { if (round) settle('Mines', round.bet, round.picks ? multFor(round.mines, round.picks) : 1); };
}

// ---------- Plinko ----------
function initPlinko() {
  const ROWS = 12;
  const PAYOUTS = {
    low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
  };
  const canvas = $('#plinko-canvas'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, cx = W / 2;
  const sp = W / (ROWS + 4), top = 50, rowH = (H - 130) / ROWS;
  const risk = $('#plinko-risk');
  const balls = [];
  const flashes = new Map();
  let raf;

  const pegX = (r, offset) => cx + offset * sp;
  const rowY = (r) => top + r * rowH;

  function slotColor(m) {
    if (m >= 10) return '#e5484d';
    if (m >= 3) return '#ff6b3d';
    if (m >= 1.5) return '#ffb347';
    if (m >= 1) return '#d9c25a';
    return '#7ed957';
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f4e9e4';
    for (let r = 0; r < ROWS; r++) {
      const n = r + 3;
      for (let i = 0; i < n; i++) {
        ctx.beginPath();
        ctx.arc(pegX(r, i - (n - 1) / 2), rowY(r), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const pays = PAYOUTS[risk.value];
    const slotY = rowY(ROWS) - 6;
    pays.forEach((m, k) => {
      const x = cx + (k - ROWS / 2) * sp;
      const flash = flashes.get(k);
      const lift = flash && now - flash < 250 ? 6 : 0;
      ctx.fillStyle = slotColor(m);
      roundRect(x - sp / 2 + 2, slotY + lift, sp - 4, 30, 5);
      ctx.fillStyle = '#1a0f0b';
      ctx.font = `bold ${sp < 40 ? 10 : 12}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m + '×', x, slotY + 15 + lift);
    });

    for (let b = balls.length - 1; b >= 0; b--) {
      const ball = balls[b];
      const elapsed = now - ball.start;
      const seg = Math.min(Math.floor(elapsed / ball.dur), ROWS);
      const t = seg >= ROWS ? 1 : (elapsed % ball.dur) / ball.dur;
      const k0 = ball.ks[seg], k1 = ball.ks[Math.min(seg + 1, ROWS)];
      const x0 = cx + (k0 - seg / 2) * sp, y0 = rowY(seg) - 10;
      const x1 = cx + (k1 - (seg + 1) / 2) * sp, y1 = rowY(seg + 1) - 10;
      const x = seg >= ROWS ? x0 : x0 + (x1 - x0) * t;
      const y = seg >= ROWS ? y0 : y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * rowH * 0.45;
      ctx.fillStyle = '#ff6b3d';
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      if (seg >= ROWS) {
        const slot = ball.ks[ROWS];
        flashes.set(slot, now);
        settle('Plinko', ball.bet, ball.pays[slot]);
        balls.splice(b, 1);
      }
    }
    raf = requestAnimationFrame(draw);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  $('#plinko-drop').addEventListener('click', () => {
    const bet = takeBet();
    if (bet === null) return;
    const ks = [0];
    for (let r = 0; r < ROWS; r++) ks.push(ks[r] + (Math.random() < 0.5 ? 0 : 1));
    balls.push({ bet, ks, pays: PAYOUTS[risk.value], start: performance.now(), dur: 140 });
  });

  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    // Settle balls still in the air so no bet is lost by navigating away.
    for (const b of balls) settle('Plinko', b.bet, b.pays[b.ks[ROWS]]);
  };
}

// ---------- Crash ----------
function initCrash() {
  const canvas = $('#crash-canvas'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const multEl = $('#crash-mult'), btn = $('#crash-action'), auto = $('#crash-auto'), hist = $('#crash-history');
  const GROWTH = 0.1; // multiplier = e^(GROWTH * seconds)
  let round = null, raf;

  const crashPoint = () => Math.max(1, Math.floor((EDGE / (1 - Math.random())) * 100) / 100);

  function drawCurve(elapsed, color) {
    ctx.clearRect(0, 0, W, H);
    const maxT = Math.max(8, elapsed);
    const maxM = Math.max(2, Math.exp(GROWTH * maxT));
    const px = (t) => 40 + (t / maxT) * (W - 60);
    const py = (m) => H - 30 - ((m - 1) / (maxM - 1)) * (H - 60);
    ctx.strokeStyle = '#3d2d29';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(40, 10); ctx.lineTo(40, H - 30); ctx.lineTo(W - 10, H - 30); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let t = 0; t <= elapsed; t += maxT / 200) {
      const m = Math.exp(GROWTH * t);
      t === 0 ? ctx.moveTo(px(t), py(m)) : ctx.lineTo(px(t), py(m));
    }
    ctx.lineTo(px(elapsed), py(Math.exp(GROWTH * elapsed)));
    ctx.stroke();
    ctx.lineTo(px(elapsed), H - 30); ctx.lineTo(40, H - 30);
    ctx.fillStyle = color + '22';
    ctx.fill();
  }

  function addHistory(m) {
    const c = document.createElement('span');
    c.className = 'chip ' + (m >= 2 ? 'hi' : 'lo');
    c.textContent = m.toFixed(2) + '×';
    hist.prepend(c);
    while (hist.children.length > 12) hist.lastChild.remove();
  }

  function cashOut(m) {
    round.cashed = m;
    settle('Crash', round.bet, m);
    multEl.classList.add('cashed');
    toast(`Cashed out at ${m.toFixed(2)}× (+${fmt(round.bet * m - round.bet)})`);
    btn.disabled = true;
    btn.textContent = 'Cashed out';
  }

  function tick(now) {
    const elapsed = (now - round.start) / 1000;
    let m = Math.floor(Math.exp(GROWTH * elapsed) * 100) / 100;
    if (!round.cashed && round.auto && m >= round.auto && round.auto <= round.crash) cashOut(round.auto);
    if (m >= round.crash) {
      m = round.crash;
      drawCurve(Math.log(m) / GROWTH, '#e5484d');
      multEl.textContent = m.toFixed(2) + '×';
      multEl.className = 'crash-mult busted';
      if (!round.cashed) { settle('Crash', round.bet, 0); toast(`Crashed at ${m.toFixed(2)}×`); }
      addHistory(m);
      round = null;
      btn.disabled = false;
      btn.textContent = 'Bet';
      btn.className = 'btn btn-primary btn-big';
      return;
    }
    drawCurve(elapsed, round.cashed ? '#7ed957' : '#ffb347');
    multEl.textContent = m.toFixed(2) + '×';
    if (!round.cashed) btn.textContent = `Cash out ${fmt(round.bet * m)}`;
    round.current = m;
    raf = requestAnimationFrame(tick);
  }

  btn.addEventListener('click', () => {
    if (round) { if (!round.cashed) cashOut(round.current || 1); return; }
    const bet = takeBet();
    if (bet === null) return;
    const a = parseFloat(auto.value);
    round = { bet, crash: crashPoint(), auto: a >= 1.01 ? a : null, start: performance.now(), cashed: null, current: 1 };
    multEl.className = 'crash-mult';
    btn.className = 'btn btn-cash btn-big';
    raf = requestAnimationFrame(tick);
  });

  drawCurve(0, '#ffb347');
  return () => {
    cancelAnimationFrame(raf);
    // Leaving mid-round cashes out at the current multiplier.
    if (round && !round.cashed) settle('Crash', round.bet, round.current || 1);
  };
}

// ---------- Boot ----------
renderBalance();
navigate(location.hash.slice(1) || 'lobby');
window.addEventListener('hashchange', () => navigate(location.hash.slice(1)));
