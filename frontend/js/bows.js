/**
 * Automatic twin head-bow renderer using MediaPipe FaceLandmarker.
 */

export class HeadBowSystem {
  constructor() {
    this.trackedFaces = [];
    this.sparkles = [];
    this.enabled = true;
    this.time = 0;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
  }

  /**
   * Update tracked faces from projected FaceLandmarker results.
   * Each entry in `detectedFaces` contains:
   *  { center, leftAnchor, rightAnchor, size, angle }
   */
  update(dt, detectedFaces) {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;

    const usedExisting = new Set();
    const nextTracked = [];

    for (const det of detectedFaces) {
      // Match to closest existing face to keep smooth tracking and avoid pop-in flicker
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < this.trackedFaces.length; i++) {
        if (usedExisting.has(i)) continue;
        const f = this.trackedFaces[i];
        const d = Math.hypot(det.center.x - f.center.x, det.center.y - f.center.y);
        if (d < Math.max(120, det.size * 1.4) && d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        usedExisting.add(bestIdx);
        const prev = this.trackedFaces[bestIdx];
        const alpha = Math.min(1, clampedDt * 28);
        prev.center.x += (det.center.x - prev.center.x) * alpha;
        prev.center.y += (det.center.y - prev.center.y) * alpha;
        prev.leftAnchor.x += (det.leftAnchor.x - prev.leftAnchor.x) * alpha;
        prev.leftAnchor.y += (det.leftAnchor.y - prev.leftAnchor.y) * alpha;
        prev.rightAnchor.x += (det.rightAnchor.x - prev.rightAnchor.x) * alpha;
        prev.rightAnchor.y += (det.rightAnchor.y - prev.rightAnchor.y) * alpha;
        prev.size += (det.size - prev.size) * alpha;
        prev.angle += (det.angle - prev.angle) * alpha;
        prev.age += clampedDt;
        prev.missingTime = 0;
        prev.opacity = Math.min(1, prev.opacity + clampedDt * 6);
        nextTracked.push(prev);
      } else {
        // Newly entered person! Trigger sparkle burst on both head sides
        const newFace = {
          center: { ...det.center },
          leftAnchor: { ...det.leftAnchor },
          rightAnchor: { ...det.rightAnchor },
          size: det.size,
          angle: det.angle,
          age: 0,
          missingTime: 0,
          opacity: 0.1,
        };
        nextTracked.push(newFace);
        this._spawnBowSparkles(det.leftAnchor.x, det.leftAnchor.y, 8);
        this._spawnBowSparkles(det.rightAnchor.x, det.rightAnchor.y, 8);
      }
    }

    // Keep briefly missing faces for 0.25s so brief blinks/occlusion don't flash
    for (let i = 0; i < this.trackedFaces.length; i++) {
      if (usedExisting.has(i)) continue;
      const prev = this.trackedFaces[i];
      prev.missingTime += clampedDt;
      prev.opacity = Math.max(0, prev.opacity - clampedDt * 5);
      if (prev.missingTime < 0.25 && prev.opacity > 0.02) {
        nextTracked.push(prev);
      }
    }

    this.trackedFaces = nextTracked;

    // Update sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.x += s.vx * clampedDt;
      s.y += s.vy * clampedDt;
      s.life -= s.decay * clampedDt;
      if (s.life <= 0) this.sparkles.splice(i, 1);
    }
  }

  _spawnBowSparkles(x, y, count) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 28 + Math.random() * 55;
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 12,
        life: 1,
        decay: 1.5 + Math.random() * 0.8,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  }

  getActiveCount() {
    return this.trackedFaces.filter((f) => f.missingTime === 0).length;
  }

  draw(ctx, bowSprites) {
    if (!this.enabled || !bowSprites) return;
    const bowImg = bowSprites.default;
    const bowMirrored = bowSprites.mirrored;
    const aspect = bowImg.height / bowImg.width;

    for (const face of this.trackedFaces) {
      // Snappy elastic pop-in curve
      const t = Math.min(1, face.age / 0.22);
      const spring = t < 1
        ? 1 + Math.sin(t * Math.PI * 1.4) * 0.18 * (1 - t) - Math.pow(1 - t, 3)
        : 1;
      const bob = Math.sin(this.time * 3.1 + face.center.x * 0.01) * 2.5;
      const sway = Math.sin(this.time * 2.4) * 0.05;
      const w = face.size * Math.max(0.05, spring);
      const h = w * aspect;

      ctx.save();
      ctx.globalAlpha = face.opacity;
      ctx.imageSmoothingEnabled = false; // keep pixel-art bow super crisp!

      // Left side of head bow
      ctx.save();
      ctx.translate(face.leftAnchor.x, face.leftAnchor.y + bob);
      ctx.rotate(face.angle - 0.28 + sway);
      ctx.drawImage(bowImg, -w / 2, -h / 2, w, h);
      ctx.restore();

      // Right side of head bow (symmetrically mirrored)
      ctx.save();
      ctx.translate(face.rightAnchor.x, face.rightAnchor.y + bob);
      ctx.rotate(face.angle + 0.28 - sway);
      ctx.drawImage(bowMirrored, -w / 2, -h / 2, w, h);
      ctx.restore();

      ctx.restore();
    }

    // Sparkles
    if (this.sparkles.length > 0) {
      ctx.save();
      for (const s of this.sparkles) {
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = '#ffd1e6';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

/**
 * Helper: extract head bow anchors from MediaPipe FaceDetector detection.
 */
export function extractFaceBowData(detection, projectFn) {
  const kp = detection?.keypoints;
  if (!kp || kp.length < 2) return null;

  const eyeA = projectFn(kp[0]);
  const eyeB = projectFn(kp[1]);

  const leftEye = eyeA.x <= eyeB.x ? eyeA : eyeB;
  const rightEye = eyeA.x <= eyeB.x ? eyeB : eyeA;

  const dx = rightEye.x - leftEye.x;
  const dy = rightEye.y - leftEye.y;
  const eyeSpan = Math.max(26, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);

  // Local head basis vectors
  const rx = Math.cos(angle);
  const ry = Math.sin(angle);
  const ux = Math.sin(angle);
  const uy = -Math.cos(angle);

  const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
  const eyeMidY = (leftEye.y + rightEye.y) * 0.5;

  const leftAnchor = {
    x: eyeMidX - rx * (eyeSpan * 1.22) + ux * (eyeSpan * 1.05),
    y: eyeMidY - ry * (eyeSpan * 1.22) + uy * (eyeSpan * 1.05),
  };
  const rightAnchor = {
    x: eyeMidX + rx * (eyeSpan * 1.22) + ux * (eyeSpan * 1.05),
    y: eyeMidY + ry * (eyeSpan * 1.22) + uy * (eyeSpan * 1.05),
  };

  return {
    center: { x: eyeMidX, y: eyeMidY },
    leftAnchor,
    rightAnchor,
    size: eyeSpan * 1.24,
    angle,
  };
}
