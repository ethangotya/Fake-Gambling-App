'use strict';
Steak.rules.slots = (() => {
  // p = chance of the symbol in any cell; pay = three in a row, as a multiple of the line bet.
  const SYMBOLS = [
    { s: '🥩', p: 0.08, pay: 300 }, { s: '🔥', p: 0.12, pay: 80 }, { s: '🌽', p: 0.16, pay: 35 },
    { s: '🍺', p: 0.19, pay: 20 }, { s: '🧂', p: 0.22, pay: 12 }, { s: '🍄', p: 0.23, pay: 10 },
  ];
  const TWO_STEAKS = 25; // first two cells of a line are steaks, third is not
  const LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]]; // row used on each reel
  function pick() {
    let x = Math.random();
    for (const y of SYMBOLS) if ((x -= y.p) < 0) return y.s;
    return SYMBOLS[SYMBOLS.length - 1].s;
  }
  const spin = () => [0, 1, 2].map(() => [pick(), pick(), pick()]); // reels[col][row]
  /** Returns the total multiplier on the whole bet, and the winning cells. */
  function score(reels) {
    let total = 0;
    const cells = [];
    for (const line of LINES) {
      const [a, b, c] = line.map((row, col) => reels[col][row]);
      if (a === b && b === c) {
        total += SYMBOLS.find((y) => y.s === a).pay;
        line.forEach((row, col) => cells.push([col, row]));
      } else if (a === '🥩' && b === '🥩') {
        total += TWO_STEAKS;
        cells.push([0, line[0]], [1, line[1]]);
      }
    }
    return { mult: total / LINES.length, cells };
  }
  return { SYMBOLS, TWO_STEAKS, LINES, spin, score, pick };
})();

Steak.register({
  id: 'slots', order: 11, name: 'Sizzle Slots', icon: '🎰', tagline: 'Five lines off the grill', colors: ['#e8433a', '#5a1230'],
  html: () => {
    const { SYMBOLS, TWO_STEAKS, LINES } = Steak.rules.slots;
    const x = (n) => (n / LINES.length).toFixed(n % LINES.length ? 1 : 0) + '×';
    return `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="sl-spin" data-primary>Spin</button>
      ${Steak.autoField()}
      <div class="info">Your bet covers five lines: three rows and both diagonals. Wins on several lines add up.</div>
    </div>
    <div class="stage sl-stage">
      <div class="sl-machine" id="sl-machine">${'<div class="sl-reel"><div class="sl-strip"></div></div>'.repeat(3)}</div>
      <div class="bj-msg" id="sl-msg" role="status">Spin to play</div>
      <div class="sl-pays">
        ${SYMBOLS.map((y) => `<div><span>${y.s}${y.s}${y.s}</span><b>${x(y.pay)}</b></div>`).join('')}
        <div><span>🥩🥩 first</span><b>${x(TWO_STEAKS)}</b></div>
      </div>
    </div>
  </div>`;
  },

  init(root) {
    const { $, $$, fmt, takeBet, settle, sleep, sfx, bindAuto } = Steak;
    const { spin, score, pick } = Steak.rules.slots;
    const strips = $$('.sl-strip', root), btn = $('#sl-spin', root), msg = $('#sl-msg', root);
    let alive = true, pending = null, reels = spin();

    const cell = (s) => `<div class="sl-cell">${s}</div>`;
    const show = (col) => {
      strips[col].style.transition = 'none';
      strips[col].style.transform = 'none';
      strips[col].innerHTML = reels[col].map(cell).join('');
    };

    async function play() {
      if (pending) return true;
      const bet = takeBet();
      if (bet === null) return false;
      btn.disabled = true;
      const old = reels;
      reels = spin();
      const { mult, cells } = score(reels);
      pending = { bet, mult };
      msg.textContent = ''; msg.className = 'bj-msg';
      await Promise.all(strips.map(async (strip, col) => {
        // New symbols sit above the old ones; the strip slides down to bring them in.
        const filler = Array.from({ length: 10 + col * 5 }, pick);
        strip.innerHTML = [...reels[col], ...filler, ...old[col]].map(cell).join('');
        const h = strip.firstChild.offsetHeight, ms = 700 + col * 300;
        strip.style.transition = 'none';
        strip.style.transform = `translateY(${-h * (filler.length + 3)}px)`;
        void strip.offsetHeight;
        strip.style.transition = `transform ${ms}ms cubic-bezier(.15,.6,.25,1.04)`;
        strip.style.transform = 'translateY(0)';
        await sleep(ms);
        if (!alive) return;
        show(col);
        sfx('card');
      }));
      if (!alive) return false;
      pending = null;
      cells.forEach(([col, row]) => strips[col].children[row].classList.add('win'));
      settle('Sizzle Slots', bet, mult);
      msg.textContent = mult ? `${mult.toFixed(2)}× — ${fmt(bet * mult)} SC` : 'No win';
      msg.className = 'bj-msg' + (mult >= 1 ? ' show win' : '');
      btn.disabled = false;
      return true;
    }

    [0, 1, 2].forEach(show);
    btn.addEventListener('click', play);
    const stopAuto = bindAuto(root, () => {
      if (!pending && !(parseFloat($('#bet', root).value) <= Steak.wallet.balance)) { takeBet(); return false; }
      play();
      return true;
    }, 1900);
    return () => { alive = false; stopAuto(); if (pending) settle('Sizzle Slots', pending.bet, pending.mult, { quiet: true }); };
  },
});
