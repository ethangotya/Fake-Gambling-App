'use strict';
Steak.register({
  id: 'plinko', order: 4, name: 'Plinko', icon: '🔻', tagline: 'Drop it like it’s hot', colors: ['#c45cff', '#4b1673'],
  html: () => `<div class="game">
    <div class="controls">
      ${Steak.betField()}
      <label>Risk<select id="plinko-risk"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
      <button class="btn btn-primary btn-big" id="plinko-drop" data-primary>Drop ball</button>
      ${Steak.autoField()}
    </div>
    <div class="stage">
      <canvas id="plinko-canvas" width="640" height="520"></canvas>
    </div>
  </div>`,

  init(root) {
    const { $, takeBet, settle, bindAuto, sfx } = Steak;
    const ROWS = 12;
    const PAYOUTS = {
      low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
      medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
      high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    };
    const canvas = $('#plinko-canvas', root), ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height, cx = W / 2;
    const sp = W / (ROWS + 4), top = 50, rowH = (H - 130) / ROWS;
    const risk = $('#plinko-risk', root);
    const balls = [];
    const flashes = new Map(), pegFlash = new Map();
    let raf;

    const rowY = (r) => top + r * rowH;
    const slotColor = (m) => (m >= 10 ? '#e5484d' : m >= 3 ? '#ff6b3d' : m >= 1.5 ? '#ffb347' : m >= 1 ? '#d9c25a' : '#7ed957');

    function draw(now) {
      ctx.clearRect(0, 0, W, H);
      for (let r = 0; r < ROWS; r++) {
        const n = r + 3;
        for (let i = 0; i < n; i++) {
          const lit = now - (pegFlash.get(`${r}:${i}`) || 0) < 180;
          ctx.fillStyle = lit ? '#ffb347' : '#f4e9e4';
          ctx.beginPath();
          ctx.arc(cx + (i - (n - 1) / 2) * sp, rowY(r), lit ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const pays = PAYOUTS[risk.value];
      const slotY = rowY(ROWS) - 6;
      pays.forEach((m, k) => {
        const x = cx + (k - ROWS / 2) * sp;
        const lift = now - (flashes.get(k) || 0) < 250 ? 6 : 0;
        ctx.fillStyle = slotColor(m);
        ctx.beginPath(); ctx.roundRect(x - sp / 2 + 2, slotY + lift, sp - 4, 30, 5); ctx.fill();
        ctx.fillStyle = '#1a0f0b';
        ctx.font = `bold ${m >= 100 ? 10 : 12}px system-ui`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(m + '×', x, slotY + 15 + lift);
      });

      for (let b = balls.length - 1; b >= 0; b--) {
        const ball = balls[b];
        const elapsed = now - ball.start;
        const seg = Math.min(Math.floor(elapsed / ball.dur), ROWS);
        if (seg > ball.lastSeg && seg < ROWS) {
          ball.lastSeg = seg;
          // peg index within row `seg`: offset k - seg/2 maps to i = k - seg/2 + (n-1)/2 with n = seg+3
          pegFlash.set(`${seg}:${ball.ks[seg] + 1}`, now);
        }
        const t = seg >= ROWS ? 1 : (elapsed % ball.dur) / ball.dur;
        const k0 = ball.ks[seg], k1 = ball.ks[Math.min(seg + 1, ROWS)];
        const x0 = cx + (k0 - seg / 2) * sp, y0 = rowY(seg) - 10;
        const x1 = cx + (k1 - (seg + 1) / 2) * sp, y1 = rowY(seg + 1) - 10;
        const x = seg >= ROWS ? x0 : x0 + (x1 - x0) * t;
        const y = seg >= ROWS ? y0 : y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * rowH * 0.45;
        ctx.fillStyle = '#ff6b3d';
        ctx.shadowColor = '#ff6b3d'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        if (seg >= ROWS) {
          const slot = ball.ks[ROWS];
          flashes.set(slot, now);
          settle('Plinko', ball.bet, ball.pays[slot]);
          balls.splice(b, 1);
        }
      }
      raf = requestAnimationFrame(draw);
    }

    function drop() {
      const bet = takeBet();
      if (bet === null) return false;
      const ks = [0];
      for (let r = 0; r < ROWS; r++) ks.push(ks[r] + (Math.random() < 0.5 ? 0 : 1));
      balls.push({ bet, ks, pays: PAYOUTS[risk.value], start: performance.now(), dur: 140, lastSeg: -1 });
      sfx('tick');
      return true;
    }

    $('#plinko-drop', root).addEventListener('click', drop);
    const stopAuto = bindAuto(root, drop, 250);
    raf = requestAnimationFrame(draw);
    return () => {
      stopAuto();
      cancelAnimationFrame(raf);
      // Settle balls still in the air so nothing is lost by navigating away.
      for (const b of balls) settle('Plinko', b.bet, b.pays[b.ks[ROWS]], { quiet: true });
    };
  },
});
