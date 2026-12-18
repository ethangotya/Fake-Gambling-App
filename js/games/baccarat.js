'use strict';
Steak.rules.baccarat = (() => {
  const PAYS = { player: 2, banker: 1.95, tie: 9 };
  const val = (c) => Steak.cards.rank(c) % 13 >= 10 || c.r === 'K' ? 0 : Steak.cards.rank(c);
  const total = (h) => h.reduce((a, c) => a + val(c), 0) % 10;
  /** Plays a full hand using the standard third-card rules. */
  function deal(draw = Steak.cards.random) {
    const player = [draw(), draw()], banker = [draw(), draw()];
    if (total(player) < 8 && total(banker) < 8) {
      const b = total(banker);
      if (total(player) <= 5) {
        const third = draw();
        player.push(third);
        const t = val(third);
        if (b <= 2 || (b === 3 && t !== 8) || (b === 4 && t >= 2 && t <= 7) || (b === 5 && t >= 4 && t <= 7) || (b === 6 && (t === 6 || t === 7))) banker.push(draw());
      } else if (b <= 5) banker.push(draw());
    }
    const p = total(player), b = total(banker);
    return { player, banker, winner: p > b ? 'player' : b > p ? 'banker' : 'tie' };
  }
  const mult = (side, winner) => (side === winner ? PAYS[side] : winner === 'tie' ? 1 : 0);
  return { PAYS, total, deal, mult };
})();

Steak.register({
  id: 'baccarat', order: 14, name: 'Baccarat', icon: '🎴', tagline: 'Player, Banker or Tie', colors: ['#b5485f', '#3c1022'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Bet on</label>
      <div class="bj-actions" id="bc-sides">
        <button class="btn active" data-side="player" aria-pressed="true">Player <small>2×</small></button>
        <button class="btn" data-side="banker" aria-pressed="false">Banker <small>1.95×</small></button>
        <button class="btn" data-side="tie" aria-pressed="false">Tie <small>9×</small></button>
      </div>
      <button class="btn btn-primary btn-big" id="bc-deal" data-primary>Deal</button>
      <div class="info">Closest to 9 wins. Tens and face cards count as 0, and only the last digit of the total matters. Player and Banker bets are returned on a tie.</div>
      <div class="history" id="bc-history"></div>
    </div>
    <div class="stage bc-stage">
      <div class="bc-hands">
        ${['player', 'banker'].map((s) => `<div class="bj-hand" id="bc-${s}"><div class="bj-label">${s === 'player' ? 'Player' : 'Banker'} <span class="bj-total"></span></div><div class="cards"></div></div>`).join('')}
      </div>
      <div class="bj-msg" id="bc-msg" role="status">Choose a side and deal</div>
    </div>
  </div>`,

  init(root) {
    const { $, $$, takeBet, settle, sleep, sfx, cards } = Steak;
    const { total, deal, mult } = Steak.rules.baccarat;
    const btn = $('#bc-deal', root), msg = $('#bc-msg', root), hist = $('#bc-history', root), sides = $$('#bc-sides .btn', root);
    const box = { player: $('#bc-player', root), banker: $('#bc-banker', root) };
    let side = 'player', pending = null, alive = true;

    sides.forEach((b) => b.addEventListener('click', () => {
      side = b.dataset.side;
      sides.forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
    }));

    btn.addEventListener('click', async () => {
      if (pending) return;
      const bet = takeBet();
      if (bet === null) return;
      const h = deal();
      const m = mult(side, h.winner);
      pending = { bet, m };
      btn.disabled = true;
      sides.forEach((b) => (b.disabled = true));
      msg.textContent = ''; msg.className = 'bj-msg';
      for (const k in box) { $('.cards', box[k]).replaceChildren(); $('.cards', box[k]).classList.remove('winner'); $('.bj-total', box[k]).textContent = ''; }
      for (const [k, i] of [['player', 0], ['banker', 0], ['player', 1], ['banker', 1], ['player', 2], ['banker', 2]]) {
        if (!h[k][i]) continue;
        $('.cards', box[k]).append(cards.el(h[k][i]));
        $('.bj-total', box[k]).textContent = total(h[k].slice(0, i + 1));
        sfx('card');
        await sleep(i === 2 ? 650 : 380);
        if (!alive) return;
      }
      pending = null;
      settle('Baccarat', bet, m);
      const name = { player: 'Player wins', banker: 'Banker wins', tie: 'Tie' }[h.winner];
      msg.textContent = name + (m > 1 ? ` — you win ${m}×` : m === 1 ? ' — bet returned' : '');
      msg.className = 'bj-msg show ' + (m > 1 ? 'win' : m === 1 ? 'push' : 'lose');
      if (h.winner !== 'tie') $('.cards', box[h.winner]).classList.add('winner');
      const c = document.createElement('span');
      c.className = `chip num ${{ player: 'blue', banker: 'red', tie: 'green' }[h.winner]}`;
      c.textContent = h.winner[0].toUpperCase();
      c.title = name;
      hist.prepend(c);
      while (hist.children.length > 14) hist.lastChild.remove();
      btn.disabled = false;
      sides.forEach((b) => (b.disabled = false));
    });
    return () => { alive = false; if (pending) settle('Baccarat', pending.bet, pending.m, { quiet: true }); };
  },
});
