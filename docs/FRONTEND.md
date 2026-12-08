# Frontend Documentation — Enchanted Flower Garden

The `frontend/` directory is a zero-build static ES-module web application powered by HTML5 Canvas, MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), and the Web Audio API.

## Directory Layout

```text
frontend/
├── assets/
│   ├── bow.png        # Transparent pixel-art pink head bow
│   ├── lily.png       # Transparent pixel-art blue lily
│   ├── rose.png       # Transparent pixel-art red rose
│   ├── tulip.png      # Transparent pixel-art pink tulip
│   └── vine.png       # Transparent ivy vine with blossoms
├── js/
│   ├── main.js        # App lifecycle, render loop, HUD controls, Demo Mode
│   ├── vision.js      # MediaPipe HandLandmarker, FaceDetector, ImageSegmenter
│   ├── branches.js    # Surface-blooming garden branches & full-hand clear
│   ├── bows.js        # Automatic twin head-bow placement & animation
│   ├── butterflies.js # Background butterfly simulation (3 butterflies)
│   ├── sprites.js     # Sprite loader & HSL-shifted multi-color sprite cache
│   └── music.js       # Web Audio ambient pad & chime synthesizer
├── index.html         # Title-only startup overlay, canvas stage, HUD dock
└── styles.css         # Botanical glassmorphic UI styles
```

## Module Reference

### `js/main.js`
- Initializes `ButterflySystem(3)`, `HeadBowSystem`, `LeafBranchSystem`, `SoftMusicPlayer`, and `VisionPipeline`.
- Runs a `requestAnimationFrame` loop (`tick`) at display refresh rate (`dpr` capped at `2`), while pacing MediaPipe ML detection via `vision.shouldRunDetection(now)` (~28 Hz).
- Supports three runtime modes:
  - `idle`: Renders background butterflies behind the title-only startup overlay.
  - `camera`: Streams `getUserMedia` (`1280x720` ideal, `30` fps, `facingMode: 'user'`), projects MediaPipe landmarks onto the cover-scaled canvas (supporting `mirror` flip), and composites butterflies, twin head bows, and surface-rooted garden branches.
  - `demo`: Simulates a swaying person silhouette with twin bows and animated finger-pulled branches; supports interactive mouse/touch dragging upward to plant extra branches.
- Wires HUD controls: **Music**, **Palette** (`Rainbow`, `Pastel`, `Sunset`, `Enchanted`), **Bg Layer** (lazy-loads `ImageSegmenter`), **Auto Bows**, **Mirror**, **Clear**, **Snapshot**, and **Demo**.

### `js/vision.js` — `VisionPipeline`
- Loads `@mediapipe/tasks-vision@0.10.14` from jsDelivr CDN (`GPU` delegate with automatic `CPU` fallback):
  - `HandLandmarker` (`numHands: 2`)
  - `FaceDetector` (`blaze_face_short_range.tflite`)
  - `ImageSegmenter` (`selfie_segmenter.tflite`, lazy-loaded only when **Bg Layer** is toggled on, running every 2nd detection frame and auto-calibrating mask polarity from nose keypoint).

### `js/branches.js` — `LeafBranchSystem`, `extractRaisedFingers`, `detectFullOpenHand`
- **Pull-up surface blooming**: When an extended finger moves upward (`18px+` cumulative rise), `_createSurfaceBranch` spawns a branch rooted at the bottom garden surface (`y = stageH`) with a fresh palette from `GARDEN_PALETTES`.
- **Dynamic growth & persistence**: Pulling higher extends `targetHeight` and adds leaf/twig/flower nodes dynamically (up to 18 nodes per branch, max 45 planted branches). Lowering the finger (`> 36px`), curling it, or moving away (`> 110px`) locks the branch (`locked = true`) so it stays planted and swaying.
- **Full-hand impression clear**: `detectFullOpenHand` detects all 5 fingers extended and spread wide (`spread > handScale * 0.62`). Holding an open palm for `0.65s` fills the palm progress ring and clears all planted branches with a petal burst.

### `js/bows.js` — `HeadBowSystem`, `extractFaceBowData`
- Uses `FaceDetector` eye keypoints (`keypoints[0]`, `keypoints[1]`) to compute eye midpoint, eye span, and head roll angle.
- Places symmetrically mirrored pixel-art bows (`bow.png`) on both sides of each detected head (`size: eyeSpan * 1.24`), smoothed via exponential moving average with elastic pop-in.

### `js/butterflies.js` — `ButterflySystem`
- Simulates 3 multi-colored butterflies (`ButterflySystem(3)`) with cosine wing-flapping, wandering Bezier-like steering, soft sparkle trails, and occasional attraction toward blooming branch tips.

### `js/sprites.js` — `loadGardenSprites`, `GARDEN_PALETTES`
- Loads all 5 transparent PNG assets and pre-bakes hue-shifted offscreen canvas variants for `lily`, `rose`, `tulip`, and `vine` across 8 palettes (`sakura`, `azure`, `crimson`, `sunlit`, `lavender`, `coral`, `magenta`, `jade`), plus a mirrored `bow` sprite.

### `js/music.js` — `SoftMusicPlayer`
- Synthesizes mellow warm chords (`Cmaj7`, `Am7`, `Fmaj7`, `G6`) and soft triangle-wave chime notes routed through a `1800 Hz` low-pass filter and `0.42s` delay tail with smooth gain ramps.
