'use strict';
// Shared helpers for card games, plus a home for pure rules functions so they can be tested.
Steak.rules = {};
Steak.cards = (() => {
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  /** Rank as a number, ace low: A = 1 … K = 13. */
  const rank = (c) => RANKS.indexOf(c.r) + 1;
  const random = () => ({ r: RANKS[Math.floor(Math.random() * 13)], s: SUITS[Math.floor(Math.random() * 4)] });
  function deck() {
    const d = SUITS.flatMap((s) => RANKS.map((r) => ({ r, s })));
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }
  /** Builds a card element; pass null for a face-down card. */
  function el(c, { tag = 'div', anim = 'deal-in' } = {}) {
    const d = document.createElement(tag);
    d.className = `card ${anim}` + (c ? (c.s === '♥' || c.s === '♦' ? ' red' : '') : ' back');
    if (c) d.innerHTML = `<span>${c.r}</span><b>${c.s}</b><span class="flip">${c.r}</span>`;
    return d;
  }
  return { SUITS, RANKS, rank, random, deck, el };
})();
