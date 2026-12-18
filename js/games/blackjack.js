'use strict';
Steak.register({
  id: 'blackjack', order: 6, name: 'Blackjack', icon: '🃏', tagline: 'Beat the grill master to 21', colors: ['#2f9d6b', '#0f3324'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="bj-deal" data-primary>Deal</button>
      <div class="bj-actions">
        <button class="btn" id="bj-hit" disabled>Hit <kbd>H</kbd></button>
        <button class="btn" id="bj-stand" disabled>Stand <kbd>S</kbd></button>
        <button class="btn" id="bj-double" disabled>Double <kbd>D</kbd></button>
      </div>
      <div class="info">Blackjack pays 3:2 · Dealer stands on all 17s · Double on your first two cards.</div>
    </div>
    <div class="stage bj-stage">
      <div class="bj-hand">
        <div class="bj-label">Dealer <span class="bj-total" id="bj-dtotal"></span></div>
        <div class="cards" id="bj-dealer"></div>
      </div>
      <div class="bj-msg" id="bj-msg">Place a bet and deal</div>
      <div class="bj-hand">
        <div class="cards" id="bj-player"></div>
        <div class="bj-label">You <span class="bj-total" id="bj-ptotal"></span></div>
      </div>
    </div>
  </div>`,

  init(root) {
    const { $, takeBet, settle, sleep, sfx, wallet } = Steak;
    const SUITS = ['♠', '♥', '♦', '♣'];
    const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const el = {
      deal: $('#bj-deal', root), hit: $('#bj-hit', root), stand: $('#bj-stand', root), dbl: $('#bj-double', root),
      d: $('#bj-dealer', root), p: $('#bj-player', root), msg: $('#bj-msg', root), dt: $('#bj-dtotal', root), pt: $('#bj-ptotal', root),
    };
    let g = null, alive = true;

    const draw = () => ({ r: RANKS[Math.floor(Math.random() * 13)], s: SUITS[Math.floor(Math.random() * 4)] });
    const cardVal = (c) => (c.r === 'A' ? 11 : ['J', 'Q', 'K'].includes(c.r) ? 10 : Number(c.r));
    function total(hand) {
      let t = 0, aces = 0;
      for (const c of hand) { t += cardVal(c); if (c.r === 'A') aces++; }
      while (t > 21 && aces) { t -= 10; aces--; }
      return { t, soft: aces > 0 && t <= 21 };
    }
    const label = (hand) => { const { t, soft } = total(hand); return soft && t < 21 ? `${t - 10}/${t}` : String(t); };

    function cardEl(c, hidden) {
      const d = document.createElement('div');
      d.className = 'card deal-in' + (hidden ? ' back' : '') + (c.s === '♥' || c.s === '♦' ? ' red' : '');
      if (!hidden) d.innerHTML = `<span>${c.r}</span><b>${c.s}</b><span class="flip">${c.r}</span>`;
      return d;
    }

    function setActions(on) {
      el.hit.disabled = el.stand.disabled = !on;
      el.dbl.disabled = !on || g.player.length !== 2 || wallet.balance < g.bet;
    }

    function totals() {
      el.pt.textContent = g.player.length ? label(g.player) : '';
      const vis = g.hidden ? g.dealer.slice(0, 1) : g.dealer;
      el.dt.textContent = vis.length ? label(vis) : '';
    }

    async function give(who, hidden = false) {
      const c = draw();
      g[who].push(c);
      const node = cardEl(c, hidden);
      (who === 'player' ? el.p : el.d).append(node);
      if (hidden) g.holeNode = node;
      sfx('card');
      totals();
      await sleep(300);
      return alive;
    }

    function reveal() {
      if (!g.hidden) return;
      g.hidden = false;
      const n = cardEl(g.dealer[1]);
      n.classList.replace('deal-in', 'flip-in');
      g.holeNode.replaceWith(n);
      sfx('card');
      totals();
    }

    function finish(mult, msg) {
      g.done = true;
      settle('Blackjack', g.bet, mult);
      el.msg.textContent = msg;
      el.msg.className = 'bj-msg show ' + (mult > 1 ? 'win' : mult === 1 ? 'push' : 'lose');
      el.p.classList.toggle('winner', mult > 1);
      setActions(false);
      el.deal.disabled = false;
    }

    async function deal() {
      if (g && !g.done) return;
      const bet = takeBet();
      if (bet === null) return;
      g = { bet, player: [], dealer: [], hidden: true, done: false, busy: true };
      el.p.replaceChildren(); el.d.replaceChildren(); el.p.classList.remove('winner');
      el.msg.textContent = ''; el.msg.className = 'bj-msg';
      el.deal.disabled = true;
      setActions(false);
      if (!(await give('player')) || !(await give('dealer')) || !(await give('player')) || !(await give('dealer', true))) return;
      const pt = total(g.player).t, dt = total(g.dealer).t;
      if (pt === 21 || dt === 21) {
        reveal();
        await sleep(350);
        if (!alive) return;
        if (pt === 21 && dt === 21) return finish(1, 'Push — both blackjack');
        if (pt === 21) return finish(2.5, 'Blackjack! 🎉');
        return finish(0, 'Dealer blackjack');
      }
      g.busy = false;
      setActions(true);
    }

    async function hit() {
      if (!g || g.done || g.busy) return;
      g.busy = true; setActions(false);
      if (!(await give('player'))) return;
      const t = total(g.player).t;
      if (t > 21) { reveal(); return finish(0, 'Bust!'); }
      if (t === 21) return stand(true);
      g.busy = false; setActions(true);
    }

    async function stand(force) {
      if (!g || g.done || (g.busy && force !== true)) return;
      g.busy = true; setActions(false);
      reveal();
      await sleep(400);
      if (!alive) return;
      while (total(g.dealer).t < 17) if (!(await give('dealer'))) return;
      const p = total(g.player).t, d = total(g.dealer).t;
      if (d > 21) finish(2, 'Dealer busts — you win!');
      else if (p > d) finish(2, 'You win!');
      else if (p === d) finish(1, 'Push');
      else finish(0, 'Dealer wins');
    }

    async function double() {
      if (!g || g.done || g.busy || g.player.length !== 2) return;
      const extra = takeBet(g.bet);
      if (extra === null) return;
      g.bet += extra;
      g.busy = true; setActions(false);
      if (!(await give('player'))) return;
      if (total(g.player).t > 21) { reveal(); return finish(0, 'Bust!'); }
      stand(true);
    }

    el.deal.addEventListener('click', deal);
    el.hit.addEventListener('click', hit);
    el.stand.addEventListener('click', () => stand());
    el.dbl.addEventListener('click', double);
    const onKey = (e) => {
      if (e.target.closest?.('input, select, textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'h') hit(); else if (k === 's') stand(); else if (k === 'd') double();
    };
    document.addEventListener('keydown', onKey);

    return () => {
      alive = false;
      document.removeEventListener('keydown', onKey);
      if (g && !g.done) settle('Blackjack', g.bet, 1, { quiet: true }); // unfinished hand is refunded
    };
  },
});
