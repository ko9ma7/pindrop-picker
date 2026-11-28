/**
 * PinDropEngine: 2D Plinko physics + Canvas renderer + Confetti + Chaos Bumpers & Blind Mode
 */
class PinDropEngine {
  constructor(canvas, audio, onWin) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.onWin = onWin;

    this.width = canvas.width;
    this.slotHeight = 76;
    this.gravity = 960;
    this.restitution = 0.62;
    this.drag = 0.998;

    this.config = {
      boardRows: 8,
      blindMode: false,
      randomDrop: false,
      chaosMode: false
    };

    this.items = [];
    this.palette = [
      '#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#34d399',
      '#fb7185', '#60a5fa', '#f97316', '#2dd4bf', '#c084fc'
    ];

    this.pegs = [];
    this.bumpers = [];
    this.marble = null;
    this.confetti = [];
    this.hoveredX = this.width / 2;
    this.revealed = true;
    this.windPhase = 0;
    this.lastTime = 0;
    this.rafId = null;

    this.applyBoardSize();
  }

  setItems(items) {
    this.items = [...items];
  }

  setConfig(partial) {
    const prevRows = this.config.boardRows;
    const prevChaos = this.config.chaosMode;
    this.config = { ...this.config, ...partial };
    if (partial.blindMode !== undefined) {
      this.revealed = !this.config.blindMode;
    }
    if (prevRows !== this.config.boardRows || prevChaos !== this.config.chaosMode) {
      this.marble = null;
      this.applyBoardSize();
    }
  }

  applyBoardSize() {
    const rows = this.config.boardRows;
    this.height = 176 + rows * 48;
    this.canvas.height = this.height;
    this.buildPegs();
    this.buildBumpers();
  }

  buildPegs() {
    this.pegs = [];
    const rows = this.config.boardRows;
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

  buildBumpers() {
    this.bumpers = [];
    if (!this.config.chaosMode) return;

    const midY = 86 + Math.floor(this.config.boardRows * 0.45) * 48 + 24;
    this.bumpers.push(
      { x: this.width * 0.3, y: midY, r: 16, flash: 0 },
      { x: this.width * 0.7, y: midY, r: 16, flash: 0 }
    );
    if (this.config.boardRows >= 12) {
      const lowerY = 86 + Math.floor(this.config.boardRows * 0.75) * 48 + 24;
      this.bumpers.push({ x: this.width * 0.5, y: lowerY, r: 18, flash: 0 });
    }
  }

  setAimX(clientX) {
    if (this.config.randomDrop) return;
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.width / rect.width;
    const x = (clientX - rect.left) * scaleX;
    this.hoveredX = Math.max(36, Math.min(this.width - 36, x));
  }

  dropMarble() {
    if (this.items.length < 2) return;
    if (this.config.blindMode) {
      this.revealed = false;
    }

    let startX;
    let initVx;
    if (this.config.randomDrop) {
      startX = 48 + Math.random() * (this.width - 96);
      initVx = (Math.random() - 0.5) * 200;
    } else {
      const jitter = (Math.random() - 0.5) * 16;
      startX = Math.max(36, Math.min(this.width - 36, this.hoveredX + jitter));
      initVx = (Math.random() - 0.5) * 50;
    }

    this.marble = {
      x: startX,
      y: 28,
      vx: initVx,
      vy: 30,
      r: 11,
      trail: []
    };
  }

  spawnConfetti(x, y, color) {
    for (let i = 0; i < 36; i++) {
      const angle = -Math.PI + Math.random() * Math.PI;
      const speed = 120 + Math.random() * 250;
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

  resolveCircleCollision(m, body, restitution, extraJitter = 18) {
    const dx = m.x - body.x;
    const dy = m.y - body.y;
    const distSq = dx * dx + dy * dy;
    const minDist = m.r + body.r;

    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;

      const overlap = minDist - dist;
      m.x += nx * overlap;
      m.y += ny * overlap;

      const dot = m.vx * nx + m.vy * ny;
      if (dot < 0) {
        m.vx = (m.vx - 2 * dot * nx) * restitution + (Math.random() - 0.5) * extraJitter;
        m.vy = (m.vy - 2 * dot * ny) * restitution;
        body.flash = 1.0;
        this.audio.playPegHit(Math.hypot(m.vx, m.vy));
      }
    }
  }

  update(dt) {
    this.windPhase += dt * 2.4;

    for (const peg of this.pegs) {
      if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 3.5);
    }
    for (const b of this.bumpers) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 3.5);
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

    if (this.config.chaosMode) {
      const windX = Math.sin(this.windPhase) * 140;
      m.vx += windX * dt;
    }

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

    for (const peg of this.pegs) {
      this.resolveCircleCollision(m, peg, this.restitution, 20);
    }
    for (const bumper of this.bumpers) {
      this.resolveCircleCollision(m, bumper, 1.12, 60);
    }

    // Slot landing check
    const slotTop = this.height - this.slotHeight;
    if (m.y + m.r >= slotTop + 14) {
      const count = Math.max(2, this.items.length);
      const slotW = (this.width - 28) / count;
      const idx = Math.max(0, Math.min(count - 1, Math.floor((m.x - 14) / slotW)));
      const winner = this.items[idx];
      const color = this.palette[idx % this.palette.length];

      this.revealed = true;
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

    // Top aim guide or random drop zone
    if (!this.marble) {
      ctx.save();
      if (this.config.randomDrop) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([5, 4]);
        ctx.fillRect(40, 12, this.width - 80, 26);
        ctx.strokeRect(40, 12, this.width - 80, 26);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 12px Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎲 랜덤 투하 구역 (어디서 떨어질지 모름)', this.width / 2, 25);
      } else {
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
      }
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

    // Draw chaos bumpers
    for (const b of this.bumpers) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.flash > 0 ? '#f472b6' : 'rgba(244, 114, 182, 0.28)';
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#f472b6';
      ctx.shadowBlur = b.flash > 0 ? 18 : 6;
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Draw bottom slots (respecting blindMode)
    const count = Math.max(2, this.items.length);
    const slotTop = this.height - this.slotHeight;
    const innerW = this.width - 28;
    const slotW = innerW / count;
    const hideLabels = this.config.blindMode && !this.revealed;

    for (let i = 0; i < count; i++) {
      const sx = 14 + i * slotW;
      const color = hideLabels ? '#64748b' : this.palette[i % this.palette.length];

      ctx.fillStyle = `${color}22`;
      ctx.fillRect(sx + 2, slotTop, slotW - 4, this.slotHeight - 10);

      ctx.fillStyle = color;
      ctx.fillRect(sx + 2, slotTop, slotW - 4, 4);

      ctx.fillStyle = hideLabels ? '#94a3b8' : '#f8fafc';
      ctx.font = count > 6 ? '600 11px Pretendard, sans-serif' : '700 13px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (hideLabels) {
        ctx.fillText('???', sx + slotW / 2, slotTop + this.slotHeight / 2);
      } else {
        const label = this.items[i] || '';
        const maxChars = count > 7 ? 4 : count > 5 ? 6 : 9;
        const clipped = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
        ctx.fillText(clipped, sx + slotW / 2, slotTop + this.slotHeight / 2);
      }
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
