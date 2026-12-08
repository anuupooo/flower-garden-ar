import { loadGardenSprites } from './sprites.js';
import { ButterflySystem } from './butterflies.js';
import { HeadBowSystem, extractFaceBowData } from './bows.js';
import { LeafBranchSystem, extractRaisedFingers, detectFullOpenHand } from './branches.js';
import { SoftMusicPlayer } from './music.js';
import { VisionPipeline } from './vision.js';

const video = document.getElementById('webcam');
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');
const demoBtn = document.getElementById('demo-btn');
const statusMsg = document.getElementById('status-msg');

const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const liveDot = document.getElementById('live-dot');
const modelToast = document.getElementById('model-toast');
const modelToastText = document.getElementById('model-toast-text');

const statFaces = document.getElementById('stat-faces');
const statFingers = document.getElementById('stat-fingers');
const statFps = document.getElementById('stat-fps');

const btnMusic = document.getElementById('btn-music');
const musicLabel = document.getElementById('music-label');
const btnPalette = document.getElementById('btn-palette');
const paletteLabel = document.getElementById('palette-label');
const btnDepth = document.getElementById('btn-depth');
const btnBows = document.getElementById('btn-bows');
const btnMirror = document.getElementById('btn-mirror');
const btnClear = document.getElementById('btn-clear');
const btnSnap = document.getElementById('btn-snap');
const btnDemoToggle = document.getElementById('btn-demo-toggle');
const demoLabel = document.getElementById('demo-label');

const butterflies = new ButterflySystem(3);
const bows = new HeadBowSystem();
const branches = new LeafBranchSystem();
const music = new SoftMusicPlayer();
const vision = new VisionPipeline();

let sprites = null;
let mode = 'idle'; // 'idle' | 'camera' | 'demo'
let mirror = true;
let depthLayerEnabled = false;
let lastVideoTime = -1;
let lastTimestamp = performance.now();
let fpsSmooth = 60;
let latestDetections = { hands: [], faces: [], hasForeground: false };

// Demo interactive pointer state
let pointerFinger = null;
let demoTime = 0;

function resizeStage() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  butterflies.resize(w, h);
  branches.resize(w, h);
}

window.addEventListener('resize', resizeStage);
resizeStage();

async function ensureSprites() {
  if (!sprites) {
    sprites = await loadGardenSprites();
  }
}

function showHud(isDemo) {
  overlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  liveDot.classList.toggle('demo', isDemo);
  btnDemoToggle.classList.toggle('active', isDemo);
  demoLabel.textContent = isDemo ? 'Exit Demo' : 'Demo';
}

function getCoverRect(srcW, srcH, dstW, dstH) {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  const x = (dstW - w) * 0.5;
  const y = (dstH - h) * 0.5;
  return { x, y, w, h };
}

function makeProjector(drawRect, isMirrored) {
  return (lm) => ({
    x: drawRect.x + (isMirrored ? 1 - lm.x : lm.x) * drawRect.w,
    y: drawRect.y + lm.y * drawRect.h,
  });
}

async function startCameraMode() {
  startBtn.disabled = true;
  statusMsg.classList.remove('hidden');
  statusMsg.textContent = 'Requesting camera access…';

  try {
    await ensureSprites();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
        facingMode: 'user',
      },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();

    mode = 'camera';
    showHud(false);

    if (!vision.ready) {
      modelToast.classList.remove('hidden');
      try {
        await vision.init((msg) => {
          modelToastText.textContent = msg;
        });
        modelToast.classList.add('hidden');
      } catch (err) {
        console.error('Vision init error:', err);
        modelToastText.textContent = 'Could not load AI tracking models (check internet connection).';
      }
    }
  } catch (err) {
    console.error('Camera start failed:', err);
    startBtn.disabled = false;
    statusMsg.textContent = `Camera unavailable (${err.message || 'permission denied'}). Try Demo Mode!`;
  }
}

async function startDemoMode() {
  await ensureSprites();
  mode = 'demo';
  showHud(true);
  modelToast.classList.add('hidden');
}

startBtn.addEventListener('click', startCameraMode);
demoBtn.addEventListener('click', startDemoMode);

btnMusic.addEventListener('click', () => {
  const isPlaying = music.toggle();
  btnMusic.classList.toggle('active', isPlaying);
  musicLabel.textContent = isPlaying ? 'Music On' : 'Music';
});

btnPalette.addEventListener('click', () => {
  const next = branches.cycleColorMode();
  paletteLabel.textContent = next.label;
});

btnDepth.addEventListener('click', async () => {
  depthLayerEnabled = !depthLayerEnabled;
  btnDepth.classList.toggle('active', depthLayerEnabled);
  if (depthLayerEnabled && vision.ready && !vision.segReady) {
    modelToast.classList.remove('hidden');
    modelToastText.textContent = 'Enabling background butterfly depth layer…';
    await vision.ensureSegmenter();
    modelToast.classList.add('hidden');
  }
});

btnBows.addEventListener('click', () => {
  const next = !bows.enabled;
  bows.setEnabled(next);
  btnBows.classList.toggle('active', next);
});

btnMirror.addEventListener('click', () => {
  mirror = !mirror;
  btnMirror.classList.toggle('active', mirror);
});

btnClear.addEventListener('click', () => {
  branches.clear();
});

btnSnap.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `flower-garden-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
});

btnDemoToggle.addEventListener('click', async () => {
  if (mode === 'demo') {
    if (video.srcObject) {
      mode = 'camera';
      showHud(false);
    } else {
      await startCameraMode();
    }
  } else {
    await startDemoMode();
  }
});

// Interactive pointer pulling in Demo Mode
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'demo') return;
  pointerFinger = {
    key: 'demo_ptr',
    fingerIndex: 1,
    tip: { x: e.clientX, y: e.clientY },
    handScale: 130,
  };
});

canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'demo' || !pointerFinger) return;
  pointerFinger.tip = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', () => {
  pointerFinger = null;
});

/**
 * Render stylized Demo Scene (person silhouette, top warm lights, & finger-pulled branches).
 */
function renderDemoScene(w, h, dt) {
  demoTime += dt;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#162b22');
  bg.addColorStop(0.55, '#1e3a2d');
  bg.addColorStop(1, '#102119');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Background butterflies
  butterflies.update(dt, branches.getBloomTargets());
  butterflies.draw(ctx);

  // Stylized centered person silhouette gently swaying
  const cx = w * 0.5 + Math.sin(demoTime * 0.9) * 18;
  const cy = h * 0.44 + Math.cos(demoTime * 1.2) * 8;
  const headR = Math.min(w, h) * 0.11;
  const tilt = Math.sin(demoTime * 1.1) * 0.08;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  ctx.fillStyle = 'rgba(20, 34, 28, 0.92)';
  ctx.strokeStyle = 'rgba(138, 224, 178, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, headR * 2.25, headR * 1.75, headR * 1.35, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, headR * 0.84, headR * 1.02, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(210, 245, 224, 0.55)';
  ctx.beginPath();
  ctx.arc(-headR * 0.28, -headR * 0.06, 3.5, 0, Math.PI * 2);
  ctx.arc(headR * 0.28, -headR * 0.06, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const rx = Math.cos(tilt);
  const ry = Math.sin(tilt);
  const ux = Math.sin(tilt);
  const uy = -Math.cos(tilt);
  const eyeSpan = headR * 0.62;

  const demoFace = {
    center: { x: cx, y: cy },
    leftAnchor: {
      x: cx - rx * (eyeSpan * 1.28) + ux * (eyeSpan * 1.08),
      y: cy - ry * (eyeSpan * 1.28) + uy * (eyeSpan * 1.08),
    },
    rightAnchor: {
      x: cx + rx * (eyeSpan * 1.28) + ux * (eyeSpan * 1.08),
      y: cy + ry * (eyeSpan * 1.28) + uy * (eyeSpan * 1.08),
    },
    size: eyeSpan * 1.22,
    angle: tilt,
  };

  bows.update(dt, [demoFace]);
  bows.draw(ctx, sprites?.variants?.bow);

  // Simulated finger pulling up persistent branches across the screen
  const demoFingers = [];
  if (pointerFinger) {
    demoFingers.push(pointerFinger);
  } else if (branches.getActiveCount() < 7) {
    const cycle = demoTime % 2.2;
    const slot = Math.floor(demoTime / 2.2) % 7;
    const slotX = w * (0.14 + slot * 0.12);
    if (cycle < 1.55) {
      const pullT = Math.min(1, cycle / 1.1);
      const fy = h * 0.86 - pullT * (h * (0.35 + (slot % 3) * 0.12));
      demoFingers.push({
        key: `sim_${slot}`,
        fingerIndex: 1,
        tip: { x: slotX, y: fy },
        handScale: 120,
      });

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(slotX, fy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  branches.update(dt, demoFingers);
  branches.draw(ctx, sprites);

  ctx.save();
  ctx.fillStyle = 'rgba(220, 245, 230, 0.78)';
  ctx.font = '600 13px Quicksand, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Demo Mode — Click & drag UP anywhere to pull up more garden branches!', w * 0.5, h - 86);
  ctx.restore();
}

function renderCameraScene(w, h, now, dt) {
  if (video.readyState < 2) {
    ctx.fillStyle = '#0e1a14';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const drawRect = getCoverRect(vw, vh, w, h);

  if (vision.ready && video.currentTime !== lastVideoTime && vision.shouldRunDetection(now)) {
    lastVideoTime = video.currentTime;
    const res = vision.detectFrame(
      video,
      now,
      depthLayerEnabled,
      mirror,
      drawRect,
      Math.round(w),
      Math.round(h)
    );
    if (res) {
      latestDetections = res;
    }
  }

  // 1. Draw live camera feed
  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
  ctx.restore();

  // 2. Draw butterflies in the background
  butterflies.update(dt, branches.getBloomTargets());
  butterflies.draw(ctx);

  // 3. Optional foreground person segmentation matte
  if (depthLayerEnabled && latestDetections.hasForeground) {
    ctx.drawImage(vision.fgCanvas, 0, 0, w, h);
  }

  // 4. Project landmarks & render Twin Head Bows, Top Lights, & Garden Branches
  const project = makeProjector(drawRect, mirror);

  const detectedFaces = latestDetections.faces
    .map((det) => extractFaceBowData(det, project))
    .filter(Boolean);
  bows.update(dt, detectedFaces);
  bows.draw(ctx, sprites?.variants?.bow);

  // Detect full 5-finger open hand impression to clear the garden
  const openPalm = detectFullOpenHand(latestDetections.hands, project);
  const hasContent = branches.getActiveCount() > 0;
  branches.updateFullHandClear(dt, openPalm, hasContent);

  // Surface-blooming garden branches pulled up by fingers (skipping any open-palm clear hand)
  const activeFingers = extractRaisedFingers(
    latestDetections.hands,
    project,
    openPalm ? openPalm.handIndex : -1
  );
  branches.update(dt, activeFingers);
  branches.draw(ctx, sprites);
}

function tick(now) {
  const dt = Math.max(0.001, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  const instFps = 1 / dt;
  fpsSmooth = fpsSmooth * 0.9 + instFps * 0.1;

  const w = window.innerWidth;
  const h = window.innerHeight;

  if (mode === 'camera') {
    renderCameraScene(w, h, now, dt);
  } else if (mode === 'demo') {
    renderDemoScene(w, h, dt);
  } else {
    ctx.fillStyle = '#0e1a14';
    ctx.fillRect(0, 0, w, h);
    butterflies.update(dt);
    butterflies.draw(ctx);
  }

  if (mode !== 'idle') {
    statFaces.textContent = `🎀 ${bows.getActiveCount()}`;
    statFingers.textContent = `🌿 ${branches.getActiveCount()}`;
    statFps.textContent = `${Math.round(fpsSmooth)} FPS`;
  }

  requestAnimationFrame(tick);
}

ensureSprites().catch(() => {});

requestAnimationFrame(tick);
