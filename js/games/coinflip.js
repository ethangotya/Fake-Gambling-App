'use strict';
Steak.register({
  id: 'coinflip', order: 10, name: 'Coin Flip', icon: '🪙', tagline: 'Build a streak, cash out anytime', colors: ['#f0a500', '#5e3a00'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <button class="btn btn-primary btn-big" id="cf-action" data-primary>Bet</button>
      <div class="bj-actions">
        <button class="btn" id="cf-heads" disabled>🥩 Steak</button>
        <button class="btn" id="cf-tails" disabled>🔥 Flame</button>
        <button class="btn" id="cf-random" disabled>🎲 Random</button>
      </div>
      <div class="info" id="cf-info">Each correct call multiplies your bet by 1.98×.</div>
    </div>
    <div class="stage cf-stage">
      <div class="cf-streak" id="cf-streak"></div>
      <div class="coin-wrap"><div class="cf-coin" id="cf-coin"><div class="face heads">🥩</div><div class="face tails">🔥</div></div></div>
      <div class="cf-mult" id="cf-mult">1.00×</div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, sleep, sfx, toast } = Steak;
    const STEP = 2 * EDGE;
    const coin = $('#cf-coin', root), btn = $('#cf-action', root), streakEl = $('#cf-streak', root), multEl = $('#cf-mult', root);
    const picks = [$('#cf-heads', root), $('#cf-tails', root), $('#cf-random', root)];
    let round = null, rot = 0, flipping = false, alive = true;

    const mult = () => Math.pow(STEP, round.streak);
    function ui() {
      picks.forEach((b) => (b.disabled = !round || flipping));
      if (!round) {
        btn.textContent = 'Bet'; btn.className = 'btn btn-primary btn-big'; btn.disabled = false;
        return;
      }
      btn.className = 'btn btn-cash btn-big';
      btn.disabled = flipping || round.streak === 0;
      btn.textContent = round.streak ? `Cash out ${fmt(round.bet * mult())}` : 'Pick a side';
      multEl.textContent = mult().toFixed(2) + '×';
      $('#cf-info', root).innerHTML = `Streak <b>${round.streak}</b> · Next correct call: <b>${(mult() * STEP).toFixed(2)}×</b>`;
    }

    async function flip(side) {
      if (!round || flipping) return;
      if (side === 'random') side = Math.random() < 0.5 ? 'heads' : 'tails';
      flipping = true; ui();
      const result = Math.random() < 0.5 ? 'heads' : 'tails';
      const want = result === 'heads' ? 0 : 180;
      rot += 1440 + ((want - ((rot + 1440) % 360)) + 360) % 360;
      coin.style.transform = `rotateY(${rot}deg)`;
      sfx('click');
      await sleep(900);
      if (!alive) return;
      flipping = false;
      const icon = result === 'heads' ? '🥩' : '🔥';
      const dot = document.createElement('span');
      dot.textContent = icon;
      if (result === side) {
        round.streak++;
        dot.className = 'cf-dot ok';
        streakEl.append(dot);
        sfx('gem');
        ui();
      } else {
        dot.className = 'cf-dot bad';
        streakEl.append(dot);
        settle('Coin Flip', round.bet, 0);
        multEl.textContent = '0.00×';
        toast(`It was ${icon} — streak over`);
        round = null;
        ui();
      }
    }

    btn.addEventListener('click', () => {
      if (round) {
        if (!round.streak || flipping) return;
        const m = mult();
        settle('Coin Flip', round.bet, m);
        toast(`Cashed out ${fmt(round.bet * m)} SC after a ${round.streak}-flip streak`);
        round = null;
        ui();
        return;
      }
      const bet = takeBet();
      if (bet === null) return;
      round = { bet, streak: 0 };
      streakEl.replaceChildren();
      ui();
    });
    picks[0].addEventListener('click', () => flip('heads'));
    picks[1].addEventListener('click', () => flip('tails'));
    picks[2].addEventListener('click', () => flip('random'));
    ui();
    return () => { alive = false; if (round) settle('Coin Flip', round.bet, round.streak ? mult() : 1, { quiet: true }); };
  },
});
