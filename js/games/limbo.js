'use strict';
Steak.register({
  id: 'limbo', order: 2, name: 'Limbo', icon: '🚀', tagline: 'How high can it go?', colors: ['#3d8bff', '#12306b'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Target multiplier<input type="number" id="limbo-target" min="1.01" max="1000000" step="0.01" value="2.00" /></label>
      <div class="two-col">
        <label>Win chance<input type="text" id="limbo-chance" readonly /></label>
        <label>Profit on win<input type="text" id="limbo-profit" readonly /></label>
      </div>
      <button class="btn btn-primary btn-big" id="limbo-play" data-primary>Bet</button>
      ${Steak.autoField()}
    </div>
    <div class="stage limbo-stage">
      <div class="history" id="limbo-history"></div>
      <div class="limbo-num" id="limbo-num">1.00×</div>
      <div class="limbo-sub" id="limbo-sub">Target 2.00×</div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, bindAuto, sfx } = Steak;
    const tgt = $('#limbo-target', root), num = $('#limbo-num', root), btn = $('#limbo-play', root), hist = $('#limbo-history', root);
    let raf = 0, pending = null;

    const target = () => Math.min(1e6, Math.max(1.01, parseFloat(tgt.value) || 1.01));
    function update() {
      const t = target();
      $('#limbo-chance', root).value = ((EDGE * 100) / t).toFixed(4) + '%';
      const bet = parseFloat($('#bet', root).value) || 0;
      $('#limbo-profit', root).value = fmt(bet * t - bet);
      $('#limbo-sub', root).textContent = `Target ${t.toFixed(2)}×`;
    }

    function finish() {
      const { bet, win, t, result } = pending;
      pending = null;
      num.textContent = result.toFixed(2) + '×';
      num.className = 'limbo-num pop ' + (win ? 'win' : 'lose');
      const chip = document.createElement('span');
      chip.className = 'chip ' + (win ? 'hi' : 'lo');
      chip.textContent = result.toFixed(2) + '×';
      hist.prepend(chip);
      while (hist.children.length > 10) hist.lastChild.remove();
      settle('Limbo', bet, win ? t : 0);
      btn.disabled = false;
    }

    function play() {
      if (pending) return true;
      const t = target();
      const bet = takeBet();
      if (bet === null) return false;
      const result = Math.min(1e6, Math.max(1, Math.floor((EDGE / (1 - Math.random())) * 100) / 100));
      pending = { bet, t, result, win: result >= t };
      btn.disabled = true;
      num.className = 'limbo-num';
      const t0 = performance.now(), dur = 450;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        num.textContent = Math.exp(Math.log(result) * (1 - Math.pow(1 - p, 3))).toFixed(2) + '×';
        if (p < 1) { sfx('tick'); raf = requestAnimationFrame(step); } else finish();
      };
      raf = requestAnimationFrame(step);
      return true;
    }

    tgt.addEventListener('input', update);
    root.addEventListener('input', (e) => { if (e.target.id === 'bet') update(); });
    btn.addEventListener('click', play);
    update();
    const stopAuto = bindAuto(root, play, 650);
    return () => { stopAuto(); cancelAnimationFrame(raf); if (pending) settle('Limbo', pending.bet, pending.win ? pending.t : 0, { quiet: true }); };
  },
});
