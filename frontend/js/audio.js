/**
 * Web Audio API Tactile Sound Synthesizer.
 * Provides micro-acoustic feedback for Braille dot activations,
 * chords, sequence playback, and accessibility cues.
 */

class BrailleAudioSynthesizer {
  constructor() {
    this.ctx = null;
    this.enabled = true;

    // Frequencies (Hz) assigned to Braille dots 1-6 for rich harmonic acoustic representation
    this.dotFrequencies = {
      1: 261.63, // C4
      2: 293.66, // D4
      3: 329.63, // E4
      4: 392.00, // G4
      5: 440.00, // A4
      6: 523.25, // C5
    };
  }

  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleSound(forceState) {
    this.enabled = typeof forceState === 'boolean' ? forceState : !this.enabled;
    return this.enabled;
  }

  /**
   * Play a single dot tone
   * @param {number} dotNum - 1 to 6
   */
  playDot(dotNum) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const freq = this.dotFrequencies[dotNum] || 440;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.14);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  }

  /**
   * Play a harmonious chord composed of all active dots in a Braille cell
   * @param {number[]} dots - Array of dot numbers (1-6)
   */
  playChord(dots) {
    if (!this.enabled || !dots || dots.length === 0) return;
    this.init();
    if (!this.ctx) return;

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.15 / Math.sqrt(dots.length), this.ctx.currentTime);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.28);
    chordGain.connect(this.ctx.destination);

    dots.forEach((dot) => {
      const freq = this.dotFrequencies[dot];
      if (freq) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        osc.connect(chordGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
      }
    });
  }

  /**
   * Play feedback chime for correct quiz answer
   */
  playSuccess() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0.12, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.26);
    });
  }

  /**
   * Play feedback tone for incorrect quiz answer
   */
  playError() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    [220, 207].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);

      gain.gain.setValueAtTime(0.1, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.22);
    });
  }
}

window.brailleAudio = new BrailleAudioSynthesizer();
