'use strict';
Steak.register({
  id: 'dice', order: 1, name: 'Dice', icon: '🎲', tagline: 'Roll over (or under) the line', colors: ['#ff6b3d', '#9b2c12'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Profit on win<input type="text" id="dice-profit" readonly /></label>
      <button class="btn btn-primary btn-big" id="dice-roll" data-primary>Roll</button>
      ${Steak.autoField()}
    </div>
    <div class="stage dice-stage">
      <div class="history" id="dice-history"></div>
      <div class="dice-result" id="dice-result">50.00</div>
      <div class="slider-wrap">
        <input type="range" id="dice-slider" min="2" max="98" step="1" value="50" />
        <div class="slider-track" id="dice-track"></div>
        <div class="marker" id="dice-marker"></div>
      </div>
      <div class="dice-stats">
        <label>Multiplier<input type="text" id="dice-mult" readonly /></label>
        <label><span>Roll <button class="link-btn" id="dice-mode" title="Switch over/under">over ⇄</button></span><input type="text" id="dice-target" readonly /></label>
        <label>Win chance<input type="text" id="dice-chance" readonly /></label>
      </div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, bindAuto } = Steak;
    const slider = $('#dice-slider', root), track = $('#dice-track', root), marker = $('#dice-marker', root);
    const result = $('#dice-result', root), modeBtn = $('#dice-mode', root), hist = $('#dice-history', root);
    let over = true;

    function update() {
      const target = Number(slider.value);
      const chance = over ? 100 - target : target;
      const mult = (EDGE * 100) / chance;
      track.style.background = over
        ? `linear-gradient(90deg, var(--lose) ${target}%, var(--win) ${target}%)`
        : `linear-gradient(90deg, var(--win) ${target}%, var(--lose) ${target}%)`;
      $('#dice-target', root).value = target.toFixed(2);
      $('#dice-chance', root).value = chance.toFixed(2) + '%';
      $('#dice-mult', root).value = mult.toFixed(4) + '×';
      const bet = parseFloat($('#bet', root).value) || 0;
      $('#dice-profit', root).value = fmt(bet * mult - bet);
      return { target, mult };
    }

    function roll() {
      const { target, mult } = update();
      const bet = takeBet();
      if (bet === null) return false;
      const value = Math.floor(Math.random() * 10001) / 100;
      const win = over ? value > target : value < target;
      result.textContent = value.toFixed(2);
      result.className = 'dice-result pop ' + (win ? 'win' : 'lose');
      marker.textContent = value.toFixed(2);
      marker.style.left = value + '%';
      marker.className = 'marker show ' + (win ? 'win' : 'lose');
      const chip = document.createElement('span');
      chip.className = 'chip ' + (win ? 'hi' : 'lo');
      chip.textContent = value.toFixed(2);
      hist.prepend(chip);
      while (hist.children.length > 10) hist.lastChild.remove();
      settle('Dice', bet, win ? mult : 0);
      return true;
    }

    slider.addEventListener('input', () => { update(); Steak.sfx('tick'); });
    root.addEventListener('input', (e) => { if (e.target.id === 'bet') update(); });
    modeBtn.addEventListener('click', () => {
      over = !over;
      modeBtn.textContent = (over ? 'over' : 'under') + ' ⇄';
      slider.value = 100 - Number(slider.value);
      update();
    });
    $('#dice-roll', root).addEventListener('click', roll);
    update();
    return bindAuto(root, roll, 300);
  },
});
