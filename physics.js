/**
 * PinDropEngine: 2D Plinko physics + Canvas renderer + Confetti burst
 */
class PinDropEngine {
  constructor(canvas, audio, onWin) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.onWin = onWin;

    this.width = canvas.width;
    this.height = canvas.height;
    this.slotHeight = 76;
    this.gravity = 960;
    this.restitution = 0.62;
    this.drag = 0.998;

    this.items = [];
    this.palette = [
      '#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#34d399',
      '#fb7185', '#60a5fa', '#f97316', '#2dd4bf', '#c084fc'
    ];

    this.pegs = [];
    this.marble = null;
    this.confetti = [];
    this.hoveredX = this.width / 2;
    this.lastTime = 0;
    this.rafId = null;

    this.buildPegs();
  }

  setItems(items) {
    this.items = [...items];
  }

  buildPegs() {
    this.pegs = [];
    const rows = 8;
    const startY = 86;
    const rowGap = 48;
    const colGap = 58;

    for (let r = 0; r < rows; r++) {
      const cols = r % 2 === 0 ? 9 : 8;
      const totalW = (cols - 1) * colGap;
      const offsetX = (this.width - totalW) / 2;
      for (let c = 0; c < cols; c++) {
        this.pegs.push({
          x: offsetX + c * colGap,
          y: startY + r * rowGap,
          r: 6,
          flash: 0
        });
      }
    }
  }

  setAimX(clientX) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.width / rect.width;
    const x = (clientX - rect.left) * scaleX;
    this.hoveredX = Math.max(36, Math.min(this.width - 36, x));
  }

  dropMarble(customX = null) {
    if (this.items.length < 2) return;
    const baseX = customX !== null ? customX : this.hoveredX;
    const jitter = (Math.random() - 0.5) * 14;
    this.marble = {
      x: Math.max(36, Math.min(this.width - 36, baseX + jitter)),
      y: 28,
      vx: (Math.random() - 0.5) * 45,
      vy: 30,
      r: 11,
      trail: []
    };
  }

  spawnConfetti(x, y, color) {
    for (let i = 0; i < 32; i++) {
      const angle = -Math.PI + Math.random() * Math.PI;
      const speed = 120 + Math.random() * 240;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 4 + Math.random() * 4,
        color: i % 2 === 0 ? color : '#fbbf24',
        life: 1.0
      });
    }
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.032, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  update(dt) {
    for (const peg of this.pegs) {
      if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 3.5);
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.1;
      if (p.life <= 0) this.confetti.splice(i, 1);
    }

    if (!this.marble) return;

    const m = this.marble;
    m.trail.push({ x: m.x, y: m.y });
    if (m.trail.length > 14) m.trail.shift();

    m.vy += this.gravity * dt;
    m.vx *= this.drag;
    m.vy *= this.drag;
    m.x += m.vx * dt;
    m.y += m.vy * dt;

    // Side wall bounce
    if (m.x - m.r < 14) {
      m.x = 14 + m.r;
      m.vx = Math.abs(m.vx) * this.restitution;
    } else if (m.x + m.r > this.width - 14) {
      m.x = this.width - 14 - m.r;
      m.vx = -Math.abs(m.vx) * this.restitution;
    }

    // Peg circle-circle collision
    for (const peg of this.pegs) {
      const dx = m.x - peg.x;
      const dy = m.y - peg.y;
      const distSq = dx * dx + dy * dy;
      const minDist = m.r + peg.r;

      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Separate overlap
        const overlap = minDist - dist;
        m.x += nx * overlap;
        m.y += ny * overlap;

        // Reflect velocity along normal
        const dot = m.vx * nx + m.vy * ny;
        if (dot < 0) {
          m.vx = (m.vx - 2 * dot * nx) * this.restitution + (Math.random() - 0.5) * 18;
          m.vy = (m.vy - 2 * dot * ny) * this.restitution;
          peg.flash = 1.0;
          this.audio.playPegHit(Math.hypot(m.vx, m.vy));
        }
      }
    }

    // Slot divider collision & landing check
    const slotTop = this.height - this.slotHeight;
    if (m.y + m.r >= slotTop + 14) {
      const count = Math.max(2, this.items.length);
      const slotW = (this.width - 28) / count;
      const idx = Math.max(0, Math.min(count - 1, Math.floor((m.x - 14) / slotW)));
      const winner = this.items[idx];
      const color = this.palette[idx % this.palette.length];

      this.spawnConfetti(m.x, slotTop, color);
      this.audio.playWinFanfare();
      this.marble = null;
      if (this.onWin && winner) this.onWin(winner, idx);
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Subtle background grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 32; x < this.width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    // Aim guide at top
    if (!this.marble) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(this.hoveredX, 16);
      ctx.lineTo(this.hoveredX, 68);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(this.hoveredX, 24, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw pegs
    for (const peg of this.pegs) {
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2);
      if (peg.flash > 0) {
        ctx.fillStyle = `rgba(56, 189, 248, ${0.45 + peg.flash * 0.55})`;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14 * peg.flash;
      } else {
        ctx.fillStyle = '#475569';
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Draw bottom slots
    const count = Math.max(2, this.items.length);
    const slotTop = this.height - this.slotHeight;
    const innerW = this.width - 28;
    const slotW = innerW / count;

    for (let i = 0; i < count; i++) {
      const sx = 14 + i * slotW;
      const color = this.palette[i % this.palette.length];

      ctx.fillStyle = `${color}22`;
      ctx.fillRect(sx + 2, slotTop, slotW - 4, this.slotHeight - 10);

      ctx.fillStyle = color;
      ctx.fillRect(sx + 2, slotTop, slotW - 4, 4);

      // Slot label
      ctx.fillStyle = '#f8fafc';
      ctx.font = count > 6 ? '600 11px Pretendard, sans-serif' : '700 13px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = this.items[i] || '';
      const maxChars = count > 7 ? 4 : count > 5 ? 6 : 9;
      const clipped = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
      ctx.fillText(clipped, sx + slotW / 2, slotTop + this.slotHeight / 2);
    }

    // Draw marble + trail
    if (this.marble) {
      const m = this.marble;
      for (let i = 0; i < m.trail.length; i++) {
        const pt = m.trail[i];
        const alpha = ((i + 1) / m.trail.length) * 0.35;
        ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, m.r * ((i + 1) / m.trail.length) * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw confetti
    for (const p of this.confetti) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}

window.PinDropEngine = PinDropEngine;
