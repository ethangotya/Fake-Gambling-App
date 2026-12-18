'use strict';
Steak.register({
  id: 'wheel', order: 8, name: 'Wheel', icon: '🛞', tagline: 'Spin for a multiplier', colors: ['#d9c25a', '#6b5a10'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Risk<select id="wh-risk"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
      <button class="btn btn-primary btn-big" id="wh-spin" data-primary>Spin</button>
      <div class="info">30 segments. Higher risk means more blanks — and bigger hits.</div>
    </div>
    <div class="stage wh-stage">
      <div class="rl-wheel-wrap"><canvas id="wh-canvas" width="420" height="420"></canvas><div class="rl-result" id="wh-result"></div></div>
      <div class="wh-legend" id="wh-legend"></div>
    </div>
  </div>`,

  init(root) {
    const { $, $$, takeBet, settle, spinWheel, drawWheel } = Steak;
    const RISK = {
      low: [[1.5, 14], [1.2, 7], [0, 9]],
      medium: [[0, 14], [1.5, 8], [1.7, 1], [2, 5], [3, 2]],
      high: [[0, 29], [29.7, 1]],
    };
    const COLORS = { 0: '#3d2d29', 1.2: '#8a8f98', 1.5: '#7ed957', 1.7: '#d9c25a', 2: '#ffb347', 3: '#c45cff', 29.7: '#e5484d' };
    const ctx = $('#wh-canvas', root).getContext('2d');
    const risk = $('#wh-risk', root), btn = $('#wh-spin', root), legend = $('#wh-legend', root), resultEl = $('#wh-result', root);
    const state = { angle: 0, raf: 0, dead: false };
    let segs = [], pending = null;

    // Deterministic shuffle so each risk level always has the same layout.
    function build(r) {
      const list = RISK[r].flatMap(([m, n]) => Array(n).fill(m));
      let seed = r.length * 9301 + 49297;
      const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      return list.map((m) => ({ m, color: COLORS[m], label: m ? String(m) : '', text: '#1a0f0b' }));
    }

    function setup() {
      segs = build(risk.value);
      state.angle = 0;
      drawWheel(ctx, segs, 0, { font: 11, inset: 22, hub: 0.35 });
      legend.innerHTML = RISK[risk.value].map(([m, n]) =>
        `<div class="wh-item" data-m="${m}" style="--c:${COLORS[m]}"><b>${m.toFixed(2)}×</b><small>${n}/30</small></div>`).join('');
      resultEl.className = 'rl-result';
    }

    btn.addEventListener('click', async () => {
      if (pending) return;
      const bet = takeBet();
      if (bet === null) return;
      const k = Math.floor(Math.random() * segs.length);
      const m = segs[k].m;
      pending = { bet, m };
      btn.disabled = risk.disabled = true;
      resultEl.className = 'rl-result';
      $$('.wh-item', legend).forEach((x) => x.classList.remove('active'));
      const done = await spinWheel(ctx, segs, state, k, { duration: 2800, turns: 4, opts: { font: 11, inset: 22, hub: 0.35 } });
      if (!done) return;
      pending = null;
      btn.disabled = risk.disabled = false;
      resultEl.textContent = m.toFixed(2) + '×';
      resultEl.className = 'rl-result show ' + (m >= 1 ? 'win' : 'lose');
      legend.querySelector(`[data-m="${m}"]`)?.classList.add('active');
      settle('Wheel', bet, m);
    });

    risk.addEventListener('change', setup);
    setup();
    return () => { state.dead = true; cancelAnimationFrame(state.raf); if (pending) settle('Wheel', pending.bet, pending.m, { quiet: true }); };
  },
});
