'use strict';
/** Win chance for each call, given the current rank (A = 1 … K = 13). Ties win, except at the ends where they'd make a call a sure thing. */
Steak.rules.hilo = (r) => ({
  hi: { p: r === 1 ? 12 / 13 : (14 - r) / 13, label: r === 1 ? 'Higher' : r === 13 ? 'Same' : 'Higher or same', wins: (n) => (r === 1 ? n > 1 : n >= r) },
  lo: { p: r === 13 ? 12 / 13 : r / 13, label: r === 13 ? 'Lower' : r === 1 ? 'Same' : 'Lower or same', wins: (n) => (r === 13 ? n < 13 : n <= r) },
});

Steak.register({
  id: 'hilo', order: 12, name: 'Hi-Lo', icon: '↕️', tagline: 'Will the next card beat this one?', colors: ['#19a7b8', '#0b3d52'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="hl-action" data-primary>Bet</button>
      <button class="btn" id="hl-hi" disabled>▲ Higher</button>
      <button class="btn" id="hl-lo" disabled>▼ Lower</button>
      <button class="btn" id="hl-skip">Skip card</button>
      <div class="info">Ace is low, King is high. Riskier calls pay more. Cash out any time after a correct call.</div>
    </div>
    <div class="stage hl-stage">
      <div class="cards hl-card" id="hl-card"></div>
      <div class="cf-mult" id="hl-mult">1.00×</div>
      <div class="bj-msg" id="hl-msg" role="status">Place a bet, then make the call</div>
      <div class="hl-trail" id="hl-trail"></div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, sfx, cards } = Steak;
    const btn = $('#hl-action', root), hi = $('#hl-hi', root), lo = $('#hl-lo', root);
    const multEl = $('#hl-mult', root), msg = $('#hl-msg', root), trail = $('#hl-trail', root);
    let cur = cards.random(), round = null;

    function say(t, cls = '') { msg.textContent = t; msg.className = 'bj-msg ' + (cls && 'show ' + cls); }
    function show(c, mark = '') {
      cur = c;
      $('#hl-card', root).replaceChildren(cards.el(c));
      const t = document.createElement('span');
      t.className = `hl-mini ${mark}` + (c.s === '♥' || c.s === '♦' ? ' red' : '');
      t.textContent = c.r + c.s;
      trail.append(t);
      while (trail.children.length > 12) trail.firstChild.remove();
      sfx('card');
    }
    function ui() {
      const o = Steak.rules.hilo(cards.rank(cur));
      hi.textContent = `▲ ${o.hi.label} · ${(EDGE / o.hi.p).toFixed(2)}×`;
      lo.textContent = `▼ ${o.lo.label} · ${(EDGE / o.lo.p).toFixed(2)}×`;
      hi.disabled = lo.disabled = !round;
      btn.className = 'btn btn-big ' + (round ? 'btn-cash' : 'btn-primary');
      btn.disabled = !!round && round.streak === 0;
      btn.textContent = !round ? 'Bet' : round.streak ? `Cash out ${fmt(round.bet * round.mult)}` : 'Make a call';
      if (round) multEl.textContent = round.mult.toFixed(2) + '×';
    }
    function call(side) {
      if (!round) return;
      const o = Steak.rules.hilo(cards.rank(cur))[side];
      const c = cards.random();
      const win = o.wins(cards.rank(c));
      show(c, win ? 'ok' : 'bad');
      if (win) {
        round.mult *= EDGE / o.p;
        round.streak++;
        say(`Correct — ${round.streak} in a row`, 'win');
        sfx('gem');
      } else {
        settle('Hi-Lo', round.bet, 0);
        multEl.textContent = '0.00×';
        say(`${c.r}${c.s} — wrong call`, 'lose');
        round = null;
      }
      ui();
    }

    btn.addEventListener('click', () => {
      if (round) {
        if (!round.streak) return;
        settle('Hi-Lo', round.bet, round.mult);
        say(`Cashed out at ${round.mult.toFixed(2)}×`, 'win');
        round = null;
        return ui();
      }
      const bet = takeBet();
      if (bet === null) return;
      round = { bet, mult: 1, streak: 0 };
      trail.replaceChildren();
      show(cur);
      say('Higher or lower?');
      ui();
    });
    hi.addEventListener('click', () => call('hi'));
    lo.addEventListener('click', () => call('lo'));
    $('#hl-skip', root).addEventListener('click', () => { show(cards.random()); ui(); });
    show(cur);
    ui();
    return () => { if (round) settle('Hi-Lo', round.bet, round.mult, { quiet: true }); };
  },
});
