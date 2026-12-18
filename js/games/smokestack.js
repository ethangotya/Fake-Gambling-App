'use strict';
Steak.rules.smokestack = {
  ROWS: 8,
  LEVELS: { easy: { tiles: 4, safe: 3 }, medium: { tiles: 3, safe: 2 }, hard: { tiles: 2, safe: 1 }, inferno: { tiles: 3, safe: 1 } },
  mult: ({ tiles, safe }, rows) => (rows ? Steak.EDGE * Math.pow(tiles / safe, rows) : 1),
};

Steak.register({
  id: 'smokestack', order: 15, name: 'Smokestack', icon: '🏭', tagline: 'Climb the chimney, dodge the flames', colors: ['#7c8797', '#262c36'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Heat<select id="sm-level">
        <option value="easy">Easy — 3 of 4 safe</option><option value="medium" selected>Medium — 2 of 3 safe</option>
        <option value="hard">Hard — 1 of 2 safe</option><option value="inferno">Inferno — 1 of 3 safe</option>
      </select></label>
      <button class="btn btn-primary btn-big" id="sm-action" data-primary>Bet</button>
      <button class="btn" id="sm-random" disabled>🎯 Pick random vent</button>
      <div class="info">Start at the bottom and pick one vent per floor. Cash out on any floor, or reach the top for the full multiplier.</div>
    </div>
    <div class="stage"><div class="sm-tower" id="sm-tower"></div></div>
  </div>`,

  init(root) {
    const { $, fmt, takeBet, settle, sfx, toast } = Steak;
    const { ROWS, LEVELS, mult } = Steak.rules.smokestack;
    const tower = $('#sm-tower', root), level = $('#sm-level', root), btn = $('#sm-action', root), rnd = $('#sm-random', root);
    let g = null;

    function build() {
      const cfg = LEVELS[level.value];
      tower.replaceChildren();
      for (let r = 0; r < ROWS; r++) { // row 0 is drawn at the bottom by CSS
        const row = document.createElement('div');
        row.className = 'sm-row';
        row.innerHTML = `<small>${mult(cfg, r + 1).toFixed(2)}×</small>`;
        for (let i = 0; i < cfg.tiles; i++) {
          const b = document.createElement('button');
          b.className = 'sm-tile';
          b.disabled = true;
          b.setAttribute('aria-label', `Floor ${r + 1}, vent ${i + 1}`);
          b.addEventListener('click', () => pick(r, i));
          row.append(b);
        }
        tower.append(row);
      }
    }
    const tiles = (r) => [...tower.children[r].querySelectorAll('.sm-tile')];
    function ui() {
      [...tower.children].forEach((row, r) => {
        const on = !!g && r === g.row;
        row.classList.toggle('current', on);
        tiles(r).forEach((b) => (b.disabled = !on));
      });
      level.disabled = !!g;
      rnd.disabled = !g;
      btn.disabled = !!g && g.row === 0;
      btn.className = 'btn btn-big ' + (g ? 'btn-cash' : 'btn-primary');
      btn.textContent = !g ? 'Bet' : g.row ? `Cash out ${fmt(g.bet * mult(g.cfg, g.row))}` : 'Pick a vent';
    }
    function reveal() {
      for (let r = 0; r < ROWS; r++) tiles(r).forEach((b, i) => {
        if (b.textContent) return;
        b.textContent = g.safe[r].has(i) ? '🥩' : '🔥';
        b.classList.add('dim');
      });
    }
    function pick(r, i) {
      if (!g || r !== g.row) return;
      const b = tiles(r)[i];
      if (!g.safe[r].has(i)) {
        b.textContent = '🔥';
        b.classList.add('burn', 'shake');
        sfx('boom');
        reveal();
        settle('Smokestack', g.bet, 0, { quiet: true });
        toast(`Burned on floor ${r + 1}`);
        g = null;
        return ui();
      }
      b.textContent = '🥩';
      b.classList.add('safe', 'pop');
      sfx('gem');
      g.row++;
      if (g.row === ROWS) return cashOut();
      ui();
    }
    function cashOut() {
      const m = mult(g.cfg, g.row);
      reveal();
      settle('Smokestack', g.bet, m);
      toast(`Cashed out ${fmt(g.bet * m)} SC at ${m.toFixed(2)}×`);
      g = null;
      ui();
    }

    btn.addEventListener('click', () => {
      if (g) { if (g.row) cashOut(); return; }
      const bet = takeBet();
      if (bet === null) return;
      const cfg = LEVELS[level.value];
      const safe = Array.from({ length: ROWS }, () => {
        const s = new Set();
        while (s.size < cfg.safe) s.add(Math.floor(Math.random() * cfg.tiles));
        return s;
      });
      g = { bet, cfg, safe, row: 0 };
      build();
      ui();
    });
    rnd.addEventListener('click', () => { if (g) pick(g.row, Math.floor(Math.random() * g.cfg.tiles)); });
    level.addEventListener('change', () => { build(); ui(); });
    build();
    ui();
    return () => { if (g) settle('Smokestack', g.bet, mult(g.cfg, g.row), { quiet: true }); };
  },
});
