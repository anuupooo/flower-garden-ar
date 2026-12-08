/**
 * Surface-blooming persistent garden branches:
 * Pull your finger up to grow colorful leaf branches & flowers from the bottom
 * surface of the screen — release or move away and they stay planted there!
 */

import { GARDEN_PALETTES } from './sprites.js';

const FINGER_SPECS = [
  { name: 'thumb', mcp: 2, pip: 3, tip: 4, isThumb: true },
  { name: 'index', mcp: 5, pip: 6, tip: 8, isThumb: false },
  { name: 'middle', mcp: 9, pip: 10, tip: 12, isThumb: false },
  { name: 'ring', mcp: 13, pip: 14, tip: 16, isThumb: false },
  { name: 'pinky', mcp: 17, pip: 18, tip: 20, isThumb: false },
];

export const COLOR_MODES = [
  { id: 'rainbow', label: 'Rainbow', indices: [0, 1, 2, 3, 4, 5, 6, 7] },
  { id: 'pastel', label: 'Pastel', indices: [0, 4, 1, 3, 7] },
  { id: 'warm', label: 'Sunset', indices: [2, 5, 3, 6, 0] },
  { id: 'cool', label: 'Enchanted', indices: [1, 4, 7, 6, 0] },
];

const MAX_PLANTED_BRANCHES = 45;

export class LeafBranchSystem {
  constructor() {
    this.planted = []; // All surface-rooted branches that stay in the garden
    this.trackers = new Map(); // Per-finger pull gesture state
    this.petals = [];
    this.time = 0;
    this.colorModeIdx = 0;
    this.paletteSeq = 0;
    this.stageW = 1280;
    this.stageH = 720;

    // Full-hand impression clear state
    this.clearCharge = 0;
    this.clearCooldown = false;
    this.openPalmPos = null;
    this.clearedFlashTimer = 0;
  }

  resize(w, h) {
    if (w <= 0 || h <= 0) return;
    if (this.stageW > 0 && this.stageH > 0) {
      const sx = w / this.stageW;
      const sy = h / this.stageH;
      for (const b of this.planted) {
        b.rootX *= sx;
        b.tipX *= sx;
        b.height *= sy;
        b.targetHeight *= sy;
      }
    }
    this.stageW = w;
    this.stageH = h;
  }

  clear() {
    for (const b of this.planted) {
      this._spawnLeafBurst(b.tipX, Math.max(40, this.stageH - b.height), b.palette, 4);
    }
    this.planted = [];
    this.trackers.clear();
  }

  cycleColorMode() {
    this.colorModeIdx = (this.colorModeIdx + 1) % COLOR_MODES.length;
    return COLOR_MODES[this.colorModeIdx];
  }

  getColorMode() {
    return COLOR_MODES[this.colorModeIdx];
  }

  _nextPalette() {
    const mode = COLOR_MODES[this.colorModeIdx];
    const idx = mode.indices[this.paletteSeq % mode.indices.length];
    this.paletteSeq += 1;
    return GARDEN_PALETTES[idx % GARDEN_PALETTES.length];
  }

  /**
   * Charge & trigger garden clear when a full 5-finger open hand impression is held.
   */
  updateFullHandClear(dt, openPalm, hasAnythingToClear, onCleared) {
    const clampedDt = Math.min(dt, 0.05);
    if (this.clearedFlashTimer > 0) {
      this.clearedFlashTimer = Math.max(0, this.clearedFlashTimer - clampedDt);
    }

    if (!openPalm) {
      this.clearCharge = Math.max(0, this.clearCharge - clampedDt * 3.0);
      this.clearCooldown = false;
      this.openPalmPos = null;
      return;
    }

    this.openPalmPos = openPalm;
    if (this.clearCooldown || !hasAnythingToClear) {
      this.clearCharge = 0;
      return;
    }

    this.clearCharge = Math.min(1, this.clearCharge + clampedDt / 0.65);
    if (this.clearCharge >= 1) {
      this.clear();
      onCleared?.();
      this.clearCharge = 0;
      this.clearCooldown = true;
      this.clearedFlashTimer = 1.5;
    }
  }

  /**
   * Update finger-pull gestures and all planted garden branches.
   * `activeFingers`: array of { key, fingerIndex, tip: {x, y}, handScale }
   */
  update(dt, activeFingers) {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;
    const seenKeys = new Set();

    for (const f of activeFingers) {
      seenKeys.add(f.key);
      let tr = this.trackers.get(f.key);

      if (!tr) {
        tr = {
          lastX: f.tip.x,
          lastY: f.tip.y,
          pullStartY: f.tip.y,
          activeBranch: null,
          highestY: f.tip.y,
          missingTime: 0,
        };
        this.trackers.set(f.key, tr);
        continue;
      }

      tr.missingTime = 0;
      const dy = f.tip.y - tr.lastY;
      const dx = f.tip.x - tr.lastX;

      if (!tr.activeBranch) {
        // Reset pull origin if finger moved downward
        if (dy > 2.5) {
          tr.pullStartY = f.tip.y;
        }
        const upwardPull = tr.pullStartY - f.tip.y;

        // Finger pulled upward! Bloom a new branch right from the bottom surface
        if (upwardPull >= 18) {
          // Avoid spawning right on top of another active pull on the same hand
          const tooClose = this.planted.some(
            (b) => !b.locked && Math.abs(b.rootX - f.tip.x) < 34
          );
          if (!tooClose) {
            const branch = this._createSurfaceBranch(f.tip.x, f.tip.y);
            tr.activeBranch = branch;
            tr.highestY = f.tip.y;
          } else {
            tr.pullStartY = f.tip.y;
          }
        }
      } else {
        const b = tr.activeBranch;
        if (f.tip.y < tr.highestY) {
          tr.highestY = f.tip.y;
        }

        // Release and leave planted if finger lowers > 36px or drifts far sideways
        const droppedDown = f.tip.y - tr.highestY > 36;
        const driftedAway = Math.abs(f.tip.x - b.tipX) > 110;

        if (droppedDown || driftedAway) {
          b.locked = true;
          tr.activeBranch = null;
          tr.pullStartY = f.tip.y;
          this._spawnLeafBurst(b.tipX, this.stageH - b.height, b.palette, 6);
        } else {
          // Pull branch taller as finger rises toward the top of the screen
          const desiredH = Math.max(70, this.stageH - f.tip.y);
          b.targetHeight = Math.max(b.targetHeight, Math.min(this.stageH * 0.9, desiredH));
          // Gently lean branch tip toward finger X (capped so stem looks rooted)
          const maxLean = Math.min(130, b.targetHeight * 0.35);
          const lean = Math.max(-maxLean, Math.min(maxLean, f.tip.x - b.rootX));
          b.targetTipX = b.rootX + lean;
          b.fingerTip = { x: f.tip.x, y: f.tip.y };
        }
      }

      tr.lastX = f.tip.x;
      tr.lastY = f.tip.y;
      if (Math.hypot(dx, dy) > 160) {
        tr.pullStartY = f.tip.y;
      }
    }

    // Lock branches whose pulling finger left frame or curled closed
    for (const [key, tr] of this.trackers.entries()) {
      if (seenKeys.has(key)) continue;
      tr.missingTime += clampedDt;
      if (tr.missingTime > 0.14) {
        if (tr.activeBranch) {
          tr.activeBranch.locked = true;
          tr.activeBranch.fingerTip = null;
          tr.activeBranch = null;
        }
        this.trackers.delete(key);
      }
    }

    // Smoothly animate all planted branches (both actively pulled and staying planted!)
    for (const b of this.planted) {
      const growRate = b.locked ? 7 : 12;
      b.height += (b.targetHeight - b.height) * Math.min(1, clampedDt * growRate);
      b.tipX += (b.targetTipX - b.tipX) * Math.min(1, clampedDt * 10);
      b.bloomProgress = Math.min(1, b.bloomProgress + clampedDt * 3.8);

      // Dynamically generate extra leaf nodes as the user pulls the branch higher!
      const desiredNodes = Math.max(3, Math.floor(b.height / 44));
      while (b.nodes.length < desiredNodes && b.nodes.length < 18) {
        const i = b.nodes.length;
        const flowerTypes = ['lily', 'rose', 'tulip'];
        b.nodes.push({
          t: Math.min(0.92, 0.14 + i * 0.085),
          side: i % 2 === 0 ? -1 : 1,
          size: 15 + (i % 3) * 4,
          hasTwig: i % 2 === 1,
          hasFlower: i >= 1 && i % 2 === 0,
          flowerType: flowerTypes[(b.paletteSeqSeed + i) % flowerTypes.length],
          birthTime: this.time,
          colorIdx: i,
        });
      }
    }

    // Update floating petals
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i];
      p.x += (p.vx + Math.sin(this.time * 2.5 + p.seed) * 14) * clampedDt;
      p.y += p.vy * clampedDt;
      p.rot += p.rotSpeed * clampedDt;
      p.life -= p.decay * clampedDt;
      if (p.life <= 0) this.petals.splice(i, 1);
    }
  }

  _createSurfaceBranch(fingerX, fingerY) {
    const rootX = Math.max(32, Math.min(this.stageW - 32, fingerX));
    const palette = this._nextPalette();
    const flowerTypes = ['lily', 'rose', 'tulip'];
    const seq = this.paletteSeq;
    const initialH = Math.max(72, Math.min(this.stageH * 0.88, this.stageH - fingerY));

    const branch = {
      id: seq,
      rootX,
      tipX: rootX,
      targetTipX: rootX,
      height: 16,
      targetHeight: initialH,
      bloomProgress: 0.05,
      locked: false,
      palette,
      paletteSeqSeed: seq,
      crownFlower:
        seq % 2 === 0 ? palette.preferredFlower : flowerTypes[seq % flowerTypes.length],
      curveSign: seq % 2 === 0 ? 1 : -1,
      seed: Math.random() * 100,
      nodes: [],
      fingerTip: { x: fingerX, y: fingerY },
    };

    this.planted.push(branch);
    if (this.planted.length > MAX_PLANTED_BRANCHES) {
      const removed = this.planted.shift();
      // Detach if any tracker held it
      for (const tr of this.trackers.values()) {
        if (tr.activeBranch === removed) tr.activeBranch = null;
      }
    }

    // Sprout burst right at the bottom soil surface!
    this._spawnLeafBurst(rootX, this.stageH - 8, palette, 7);
    return branch;
  }

  _spawnLeafBurst(x, y, palette, count) {
    const colors = [...palette.flowerColors, ...palette.leaves];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
      const spd = 30 + Math.random() * 50;
      this.petals.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        size: 4 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4,
        life: 1,
        decay: 0.95 + Math.random() * 0.5,
        seed: Math.random() * 20,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  getActiveCount() {
    return this.planted.length;
  }

  getBloomTargets() {
    const targets = [];
    for (let i = 0; i < this.planted.length; i++) {
      const b = this.planted[i];
      targets.push({ x: b.tipX, y: this.stageH - b.height });
    }
    return targets;
  }

  draw(ctx, sprites) {
    // 1. Draw subtle glowing garden surface strip along bottom edge of screen
    this._drawGardenSurface(ctx);

    // 2. Draw all planted + actively growing surface leaf branches
    for (let i = 0; i < this.planted.length; i++) {
      this._drawBranch(ctx, this.planted[i], sprites);
    }

    // 3. Draw floating petals
    if (this.petals.length > 0) {
      ctx.save();
      for (const p of this.petals) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life * 0.9);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Draw full-hand impression clear charge ring or cleared confirmation
    if (this.openPalmPos && this.clearCharge > 0.04) {
      const { x, y, radius } = this.openPalmPos;
      const r = Math.max(38, Math.min(72, radius));
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffd479';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.clearCharge);
      ctx.stroke();

      ctx.fillStyle = 'rgba(18, 32, 24, 0.78)';
      ctx.beginPath();
      ctx.roundRect(x - 95, y + r + 10, 190, 26, 13);
      ctx.fill();

      ctx.fillStyle = '#fff5d6';
      ctx.font = '700 12px Quicksand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Hold full hand to clear garden', x, y + r + 27);
      ctx.restore();
    }

    if (this.clearedFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.clearedFlashTimer * 1.4);
      ctx.fillStyle = 'rgba(18, 34, 25, 0.84)';
      ctx.beginPath();
      ctx.roundRect(this.stageW * 0.5 - 95, this.stageH * 0.48 - 20, 190, 40, 20);
      ctx.fill();
      ctx.fillStyle = '#ffe299';
      ctx.font = '700 15px Quicksand, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ Garden Cleared!', this.stageW * 0.5, this.stageH * 0.48 + 5);
      ctx.restore();
    }
  }

  _drawGardenSurface(ctx) {
    const h = this.stageH;
    const w = this.stageW;
    ctx.save();
    const grad = ctx.createLinearGradient(0, h - 38, 0, h);
    grad.addColorStop(0, 'rgba(30, 88, 52, 0)');
    grad.addColorStop(0.55, 'rgba(34, 102, 58, 0.38)');
    grad.addColorStop(1, 'rgba(20, 68, 38, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - 38, w, 38);

    // Soft glowing moss rim line
    ctx.strokeStyle = 'rgba(130, 238, 170, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h - 3);
    ctx.lineTo(w, h - 3);
    ctx.stroke();
    ctx.restore();
  }

  _drawBranch(ctx, b, sprites) {
    if (b.height < 8) return;

    const pal = b.palette;
    const sway = Math.sin(this.time * 2.1 + b.seed) * Math.min(14, b.height * 0.045);
    const start = { x: b.rootX, y: this.stageH - 2 };
    const end = { x: b.tipX + sway, y: Math.max(24, this.stageH - b.height) };

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const curveAmp = Math.min(28, b.height * 0.12) * b.curveSign;

    const ctrl1 = {
      x: start.x + dx * 0.32 + curveAmp,
      y: start.y + dy * 0.35,
    };
    const ctrl2 = {
      x: start.x + dx * 0.7 - curveAmp * 0.75 + sway * 0.5,
      y: start.y + dy * 0.72,
    };

    ctx.save();

    // Subtle root glow at the surface
    ctx.fillStyle = pal.glow;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.ellipse(start.x, start.y, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Main curving stem with crisp dark outline for high visual definition
    ctx.lineCap = 'round';
    const stemW = Math.max(4.5, Math.min(8.5, 4 + b.height * 0.01));
    ctx.strokeStyle = '#14331d';
    ctx.lineWidth = stemW + 2.5;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(ctrl1.x, ctrl1.y, ctrl2.x, ctrl2.y, end.x, end.y);
    ctx.stroke();

    ctx.strokeStyle = pal.stem;
    ctx.lineWidth = stemW;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(ctrl1.x, ctrl1.y, ctrl2.x, ctrl2.y, end.x, end.y);
    ctx.stroke();

    // Bright stem highlight
    ctx.strokeStyle = pal.stemHighlight;
    ctx.lineWidth = Math.max(1.8, stemW * 0.38);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(ctrl1.x, ctrl1.y, ctrl2.x, ctrl2.y, end.x, end.y);
    ctx.stroke();

    // Draped tinted ivy vine along the lower-mid stem
    const vineSprite = sprites?.variants?.vines?.[pal.id];
    if (vineSprite && b.height > 75) {
      const midPt = cubicPoint(start, ctrl1, ctrl2, end, 0.48);
      const stemAngle = Math.atan2(end.y - start.y, end.x - start.x) + Math.PI / 2;
      const vineH = Math.min(b.height * 0.72, 280);
      const vineW = vineH * (vineSprite.width / vineSprite.height) * 1.4;
      ctx.save();
      ctx.translate(midPt.x, midPt.y);
      ctx.rotate(stemAngle);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(vineSprite, -vineW / 2, -vineH / 2, vineW, vineH);
      ctx.restore();
    }

    // Unfurl dynamic leaves, side twigs, and side blossoms along the pulled height
    const maxNodesVisible = b.nodes.length;
    for (let i = 0; i < maxNodesVisible; i++) {
      const node = b.nodes[i];
      const t = Math.min(0.9, (i + 0.6) / (maxNodesVisible + 0.8));
      const grow = easeOutBack(clamp01((this.time - node.birthTime) * 4.5));
      if (grow <= 0.02) continue;

      const pt = cubicPoint(start, ctrl1, ctrl2, end, t);
      const tang = cubicTangent(start, ctrl1, ctrl2, end, t);
      const baseAngle = Math.atan2(tang.y, tang.x);
      const leafAngle =
        baseAngle + node.side * (0.78 + Math.sin(this.time * 2.4 + i + b.seed) * 0.06);
      const leafColor = pal.leaves[node.colorIdx % pal.leaves.length];
      const leafSize = node.size * grow;

      if (node.hasTwig) {
        const twigLen = 28 * grow;
        const tx = pt.x + Math.cos(leafAngle) * twigLen;
        const ty = pt.y + Math.sin(leafAngle) * twigLen;
        ctx.strokeStyle = pal.stem;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        this._drawLeaf(
          ctx,
          tx,
          ty,
          leafAngle - node.side * 0.35,
          leafSize * 0.88,
          pal.leaves[(node.colorIdx + 1) % pal.leaves.length],
          pal.stem
        );

        if (node.hasFlower) {
          const flSprite = sprites?.variants?.flowers?.[pal.id]?.[node.flowerType];
          if (flSprite) {
            const fh = 34 * grow;
            const fw = fh * (flSprite.width / flSprite.height);
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(leafAngle + Math.PI / 2);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(flSprite, -fw / 2, -fh * 0.9, fw, fh);
            ctx.restore();
          }
        }
      }

      this._drawLeaf(ctx, pt.x, pt.y, leafAngle, leafSize, leafColor, pal.stem);
    }

    // Crown flower at the top of the branch
    const crownSprite = sprites?.variants?.flowers?.[pal.id]?.[b.crownFlower];
    const crownScale = easeOutBack(b.bloomProgress);
    if (crownSprite && crownScale > 0.04) {
      const fh = Math.min(76, 42 + b.height * 0.08) * crownScale;
      const fw = fh * (crownSprite.width / crownSprite.height);
      ctx.save();
      ctx.translate(end.x, end.y);
      ctx.rotate(sway * 0.015);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(crownSprite, -fw / 2, -fh * 0.88, fw, fh);
      ctx.restore();
    }

    // Subtle sparkle pull ring while finger is actively pulling this branch upward
    if (!b.locked && b.fingerTip) {
      ctx.strokeStyle = pal.flowerColors[0];
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(b.fingerTip.x, b.fingerTip.y, 11 + Math.sin(this.time * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawLeaf(ctx, x, y, angle, size, fillColor, strokeColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.55, -size * 0.5, size, 0);
    ctx.quadraticCurveTo(size * 0.55, size * 0.5, 0, 0);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = '#122e1b';
    ctx.stroke();

    // Defined leaf midrib vein & inner highlight
    ctx.beginPath();
    ctx.moveTo(size * 0.1, 0);
    ctx.lineTo(size * 0.86, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    void strokeColor;
    ctx.restore();
  }
}

/**
 * Detect a full 5-finger open hand impression (all 5 fingers extended & spread wide).
 */
export function detectFullOpenHand(handLandmarksList, projectFn) {
  if (!handLandmarksList || handLandmarksList.length === 0) return null;

  for (let h = 0; h < handLandmarksList.length; h++) {
    const lm = handLandmarksList[h];
    const wrist = projectFn(lm[0]);
    const indexMcp = projectFn(lm[5]);
    const middleMcp = projectFn(lm[9]);
    const pinkyMcp = projectFn(lm[17]);
    const handScale = Math.max(40, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));

    let extendedCount = 0;
    for (let f = 0; f < FINGER_SPECS.length; f++) {
      const spec = FINGER_SPECS[f];
      const mcp = projectFn(lm[spec.mcp]);
      const pip = projectFn(lm[spec.pip]);
      const tip = projectFn(lm[spec.tip]);

      if (spec.isThumb) {
        const dTipPinky = Math.hypot(tip.x - pinkyMcp.x, tip.y - pinkyMcp.y);
        const dPipPinky = Math.hypot(pip.x - pinkyMcp.x, pip.y - pinkyMcp.y);
        const dTipIdx = Math.hypot(tip.x - indexMcp.x, tip.y - indexMcp.y);
        if (dTipPinky > dPipPinky * 1.08 && dTipIdx > handScale * 0.36) {
          extendedCount++;
        }
      } else {
        const dTipW = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
        const dPipW = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
        const dMcpW = Math.hypot(mcp.x - wrist.x, mcp.y - wrist.y);
        if (dTipW > dPipW * 1.12 && dTipW > dMcpW * 1.32) {
          extendedCount++;
        }
      }
    }

    if (extendedCount === 5) {
      const idxTip = projectFn(lm[8]);
      const pinkyTip = projectFn(lm[20]);
      const spread = Math.hypot(idxTip.x - pinkyTip.x, idxTip.y - pinkyTip.y);
      if (spread > handScale * 0.62) {
        return {
          handIndex: h,
          x: (wrist.x + middleMcp.x) * 0.5,
          y: (wrist.y + middleMcp.y) * 0.5,
          radius: handScale * 0.55,
        };
      }
    }
  }
  return null;
}

/**
 * Extract extended fingers from MediaPipe HandLandmarker results.
 * Prioritizes extended fingers so pulling a finger up blooms a branch from the screen surface.
 */
export function extractRaisedFingers(handLandmarksList, projectFn, skipHandIndex = -1) {
  const active = [];
  if (!handLandmarksList || handLandmarksList.length === 0) return active;

  for (let h = 0; h < handLandmarksList.length; h++) {
    if (h === skipHandIndex) continue;
    const lm = handLandmarksList[h];
    const wrist = projectFn(lm[0]);
    const middleMcp = projectFn(lm[9]);
    const pinkyMcp = projectFn(lm[17]);
    const handScale = Math.max(40, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));

    for (let f = 0; f < FINGER_SPECS.length; f++) {
      const spec = FINGER_SPECS[f];
      const mcp = projectFn(lm[spec.mcp]);
      const pip = projectFn(lm[spec.pip]);
      const tip = projectFn(lm[spec.tip]);

      const distTipWrist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
      const distPipWrist = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);

      let isExtended = false;
      if (spec.isThumb) {
        const distTipPinky = Math.hypot(tip.x - pinkyMcp.x, tip.y - pinkyMcp.y);
        const distPipPinky = Math.hypot(pip.x - pinkyMcp.x, pip.y - pinkyMcp.y);
        isExtended = tip.y < mcp.y && distTipPinky > distPipPinky * 1.08;
      } else {
        isExtended =
          tip.y < pip.y - handScale * 0.04 &&
          distTipWrist > distPipWrist * 1.07 &&
          mcp.y - tip.y > handScale * 0.16;
      }

      if (isExtended) {
        active.push({
          key: `h${h}_f${f}`,
          fingerIndex: f,
          tip,
          handScale,
        });
      }
    }
  }
  return active;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp01(t);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function cubicTangent(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return {
    x: 3 * mt * mt * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * mt * mt * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}
