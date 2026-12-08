/**
 * Lightweight, high-FPS MediaPipe Tasks Vision pipeline:
 * - HandLandmarker (2 hands)
 * - FaceDetector (blaze_face_short_range — ~5-10x faster than 468-pt FaceLandmarker)
 * - Optional lazy-loaded ImageSegmenter (only loaded if user enables Bg Layer)
 */

const TASKS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_DETECTOR_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const SEG_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

export class VisionPipeline {
  constructor() {
    this.handLandmarker = null;
    this.faceDetector = null;
    this.imageSegmenter = null;
    this.fileset = null;
    this.ImageSegmenterClass = null;

    this.ready = false;
    this.segReady = false;
    this.segLoading = false;
    this.invertMask = null;

    this.maskCanvas = document.createElement('canvas');
    this.maskCtx = this.maskCanvas.getContext('2d');
    this.maskImageData = null;

    this.fgCanvas = document.createElement('canvas');
    this.fgCtx = this.fgCanvas.getContext('2d');
    this.hasForeground = false;

    this.lastDetectTs = -1;
    this.lastRunWall = 0;
    this.segFrameCounter = 0;
  }

  async init(onStatus) {
    onStatus?.('Loading fast vision engine…');
    const visionModule = await import(`${TASKS_CDN}/vision_bundle.mjs`);
    const { FilesetResolver, HandLandmarker, FaceDetector, ImageSegmenter } = visionModule;

    this.ImageSegmenterClass = ImageSegmenter;
    this.fileset = await FilesetResolver.forVisionTasks(`${TASKS_CDN}/wasm`);

    onStatus?.('Loading hand & head trackers…');
    const createHand = async (delegate) =>
      HandLandmarker.createFromOptions(this.fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.4,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });

    const createFace = async (delegate) =>
      FaceDetector.createFromOptions(this.fileset, {
        baseOptions: { modelAssetPath: FACE_DETECTOR_MODEL, delegate },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.45,
      });

    try {
      [this.handLandmarker, this.faceDetector] = await Promise.all([
        createHand('GPU'),
        createFace('GPU'),
      ]);
    } catch {
      [this.handLandmarker, this.faceDetector] = await Promise.all([
        createHand('CPU'),
        createFace('CPU'),
      ]);
    }

    this.ready = true;
  }

  async ensureSegmenter() {
    if (this.segReady || this.segLoading || !this.fileset || !this.ImageSegmenterClass) return;
    this.segLoading = true;
    try {
      this.imageSegmenter = await this.ImageSegmenterClass.createFromOptions(this.fileset, {
        baseOptions: { modelAssetPath: SEG_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      this.segReady = true;
    } catch {
      try {
        this.imageSegmenter = await this.ImageSegmenterClass.createFromOptions(this.fileset, {
          baseOptions: { modelAssetPath: SEG_MODEL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
        this.segReady = true;
      } catch {
        this.segReady = false;
      }
    } finally {
      this.segLoading = false;
    }
  }

  shouldRunDetection(nowMs) {
    // Cap ML inference to ~28 Hz so canvas & garden animations always stay silky smooth
    return nowMs - this.lastRunWall >= 34;
  }

  detectFrame(video, timestampMs, enableSeg, mirror, drawRect, stageW, stageH) {
    if (!this.ready || !video || video.readyState < 2) {
      return null;
    }

    this.lastRunWall = timestampMs;
    const safeTs = timestampMs > this.lastDetectTs ? timestampMs : this.lastDetectTs + 1;
    this.lastDetectTs = safeTs;

    const handRes = this.handLandmarker.detectForVideo(video, safeTs);
    const faceRes = this.faceDetector.detectForVideo(video, safeTs);
    const hands = handRes?.landmarks || [];
    const faces = faceRes?.detections || [];

    if (enableSeg && this.segReady && this.imageSegmenter && faces.length > 0) {
      this.segFrameCounter = (this.segFrameCounter + 1) % 2;
      if (this.segFrameCounter === 0 || !this.hasForeground) {
        const segRes = this.imageSegmenter.segmentForVideo(video, safeTs);
        const mask = segRes?.confidenceMasks?.[0];
        if (mask) {
          const mw = mask.width;
          const mh = mask.height;
          const raw = mask.getAsFloat32Array();

          if (this.invertMask === null && faces[0]?.keypoints?.[2]) {
            const nose = faces[0].keypoints[2];
            const nx = Math.max(0, Math.min(mw - 1, Math.round(nose.x * (mw - 1))));
            const ny = Math.max(0, Math.min(mh - 1, Math.round(nose.y * (mh - 1))));
            this.invertMask = raw[ny * mw + nx] < 0.5;
          }

          if (this.maskCanvas.width !== mw || this.maskCanvas.height !== mh) {
            this.maskCanvas.width = mw;
            this.maskCanvas.height = mh;
            this.maskImageData = this.maskCtx.createImageData(mw, mh);
          }

          const out32 = new Uint32Array(this.maskImageData.data.buffer);
          const inv = Boolean(this.invertMask);
          for (let i = 0; i < raw.length; i++) {
            let conf = inv ? 1 - raw[i] : raw[i];
            conf = conf <= 0.32 ? 0 : conf >= 0.68 ? 1 : (conf - 0.32) / 0.36;
            out32[i] = 0x00ffffff | ((Math.round(conf * 255) & 0xff) << 24);
          }
          this.maskCtx.putImageData(this.maskImageData, 0, 0);

          if (this.fgCanvas.width !== stageW || this.fgCanvas.height !== stageH) {
            this.fgCanvas.width = stageW;
            this.fgCanvas.height = stageH;
          }
          const fctx = this.fgCtx;
          fctx.clearRect(0, 0, stageW, stageH);
          fctx.save();
          fctx.globalCompositeOperation = 'source-over';
          if (mirror) {
            fctx.translate(stageW, 0);
            fctx.scale(-1, 1);
          }
          fctx.imageSmoothingEnabled = true;
          fctx.drawImage(this.maskCanvas, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
          fctx.globalCompositeOperation = 'source-in';
          fctx.drawImage(video, drawRect.x, drawRect.y, drawRect.w, drawRect.h);
          fctx.restore();

          this.hasForeground = true;
        }
        segRes?.close?.();
      }
    } else {
      this.hasForeground = false;
    }

    return {
      hands,
      faces,
      hasForeground: this.hasForeground,
    };
  }
}
