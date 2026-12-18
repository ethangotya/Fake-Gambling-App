'use strict';
Steak.rules.poker = (() => {
  // Total returned per 1 bet.
  const PAYS = [['Royal flush', 800], ['Straight flush', 50], ['Four of a kind', 25], ['Full house', 9], ['Flush', 6],
    ['Straight', 4], ['Three of a kind', 3], ['Two pair', 2], ['Jacks or better', 1]];
  /** Returns an index into PAYS, or -1 for a losing hand. */
  function evaluate(hand) {
    const ranks = hand.map(Steak.cards.rank).sort((a, b) => a - b);
    const groups = {};
    ranks.forEach((r) => (groups[r] = (groups[r] || 0) + 1));
    const counts = Object.values(groups).sort((a, b) => b - a);
    const flush = hand.every((c) => c.s === hand[0].s);
    const royal = ranks.join() === '1,10,11,12,13';
    const straight = royal || (counts.length === 5 && ranks[4] - ranks[0] === 4);
    if (flush && royal) return 0;
    if (flush && straight) return 1;
    if (counts[0] === 4) return 2;
    if (counts[0] === 3 && counts[1] === 2) return 3;
    if (flush) return 4;
    if (straight) return 5;
    if (counts[0] === 3) return 6;
    if (counts[0] === 2 && counts[1] === 2) return 7;
    if (Object.entries(groups).some(([r, n]) => n === 2 && (r === '1' || Number(r) >= 11))) return 8;
    return -1;
  }
  return { PAYS, evaluate };
})();

Steak.register({
  id: 'videopoker', order: 13, name: 'Video Poker', icon: '♠️', tagline: 'Hold, draw, Jacks or better', colors: ['#5566e8', '#1b1f5e'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="vp-action" data-primary>Deal</button>
      <div class="info">Click the cards you want to keep (or press <kbd>1</kbd>–<kbd>5</kbd>), then draw to replace the rest. A pair of Jacks or better returns your bet.</div>
    </div>
    <div class="stage vp-stage">
      <div class="vp-pays" id="vp-pays">${Steak.rules.poker.PAYS.map(([n, m]) => `<div><span>${n}</span><b>${m}×</b></div>`).join('')}</div>
      <div class="vp-cards" id="vp-cards"></div>
      <div class="bj-msg" id="vp-msg" role="status">Place a bet and deal</div>
    </div>
  </div>`,

  init(root) {
    const { $, $$, takeBet, settle, sfx, sleep, cards } = Steak;
    const { PAYS, evaluate } = Steak.rules.poker;
    const row = $('#vp-cards', root), btn = $('#vp-action', root), msg = $('#vp-msg', root);
    let g = null, alive = true;

    function say(t, cls = '') { msg.textContent = t; msg.className = 'bj-msg ' + (cls && 'show ' + cls); }
    function mark(i) { $$('#vp-pays div', root).forEach((d, j) => d.classList.toggle('active', j === i)); }
    function slot(i, c) {
      const b = cards.el(c, { tag: 'button' });
      b.disabled = !c;
      b.style.animationDelay = `${i * 60}ms`;
      if (c) b.setAttribute('aria-label', `${c.r}${c.s}`);
      b.addEventListener('click', () => hold(i));
      if (row.children[i]) row.children[i].replaceWith(b); else row.append(b);
    }
    function hold(i) {
      if (!g || g.busy) return;
      g.held[i] = !g.held[i];
      row.children[i].classList.toggle('held', g.held[i]);
      row.children[i].setAttribute('aria-pressed', g.held[i]);
      sfx('click');
    }

    btn.addEventListener('click', async () => {
      if (!g) {
        const bet = takeBet();
        if (bet === null) return;
        const deck = cards.deck();
        g = { bet, deck, hand: deck.splice(0, 5), held: Array(5).fill(false), busy: false };
        g.hand.forEach((c, i) => slot(i, c));
        sfx('card');
        const r = evaluate(g.hand);
        mark(r);
        say(r < 0 ? 'Choose cards to hold' : `${PAYS[r][0]} — hold it?`);
        btn.textContent = 'Draw';
        return;
      }
      if (g.busy) return;
      g.busy = btn.disabled = true;
      g.hand = g.hand.map((c, i) => (g.held[i] ? c : g.deck.pop()));
      g.hand.forEach((c, i) => { if (!g.held[i]) slot(i, c); });
      sfx('card');
      await sleep(600);
      if (!alive) return;
      const r = evaluate(g.hand);
      mark(r);
      settle('Video Poker', g.bet, r < 0 ? 0 : PAYS[r][1]);
      say(r < 0 ? 'No win' : `${PAYS[r][0]} — ${PAYS[r][1]}×`, r < 0 ? 'lose' : PAYS[r][1] === 1 ? 'push' : 'win');
      g = null;
      $$('.card', row).forEach((b) => (b.disabled = true));
      btn.textContent = 'Deal';
      btn.disabled = false;
    });

    const onKey = (e) => {
      if (e.target.closest?.('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '5') hold(Number(e.key) - 1);
    };
    document.addEventListener('keydown', onKey);
    for (let i = 0; i < 5; i++) slot(i, null);
    return () => {
      alive = false;
      document.removeEventListener('keydown', onKey);
      // Leaving early stands on the cards you have.
      if (g) { const r = evaluate(g.hand); settle('Video Poker', g.bet, r < 0 ? 0 : PAYS[r][1], { quiet: true }); }
    };
  },
});
