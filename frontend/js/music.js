/**
 * Soft ambient garden music generator using the Web Audio API.
 * Plays gentle warm pad chords + soft celesta/kalimba chime notes with smooth fade-in/out.
 */

const CHORDS = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
];

const MELODY_POOL = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class SoftMusicPlayer {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;
    this.playing = false;
    this.timerId = null;
    this.step = 0;
  }

  toggle() {
    if (this.playing) {
      this.stop();
    } else {
      this.start();
    }
    return this.playing;
  }

  start() {
    if (this.playing) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      // Soft low-pass filter so everything sounds warm and mellow
      const warmFilter = this.ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 1800;

      // Gentle ambient echo tail
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.42;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.32;
      const delayMix = this.ctx.createGain();
      delayMix.gain.value = 0.28;

      this.delayNode.connect(feedback);
      feedback.connect(this.delayNode);
      this.delayNode.connect(delayMix);
      delayMix.connect(warmFilter);

      warmFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.dryBus = warmFilter;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.28, now + 1.4);

    this.playing = true;
    this._scheduleStep();
    this.timerId = window.setInterval(() => this._scheduleStep(), 1600);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.8);
    }
  }

  _scheduleStep() {
    if (!this.playing || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Play a warm pad chord every 2 steps (3.2s)
    if (this.step % 2 === 0) {
      const chord = CHORDS[(this.step / 2) % CHORDS.length];
      for (const freq of chord) {
        this._playPadNote(freq, now, 3.4, 0.07);
      }
    }

    // Play 1-2 delicate soft chime notes
    const note1 = MELODY_POOL[(this.step * 3 + Math.floor(Math.random() * 2)) % MELODY_POOL.length];
    this._playChime(note1, now + 0.15, 2.2, 0.085);

    if (this.step % 3 !== 2) {
      const note2 = MELODY_POOL[(this.step * 5 + 1) % MELODY_POOL.length];
      this._playChime(note2, now + 0.9, 2.0, 0.065);
    }

    this.step += 1;
  }

  _playPadNote(freq, startTime, duration, peakGain) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.delayNode);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  _playChime(freq, startTime, duration, peakGain) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.delayNode);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }
}
