'use strict';
Steak.register({
  id: 'mines', order: 3, name: 'Mines', icon: '💣', tagline: 'Find steaks, dodge bombs', colors: ['#3fa66a', '#134a2b'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Mines<select id="mines-count"></select></label>
      <div class="info" id="mines-info"></div>
      <button class="btn btn-primary btn-big" id="mines-action" data-primary>Bet</button>
      <button class="btn" id="mines-random" disabled>🎯 Pick random tile</button>
    </div>
    <div class="stage">
      <div class="mines-grid" id="mines-grid"></div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, sfx, toast } = Steak;
    const grid = $('#mines-grid', root), select = $('#mines-count', root), btn = $('#mines-action', root);
    const info = $('#mines-info', root), randomBtn = $('#mines-random', root);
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
      if (!round) {
        info.innerHTML = `First tile pays <b>${multFor(Number(select.value), 1).toFixed(2)}×</b>`;
        randomBtn.disabled = true;
        return;
      }
      const cur = multFor(round.mines, round.picks), next = multFor(round.mines, round.picks + 1);
      info.innerHTML = `Current <b>${cur.toFixed(2)}×</b> · Next tile <b>${next.toFixed(2)}×</b> · ${25 - round.mines - round.picks} steaks left`;
      btn.textContent = round.picks ? `Cash out ${fmt(round.bet * cur)}` : 'Pick a tile';
      btn.disabled = round.picks === 0;
      randomBtn.disabled = false;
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
        tile.classList.add('mine', 'shake');
        sfx('boom');
        reveal(i);
        settle('Mines', round.bet, 0, { quiet: true });
        toast('Boom! You hit a mine.');
        return end();
      }
      tile.textContent = '🥩';
      tile.classList.add('gem', 'pop');
      tile.disabled = true;
      sfx('gem');
      round.picks++;
      if (round.picks === 25 - round.mines) return cashOut();
      updateInfo();
    }

    function cashOut() {
      const mult = multFor(round.mines, round.picks);
      reveal(-1);
      settle('Mines', round.bet, mult);
      toast(`Cashed out ${fmt(round.bet * mult)} SC at ${mult.toFixed(2)}×`);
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

    randomBtn.addEventListener('click', () => {
      if (!round) return;
      const open = [...grid.children].map((t, i) => [t, i]).filter(([t]) => !t.textContent);
      const [t, i] = open[Math.floor(Math.random() * open.length)];
      pick(i, t);
    });

    select.addEventListener('change', updateInfo);
    drawGrid();
    updateInfo();
    // Leaving mid-round cashes out what you have (or refunds if no tiles picked).
    return () => { if (round) settle('Mines', round.bet, multFor(round.mines, round.picks), { quiet: true }); };
  },
});
