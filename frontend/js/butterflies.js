/**
 * Animated multi-colored butterflies gliding in the background.
 */

const BUTTERFLY_THEMES = [
  { name: 'morpho', primary: '#4ec5ff', secondary: '#a6e4ff', accent: '#ffffff', edge: '#153a5e' },
  { name: 'sakura', primary: '#ff7fb6', secondary: '#ffc4de', accent: '#fff5fa', edge: '#692140' },
  { name: 'monarch', primary: '#ff9636', secondary: '#ffd06b', accent: '#fff4d4', edge: '#4a2208' },
  { name: 'amethyst', primary: '#b57aff', secondary: '#dec2ff', accent: '#f9f2ff', edge: '#3b1c66' },
  { name: 'jade', primary: '#4fe3a6', secondary: '#a8f7d6', accent: '#f2fff9', edge: '#164d36' },
  { name: 'lemon', primary: '#ffe259', secondary: '#fff2a6', accent: '#ffffff', edge: '#5c4b0e' },
];

export class ButterflySystem {
  constructor(count = 16) {
    this.butterflies = [];
    this.sparkles = [];
    this.count = count;
    this.width = 1280;
    this.height = 720;
    this._init();
  }

  _init() {
    this.butterflies = [];
    for (let i = 0; i < this.count; i++) {
      this.butterflies.push(this._spawnButterfly(i));
    }
  }

  _spawnButterfly(index) {
    const theme = BUTTERFLY_THEMES[index % BUTTERFLY_THEMES.length];
    const depth = 0.48 + Math.random() * 0.58; // depth scaling for background parallax
    const angle = Math.random() * Math.PI * 2;
    const speed = (28 + Math.random() * 44) * depth;
    return {
      x: Math.random() * this.width,
      y: Math.random() * this.height * 0.88 + this.height * 0.04,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55,
      targetAngle: angle,
      turnTimer: Math.random() * 2.5,
      wingPhase: Math.random() * Math.PI * 2,
      wingSpeed: 9 + Math.random() * 6,
      size: (13 + Math.random() * 11) * depth,
      depth,
      theme,
      sparkleCooldown: Math.random() * 0.35,
    };
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    if (this.width > 0 && this.height > 0) {
      const sx = width / this.width;
      const sy = height / this.height;
      for (const b of this.butterflies) {
        b.x *= sx;
        b.y *= sy;
      }
    }
    this.width = width;
    this.height = height;
  }

  update(dt, bloomTargets = []) {
    const w = this.width;
    const h = this.height;
    const clampedDt = Math.min(dt, 0.05);

    for (const b of this.butterflies) {
      b.wingPhase += clampedDt * b.wingSpeed;
      b.turnTimer -= clampedDt;

      // Occasionally pick a new gentle wandering direction or drift toward a blooming flower
      if (b.turnTimer <= 0) {
        b.turnTimer = 1.2 + Math.random() * 2.6;
        if (bloomTargets.length > 0 && Math.random() < 0.45) {
          const target = bloomTargets[Math.floor(Math.random() * bloomTargets.length)];
          const dx = target.x + (Math.random() - 0.5) * 140 - b.x;
          const dy = target.y + (Math.random() - 0.5) * 110 - b.y;
          b.targetAngle = Math.atan2(dy, dx);
        } else {
          b.targetAngle += (Math.random() - 0.5) * 1.9;
        }
      }

      // Soft boundary steering so butterflies stay nicely inside the visible garden
      const margin = 75;
      if (b.x < margin) b.targetAngle = (Math.random() - 0.5) * 0.9;
      else if (b.x > w - margin) b.targetAngle = Math.PI + (Math.random() - 0.5) * 0.9;
      if (b.y < margin) b.targetAngle = Math.PI * 0.5 + (Math.random() - 0.5) * 0.9;
      else if (b.y > h - margin * 1.4) b.targetAngle = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.9;

      const speed = (34 + 14 * Math.sin(b.wingPhase * 0.25)) * b.depth;
      const desiredVx = Math.cos(b.targetAngle) * speed;
      const desiredVy = Math.sin(b.targetAngle) * speed * 0.72;

      const steer = Math.min(1, clampedDt * 2.2);
      b.vx += (desiredVx - b.vx) * steer;
      b.vy += (desiredVy - b.vy) * steer;

      b.x += b.vx * clampedDt;
      b.y += (b.vy + Math.sin(b.wingPhase) * 10 * b.depth) * clampedDt;

      // Trail soft glowing pollen motes
      b.sparkleCooldown -= clampedDt;
      if (b.sparkleCooldown <= 0) {
        b.sparkleCooldown = 0.22 + Math.random() * 0.35;
        this.sparkles.push({
          x: b.x + (Math.random() - 0.5) * 6,
          y: b.y + (Math.random() - 0.5) * 6,
          vy: 6 + Math.random() * 10,
          life: 1.0,
          decay: 0.75 + Math.random() * 0.55,
          radius: 1.3 + Math.random() * 1.8 * b.depth,
          color: b.theme.secondary,
        });
      }
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.y += s.vy * clampedDt;
      s.life -= s.decay * clampedDt;
      if (s.life <= 0) {
        this.sparkles.splice(i, 1);
      }
    }
  }

  draw(ctx, minDepth = 0, maxDepth = 2) {
    // Draw sparkles first
    ctx.save();
    for (const s of this.sparkles) {
      ctx.globalAlpha = Math.max(0, s.life * 0.72);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (const b of this.butterflies) {
      if (b.depth < minDepth || b.depth > maxDepth) continue;
      this._drawButterfly(ctx, b);
    }
  }

  _drawButterfly(ctx, b) {
    const flap = Math.abs(Math.cos(b.wingPhase));
    const wingSpread = 0.22 + 0.78 * flap; // 3D wing foreshortening
    const heading = Math.atan2(b.vy, b.vx);
    const tilt = Math.sin(heading) * 0.25 + (b.vx >= 0 ? 0.16 : -0.16);
    const s = b.size;
    const { primary, secondary, accent, edge } = b.theme;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(tilt);
    ctx.globalAlpha = 0.86 + 0.14 * b.depth;

    // Draw Left & Right Wing Pairs symmetrically
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * wingSpread, 1);

      // Upper forewing
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.1);
      ctx.bezierCurveTo(s * 0.55, -s * 1.1, s * 1.45, -s * 0.85, s * 1.18, -s * 0.05);
      ctx.bezierCurveTo(s * 0.95, s * 0.22, s * 0.35, s * 0.15, 0, s * 0.06);
      ctx.closePath();
      ctx.fillStyle = primary;
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, s * 0.1);
      ctx.strokeStyle = edge;
      ctx.stroke();

      // Upper wing inner shimmer
      ctx.beginPath();
      ctx.ellipse(s * 0.62, -s * 0.42, s * 0.34, s * 0.2, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = secondary;
      ctx.fill();

      // Wingtip highlight dot
      ctx.beginPath();
      ctx.arc(s * 0.94, -s * 0.46, s * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      // Lower hindwing
      ctx.beginPath();
      ctx.moveTo(0, s * 0.05);
      ctx.bezierCurveTo(s * 0.8, s * 0.15, s * 1.05, s * 0.72, s * 0.52, s * 0.95);
      ctx.bezierCurveTo(s * 0.22, s * 1.04, s * 0.04, s * 0.62, 0, s * 0.32);
      ctx.closePath();
      ctx.fillStyle = secondary;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, s * 0.09);
      ctx.strokeStyle = edge;
      ctx.stroke();

      // Lower wing spot
      ctx.beginPath();
      ctx.arc(s * 0.46, s * 0.56, s * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.restore();
    }

    // Body + antennae
    ctx.shadowBlur = 0;
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.08, s * 0.11, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, s * 0.06);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.28);
      ctx.quadraticCurveTo(side * s * 0.22, -s * 0.65, side * s * 0.35, -s * 0.62);
      ctx.stroke();
    }

    ctx.restore();
  }
}
