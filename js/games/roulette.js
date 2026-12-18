'use strict';
Steak.register({
  id: 'roulette', order: 7, name: 'Roulette', icon: '🎡', tagline: 'Place your chips, spin the wheel', colors: ['#c8323a', '#4d0f13'],
  html: () => {
    const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    let cells = `<div class="rb green" data-k="n:0" style="grid-column:1;grid-row:1/4">0</div>`;
    for (let c = 0; c < 12; c++) {
      for (let r = 0; r < 3; r++) {
        const n = 3 * c + (3 - r);
        cells += `<div class="rb ${RED.has(n) ? 'red' : 'black'}" data-k="n:${n}" style="grid-column:${c + 2};grid-row:${r + 1}">${n}</div>`;
      }
    }
    [3, 2, 1].forEach((col, r) => { cells += `<div class="rb out" data-k="col:${col}" style="grid-column:14;grid-row:${r + 1}">2:1</div>`; });
    ['1st 12', '2nd 12', '3rd 12'].forEach((t, i) => { cells += `<div class="rb out" data-k="dz:${i + 1}" style="grid-column:${2 + i * 4}/span 4;grid-row:4">${t}</div>`; });
    [['low', '1–18'], ['even', 'Even'], ['red', '<i class="dot red"></i>'], ['black', '<i class="dot black"></i>'], ['odd', 'Odd'], ['high', '19–36']]
      .forEach(([k, t], i) => { cells += `<div class="rb out" data-k="${k}" style="grid-column:${2 + i * 2}/span 2;grid-row:5">${t}</div>`; });

    return `<div class="game">
      <div class="controls">
        <label>Chip value</label>
        <div class="chip-picker" id="rl-chips">
          ${[1, 5, 10, 25, 100].map((v, i) => `<button class="pchip c${i}${i === 0 ? ' active' : ''}" data-chip="${v}">${v}</button>`).join('')}
        </div>
        <label>Total bet<input type="text" id="rl-total" readonly value="0.00" /></label>
        <button class="btn btn-primary btn-big" id="rl-spin" data-primary>Spin</button>
        <div class="bj-actions">
          <button class="btn" id="rl-undo">↶ Undo</button>
          <button class="btn" id="rl-double">2× chips</button>
          <button class="btn" id="rl-clear">Clear</button>
        </div>
        <div class="info">Click the board to place chips. Numbers pay 36×, dozens/columns 3×, outside bets 2×.</div>
        <div class="history" id="rl-history"></div>
      </div>
      <div class="stage rl-stage">
        <div class="rl-wheel-wrap"><canvas id="rl-wheel" width="300" height="300"></canvas><div class="rl-result" id="rl-result"></div></div>
        <div class="rl-board" id="rl-board">${cells}</div>
      </div>
    </div>`;
  },

  init(root) {
    const { $, $$, fmt, round2, takeBet, settle, spinWheel, drawWheel, toast, sfx, wallet } = Steak;
    const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
    const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const color = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');
    const segs = ORDER.map((n) => ({ label: String(n), color: n === 0 ? '#1f8a4c' : RED.has(n) ? '#c8323a' : '#2a2120' }));
    const wheelOpts = { font: 10, inset: 14, hub: 0.55 };
    const ctx = $('#rl-wheel', root).getContext('2d');
    const state = { angle: 0, raf: 0, dead: false };
    const board = $('#rl-board', root), resultEl = $('#rl-result', root), hist = $('#rl-history', root);
    let chip = 1, bets = {}, undo = [], spinning = false, pending = null;

    const wins = (k, n) => {
      const [t, v] = k.split(':');
      switch (t) {
        case 'n': return Number(v) === n;
        case 'red': return color(n) === 'red';
        case 'black': return color(n) === 'black';
        case 'odd': return n > 0 && n % 2 === 1;
        case 'even': return n > 0 && n % 2 === 0;
        case 'low': return n >= 1 && n <= 18;
        case 'high': return n >= 19;
        case 'dz': return n > 0 && Math.ceil(n / 12) === Number(v);
        case 'col': return n > 0 && ((n - 1) % 3) + 1 === Number(v);
      }
      return false;
    };
    const pays = (k) => (k.startsWith('n:') ? 36 : k.startsWith('dz') || k.startsWith('col') ? 3 : 2);
    const totalBet = () => round2(Object.values(bets).reduce((a, b) => a + b, 0));

    function renderChips() {
      $$('.rb', board).forEach((c) => {
        const amt = bets[c.dataset.k];
        let m = c.querySelector('.chipmark');
        if (amt) {
          if (!m) { m = document.createElement('span'); m.className = 'chipmark'; c.append(m); }
          m.textContent = amt >= 1000 ? (amt / 1000).toFixed(1) + 'k' : amt;
        } else if (m) m.remove();
      });
      $('#rl-total', root).value = fmt(totalBet());
    }

    board.addEventListener('click', (e) => {
      const cell = e.target.closest('.rb');
      if (!cell || spinning) return;
      if (totalBet() + chip > wallet.balance) return toast('Not enough balance for that chip');
      bets[cell.dataset.k] = round2((bets[cell.dataset.k] || 0) + chip);
      undo.push([cell.dataset.k, chip]);
      sfx('click');
      renderChips();
    });
    board.addEventListener('mouseover', (e) => {
      const cell = e.target.closest('.rb');
      $$('.rb.cover', board).forEach((c) => c.classList.remove('cover'));
      if (!cell || cell.dataset.k.startsWith('n:')) return;
      $$('.rb', board).forEach((c) => { if (c.dataset.k.startsWith('n:') && wins(cell.dataset.k, Number(c.dataset.k.slice(2)))) c.classList.add('cover'); });
    });
    board.addEventListener('mouseleave', () => $$('.rb.cover', board).forEach((c) => c.classList.remove('cover')));

    $('#rl-chips', root).addEventListener('click', (e) => {
      const b = e.target.closest('[data-chip]');
      if (!b) return;
      chip = Number(b.dataset.chip);
      $$('.pchip', root).forEach((x) => x.classList.toggle('active', x === b));
    });
    $('#rl-undo', root).addEventListener('click', () => {
      if (spinning || !undo.length) return;
      const [k, v] = undo.pop();
      bets[k] = round2(bets[k] - v);
      if (bets[k] <= 0) delete bets[k];
      renderChips();
    });
    $('#rl-clear', root).addEventListener('click', () => { if (!spinning) { bets = {}; undo = []; renderChips(); } });
    $('#rl-double', root).addEventListener('click', () => {
      if (spinning) return;
      if (totalBet() * 2 > wallet.balance) return toast('Not enough balance to double');
      for (const k in bets) { undo.push([k, bets[k]]); bets[k] = round2(bets[k] * 2); }
      renderChips();
    });

    $('#rl-spin', root).addEventListener('click', async () => {
      if (spinning) return;
      const total = totalBet();
      if (!total) return toast('Place chips on the board first');
      if (takeBet(total) === null) return;
      spinning = true;
      $('#rl-spin', root).disabled = true;
      $$('.rb.hit', board).forEach((c) => c.classList.remove('hit'));
      resultEl.className = 'rl-result';
      resultEl.textContent = '';
      const n = ORDER[Math.floor(Math.random() * 37)];
      const payout = Object.entries(bets).reduce((sum, [k, v]) => sum + (wins(k, n) ? v * pays(k) : 0), 0);
      pending = { total, mult: payout / total };
      const done = await spinWheel(ctx, segs, state, ORDER.indexOf(n), { duration: 3600, turns: 4, opts: wheelOpts });
      if (!done) return;
      pending = null;
      spinning = false;
      $('#rl-spin', root).disabled = false;
      resultEl.textContent = n;
      resultEl.className = `rl-result show ${color(n)}`;
      $$('.rb', board).forEach((c) => { if (wins(c.dataset.k, n) && bets[c.dataset.k]) c.classList.add('hit'); });
      board.querySelector(`[data-k="n:${n}"]`).classList.add('hit');
      const h = document.createElement('span');
      h.className = `chip num ${color(n)}`;
      h.textContent = n;
      hist.prepend(h);
      while (hist.children.length > 14) hist.lastChild.remove();
      settle('Roulette', total, payout / total);
      if (payout > 0) toast(`${n} ${color(n)} — you won ${fmt(payout)} SC`);
    });

    drawWheel(ctx, segs, 0, wheelOpts);
    return () => {
      state.dead = true;
      cancelAnimationFrame(state.raf);
      if (pending) settle('Roulette', pending.total, pending.mult, { quiet: true });
    };
  },
});
