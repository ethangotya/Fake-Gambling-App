'use strict';
Steak.register({
  id: 'crash', order: 5, name: 'Crash', icon: '📈', tagline: 'Cash out before it burns', colors: ['#ffb347', '#8a4b00'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Auto cash-out<input type="number" id="crash-auto" min="1.01" step="0.01" value="2.00" /></label>
      <button class="btn btn-primary btn-big" id="crash-action" data-primary>Bet</button>
      <div class="info">Recent crashes</div>
      <div class="history" id="crash-history"></div>
    </div>
    <div class="stage crash-stage">
      <canvas id="crash-canvas" width="640" height="420"></canvas>
      <div class="crash-mult" id="crash-mult">1.00×</div>
    </div>
  </div>`,

  init(root) {
    const { $, fmt, EDGE, takeBet, settle, toast, sfx } = Steak;
    const canvas = $('#crash-canvas', root), ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const multEl = $('#crash-mult', root), btn = $('#crash-action', root), auto = $('#crash-auto', root), hist = $('#crash-history', root);
    const GROWTH = 0.1; // multiplier = e^(GROWTH * seconds)
    let round = null, raf;

    const crashPoint = () => Math.max(1, Math.floor((EDGE / (1 - Math.random())) * 100) / 100);

    function drawCurve(elapsed, color, tip) {
      ctx.clearRect(0, 0, W, H);
      const maxT = Math.max(8, elapsed);
      const maxM = Math.max(2, Math.exp(GROWTH * maxT));
      const px = (t) => 40 + (t / maxT) * (W - 70);
      const py = (m) => H - 30 - ((m - 1) / (maxM - 1)) * (H - 70);
      ctx.strokeStyle = '#3d2d29'; ctx.lineWidth = 1; ctx.fillStyle = '#a8948d'; ctx.font = '11px system-ui';
      for (let i = 0; i <= 4; i++) {
        const m = 1 + ((maxM - 1) * i) / 4;
        ctx.beginPath(); ctx.moveTo(40, py(m)); ctx.lineTo(W - 20, py(m)); ctx.stroke();
        ctx.fillText(m.toFixed(1) + '×', 4, py(m) + 4);
      }
      ctx.strokeStyle = color; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let t = 0; t <= elapsed; t += maxT / 200) {
        const m = Math.exp(GROWTH * t);
        t === 0 ? ctx.moveTo(px(t), py(m)) : ctx.lineTo(px(t), py(m));
      }
      const ex = px(elapsed), ey = py(Math.exp(GROWTH * elapsed));
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.lineTo(ex, H - 30); ctx.lineTo(40, H - 30);
      ctx.fillStyle = color + '22'; ctx.fill();
      if (tip) { ctx.font = '28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tip, ex, ey); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
    }

    function addHistory(m) {
      const c = document.createElement('span');
      c.className = 'chip ' + (m >= 2 ? 'hi' : 'lo');
      c.textContent = m.toFixed(2) + '×';
      hist.prepend(c);
      while (hist.children.length > 12) hist.lastChild.remove();
    }

    function cashOut(m) {
      round.cashed = m;
      settle('Crash', round.bet, m);
      multEl.classList.add('cashed');
      toast(`Cashed out at ${m.toFixed(2)}× (+${fmt(round.bet * m - round.bet)})`);
      btn.disabled = true;
      btn.textContent = 'Cashed out ✓';
    }

    function tick(now) {
      const elapsed = (now - round.start) / 1000;
      let m = Math.floor(Math.exp(GROWTH * elapsed) * 100) / 100;
      if (!round.cashed && round.auto && m >= round.auto && round.auto <= round.crash) cashOut(round.auto);
      if (Math.floor(m) > Math.floor(round.current)) sfx('tick');
      if (m >= round.crash) {
        m = round.crash;
        drawCurve(Math.log(m) / GROWTH, '#e5484d', '🔥');
        multEl.textContent = m.toFixed(2) + '×';
        multEl.className = 'crash-mult busted shake';
        if (!round.cashed) { settle('Crash', round.bet, 0, { quiet: true }); sfx('boom'); toast(`Burned at ${m.toFixed(2)}×`); }
        addHistory(m);
        round = null;
        btn.disabled = false;
        btn.textContent = 'Bet';
        btn.className = 'btn btn-primary btn-big';
        return;
      }
      drawCurve(elapsed, round.cashed ? '#7ed957' : '#ffb347', '🥩');
      multEl.textContent = m.toFixed(2) + '×';
      if (!round.cashed) btn.textContent = `Cash out ${fmt(round.bet * m)}`;
      round.current = m;
      raf = requestAnimationFrame(tick);
    }

    btn.addEventListener('click', () => {
      if (round) { if (!round.cashed) cashOut(round.current || 1); return; }
      const bet = takeBet();
      if (bet === null) return;
      const a = parseFloat(auto.value);
      round = { bet, crash: crashPoint(), auto: a >= 1.01 ? a : null, start: performance.now(), cashed: null, current: 1 };
      multEl.className = 'crash-mult';
      btn.className = 'btn btn-cash btn-big';
      raf = requestAnimationFrame(tick);
    });

    drawCurve(0, '#ffb347');
    return () => {
      cancelAnimationFrame(raf);
      // Leaving mid-round cashes out at the current multiplier.
      if (round && !round.cashed) settle('Crash', round.bet, round.current || 1, { quiet: true });
    };
  },
});
