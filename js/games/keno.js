'use strict';
Steak.register({
  id: 'keno', order: 9, name: 'Keno', icon: '🔢', tagline: 'Pick up to 10 numbers', colors: ['#ff4f8b', '#6b0f33'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="keno-play" data-primary>Bet</button>
      <div class="bj-actions">
        <button class="btn" id="keno-random">🎲 Auto pick</button>
        <button class="btn" id="keno-clear">Clear</button>
      </div>
      <div class="info" id="keno-info">Pick 1–10 numbers. 10 are drawn.</div>
      ${Steak.autoField()}
    </div>
    <div class="stage keno-stage">
      <div class="keno-grid" id="keno-grid"></div>
      <div class="keno-pay" id="keno-pay"></div>
    </div>
  </div>`,

  init(root) {
    const { $, $$, EDGE, takeBet, settle, sleep, sfx, toast, bindAuto } = Steak;
    const N = 40, DRAW = 10, MAX = 10;
    const grid = $('#keno-grid', root), payEl = $('#keno-pay', root), btn = $('#keno-play', root);
    const picks = new Set();
    let busy = false, alive = true, pending = null;

    const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
    // Payout table for k picks, scaled so expected return equals EDGE.
    function table(k) {
      if (!k) return [];
      const minHit = Math.max(1, Math.ceil(k * 0.4));
      const raw = [];
      let ev = 0;
      for (let h = 0; h <= k; h++) {
        const r = h < minHit ? 0 : Math.pow(2.6, h - minHit + 1) - (h === minHit ? 1.6 : 0);
        raw.push(r);
        ev += ((C(k, h) * C(N - k, DRAW - h)) / C(N, DRAW)) * r;
      }
      return raw.map((r) => Math.round(((r * EDGE) / ev) * 100) / 100);
    }

    function renderPay(hits = -1) {
      const t = table(picks.size);
      payEl.innerHTML = t.length
        ? t.map((m, h) => `<div class="kp${h === hits ? ' active' : ''}${m ? '' : ' zero'}"><b>${m ? m.toFixed(2) + '×' : '—'}</b><small>${h} hit${h === 1 ? '' : 's'}</small></div>`).join('')
        : '<div class="kp zero"><small>Select numbers to see payouts</small></div>';
      $('#keno-info', root).textContent = `${picks.size}/${MAX} picked · 10 numbers are drawn`;
    }

    function clearDraw() { $$('.kt', grid).forEach((t) => t.classList.remove('hit', 'miss')); }

    for (let i = 1; i <= N; i++) {
      const t = document.createElement('button');
      t.className = 'kt';
      t.textContent = i;
      t.addEventListener('click', () => {
        if (busy) return;
        clearDraw();
        if (picks.has(i)) picks.delete(i);
        else if (picks.size >= MAX) return toast('Maximum 10 picks');
        else picks.add(i);
        t.classList.toggle('picked', picks.has(i));
        sfx('click');
        renderPay();
      });
      grid.append(t);
    }
    const tileOf = (n) => grid.children[n - 1];

    function randomPick() {
      if (busy) return;
      clearDraw();
      const count = picks.size || MAX;
      picks.clear();
      while (picks.size < count) picks.add(1 + Math.floor(Math.random() * N));
      $$('.kt', grid).forEach((t, i) => t.classList.toggle('picked', picks.has(i + 1)));
      renderPay();
    }

    async function play() {
      if (busy) return true;
      if (!picks.size) { toast('Pick at least one number'); return false; }
      const bet = takeBet();
      if (bet === null) return false;
      busy = true;
      btn.disabled = true;
      clearDraw();
      const pool = [...Array(N).keys()].map((i) => i + 1);
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const drawn = pool.slice(0, DRAW);
      const hits = drawn.filter((n) => picks.has(n)).length;
      const mult = table(picks.size)[hits];
      pending = { bet, mult };
      for (const n of drawn) {
        const hit = picks.has(n);
        tileOf(n).classList.add(hit ? 'hit' : 'miss');
        sfx(hit ? 'gem' : 'tick');
        await sleep(110);
        if (!alive) return false;
      }
      pending = null;
      renderPay(hits);
      settle('Keno', bet, mult);
      busy = false;
      btn.disabled = false;
      return true;
    }

    btn.addEventListener('click', play);
    $('#keno-random', root).addEventListener('click', randomPick);
    $('#keno-clear', root).addEventListener('click', () => { if (busy) return; picks.clear(); clearDraw(); $$('.kt', grid).forEach((t) => t.classList.remove('picked')); renderPay(); });
    renderPay();
    const stopAuto = bindAuto(root, () => { if (!picks.size) { toast('Pick numbers first'); return false; } play(); return true; }, 1500);
    return () => { alive = false; stopAuto(); if (pending) settle('Keno', pending.bet, pending.mult, { quiet: true }); };
  },
});
