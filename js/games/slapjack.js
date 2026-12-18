'use strict';
Steak.rules.slapjack = (() => {
  // pts = how many multiplier steps a slap is worth; grace = extra dealer reaction time (ms) for harder spots.
  const RULES = {
    jack: { name: 'Jack', icon: 'J', pts: 1, grace: 0, how: 'Any Jack' },
    doubles: { name: 'Doubles', icon: '2', pts: 1, grace: 50, how: 'Same rank twice in a row, like 7-7' },
    sandwich: { name: 'Sandwich', icon: 'S', pts: 1.5, grace: 120, how: 'Same rank with one card between, like 7-2-7' },
    marriage: { name: 'Marriage', icon: 'M', pts: 2, grace: 150, how: 'King and Queen together, in either order' },
    topbottom: { name: 'Top bottom', icon: 'T', pts: 2, grace: 200, how: 'New card matches the bottom card of the pile' },
  };
  /** Returns the best-paying rule the pile's newest card completes, or null. pile[0] is the bottom card. */
  function match(pile) {
    const n = pile.length, top = pile[n - 1]?.r, prev = pile[n - 2]?.r;
    if (!top) return null;
    // In a pile of 2 or 3, matching the bottom card is already a double or a sandwich.
    if (n > 3 && top === pile[0].r) return 'topbottom';
    if ((top === 'K' && prev === 'Q') || (top === 'Q' && prev === 'K')) return 'marriage';
    if (top === pile[n - 3]?.r) return 'sandwich';
    if (top === prev) return 'doubles';
    return top === 'J' ? 'jack' : null;
  }
  // step = multiplier per point; wait = dealer's reaction; gap = time between ordinary cards (ms, [min, max]).
  // The longest gap is at least the longest wait + grace, so a card that lingers is never a giveaway.
  const SPEED = {
    rare: { step: 1.06, wait: [900, 1200], gap: [700, 1400] },
    medium: { step: 1.15, wait: [600, 800], gap: [500, 1000] },
    well: { step: 1.35, wait: [420, 560], gap: [400, 760] },
  };
  return { RULES, SPEED, MAX: 8, match };
})();

Steak.register({
  id: 'slapjack', order: 6.5, name: 'Slapjack', icon: '🖐️', tagline: 'Jacks, doubles, sandwiches and more', colors: ['#ff8a3d', '#7a1f2b'],
  hint: 'Press <kbd>Space</kbd> to slap',
  html: () => {
    const { RULES, MAX } = Steak.rules.slapjack;
    return `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Dealer speed<select id="sj-speed">
        <option value="rare">Rare: slow hands</option>
        <option value="medium" selected>Medium: quick hands</option>
        <option value="well">Well done: lightning</option>
      </select></label>
      <button class="btn btn-primary btn-big" id="sj-bet" data-primary>Deal</button>
      <button class="btn" id="sj-next" disabled>Keep going</button>
      <div class="sj-rules" id="sj-rules">
        ${Object.entries(RULES).map(([k, r]) => `<div data-rule="${k}"><b>${r.name}</b><em></em><small>${r.how}</small></div>`).join('')}
      </div>
      <div class="info">Slap when any of these lands. A wrong slap, or losing the race to the dealer, loses the bet. Each slap clears the pile. Cash out after any slap, or go for ${MAX}.</div>
    </div>
    <div class="stage sj-stage">
      <div class="sj-slaps" id="sj-slaps">${'<i></i>'.repeat(MAX)}</div>
      <div class="sj-table">
        <div class="sj-bottom"><small>Bottom card</small><div id="sj-bottom"></div></div>
        <button class="sj-pile" id="sj-pile" aria-label="Slap the pile"></button>
      </div>
      <div class="bj-msg" id="sj-msg" role="status">Place a bet and deal</div>
      <div class="info" id="sj-left"></div>
      <div class="history" id="sj-history"></div>
    </div>
  </div>`;
  },

  init(root) {
    const { $, $$, fmt, takeBet, settle, sfx, cards } = Steak;
    const { RULES, SPEED, MAX, match } = Steak.rules.slapjack;
    const between = ([a, b]) => a + Math.random() * (b - a);
    const pileEl = $('#sj-pile', root), bottomEl = $('#sj-bottom', root);
    const btn = $('#sj-bet', root), next = $('#sj-next', root), speed = $('#sj-speed', root);
    const msg = $('#sj-msg', root), left = $('#sj-left', root), hist = $('#sj-history', root);
    let g = null, timer = 0;

    const mult = () => Math.pow(g.cfg.step, g.points);
    function say(text, cls = '') { msg.textContent = text; msg.className = 'bj-msg ' + (cls ? 'show ' + cls : ''); }
    function later(fn, ms) { clearTimeout(timer); timer = setTimeout(fn, ms); }
    function light(rule) { $$('#sj-rules div', root).forEach((d) => d.classList.toggle('active', d.dataset.rule === rule)); }
    function showRates() {
      $$('#sj-rules div', root).forEach((d) => {
        $('em', d).textContent = `×${Math.pow(SPEED[speed.value].step, RULES[d.dataset.rule].pts).toFixed(2)}`;
      });
    }
    function clearPile() {
      pileEl.replaceChildren();
      bottomEl.replaceChildren();
      if (g) g.pile = [];
    }

    function flip() {
      // Hold the deck while the tab is hidden: nobody can slap a card they can't see.
      if (document.hidden) return later(flip, 300);
      if (!g.deck.length) return cashOut(`Deck finished at ${mult().toFixed(2)}×`);
      const c = g.deck.pop();
      g.pile.push(c);
      const node = cards.el(c, { tag: 'span', anim: 'sj-land' });
      node.style.setProperty('--rot', `${(Math.random() - 0.5) * 8}deg`);
      pileEl.append(node);
      if (pileEl.children.length > 3) pileEl.firstChild.remove();
      if (g.pile.length === 1) bottomEl.replaceChildren(cards.el(c, { anim: '' }));
      left.textContent = `${g.pile.length} in the pile · ${g.deck.length} left in the deck`;
      sfx('card');
      g.shownAt = performance.now();
      g.rule = match(g.pile);
      g.phase = 'live';
      if (g.rule) {
        later(() => { light(g.rule); lose(`Too slow: ${RULES[g.rule].name}`); }, between(g.cfg.wait) + RULES[g.rule].grace);
      } else later(flip, between(g.cfg.gap));
    }

    function slap() {
      if (!g || g.phase !== 'live') return;
      clearTimeout(timer);
      pileEl.classList.remove('slapped');
      void pileEl.offsetWidth; // restart the animation
      pileEl.classList.add('slapped');
      if (!g.rule) return lose('Nothing to slap there!');
      const ms = Math.round(performance.now() - g.shownAt), rule = RULES[g.rule];
      const mark = $$('#sj-slaps i', root)[g.slaps];
      mark.textContent = rule.icon;
      mark.title = rule.name;
      mark.classList.add('on');
      g.slaps++;
      g.points += rule.pts;
      light(g.rule);
      const chip = document.createElement('span');
      chip.className = 'chip hi';
      chip.textContent = `${rule.name} ${ms} ms`;
      hist.prepend(chip);
      if (hist.children.length > 8) hist.lastChild.remove();
      sfx('gem');
      if (g.slaps === MAX) return cashOut(`${MAX} slaps, clean sweep! ${mult().toFixed(2)}×`);
      g.phase = 'choice';
      say(`${rule.name}! ${ms} ms`, 'win');
      btn.disabled = next.disabled = false;
      btn.textContent = `Cash out ${fmt(g.bet * mult())}`;
      next.textContent = `Keep going (now ${mult().toFixed(2)}×)`;
    }

    function reset() {
      clearTimeout(timer);
      g = null;
      btn.textContent = 'Deal';
      btn.className = 'btn btn-primary btn-big';
      btn.disabled = speed.disabled = false;
      next.disabled = true;
      next.textContent = 'Keep going';
    }
    function lose(text) {
      settle('Slapjack', g.bet, 0);
      say(text, 'lose');
      reset();
    }
    function cashOut(text) {
      settle('Slapjack', g.bet, mult());
      say(text || `Cashed out at ${mult().toFixed(2)}×`, 'win');
      reset();
    }
    function resume() {
      g.phase = 'ready';
      clearPile();
      light(null);
      btn.disabled = next.disabled = true;
      btn.textContent = 'Watch the pile…';
      // Drop focus so Space slaps the pile instead of pressing a button again.
      document.activeElement?.blur();
      say('Get ready…');
      later(() => { say('Watch the pile…'); flip(); }, 900);
    }

    btn.addEventListener('click', () => {
      if (g) { if (g.phase === 'choice') cashOut(); return; }
      const bet = takeBet();
      if (bet === null) return;
      g = { bet, slaps: 0, points: 0, cfg: SPEED[speed.value], deck: cards.deck(), pile: [], rule: null, phase: 'ready', shownAt: 0 };
      $$('#sj-slaps i', root).forEach((i) => { i.className = ''; i.textContent = ''; i.removeAttribute('title'); });
      speed.disabled = true;
      btn.className = 'btn btn-cash btn-big';
      resume();
    });
    next.addEventListener('click', () => { if (g?.phase === 'choice') resume(); });
    speed.addEventListener('change', showRates);
    pileEl.addEventListener('pointerdown', slap);

    // Runs before the site-wide Space shortcut. While a round is live, Space only ever slaps,
    // so a late tap can't cash out by accident.
    const onKey = (e) => {
      if (e.code !== 'Space' || !g) return;
      if (g.phase === 'choice' && e.target.closest?.('button')) return; // keyboard users choosing a button
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) slap();
    };
    document.addEventListener('keydown', onKey, true);
    showRates();

    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      if (g) settle('Slapjack', g.bet, mult(), { quiet: true }); // 1× (a refund) if no slaps yet
    };
  },
});
