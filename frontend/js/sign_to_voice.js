/**
 * ASL Sign Language -> Words -> Audio Controller.
 * Detects static, two-hand, and dynamic motion hand signs in real time from a
 * live webcam OR uploaded sign video using MediaPipe HandLandmarker (local in browser),
 * smooths predictions with a majority-vote buffer, converts them into words/sentences,
 * and speaks them aloud automatically via Web Speech API TTS.
 */

class SignToVoiceController {
  constructor() {
    this.direction = 'asl-to-voice'; // 'asl-to-voice' | 'voice-to-asl'
    this.vocabMode = 'words'; // 'words' | 'spell'
    this.autoSpeak = true;
    this.autoSpeakSentence = true;
    this.speechRate = 0.95;
    this.selectedVoiceURI = localStorage.getItem('bv_tts_voice') || '';

    // MediaPipe & detection state
    this.handLandmarker = null;
    this.modelLoadingPromise = null;
    this.activeDelegate = 'GPU';
    this.runtimeErrors = 0;
    this.rafId = null;
    this.lastVideoTime = -1;
    this.isDetecting = false;
    this.inputSource = 'camera'; // 'camera' | 'video'

    // Media handles
    this.cameraStream = null;
    this.mediaObjectUrl = null;

    // Classifiers & smoothing
    this.smoother = null;
    this.motionTracker = null;

    // Stability / Hold-to-Confirm state
    this.candidateKey = null;
    this.candidateStartMs = 0;
    this.holdDurationMs = 780;
    this.lastConfirmedKey = null;
    this.lastConfirmedMs = 0;
    this.confirmCooldownMs = 1350;
    this.lastHandSeenMs = 0;
    this.handGraceMs = 320;
    this.handResetMs = 550;
    this.lastVisualKey = '';

    // Word history & sentence pause-speaker
    this.wordEntries = []; // Array<{ id: number, text: string, source: string, isChar: boolean }>
    this.nextEntryId = 1;
    this.pendingSpelledChars = '';
    this.sentencePauseTimer = null;
    this.sentencePauseMs = 2100;
    this.lastSpokenSentence = '';

    // Active speaking UI state
    this.isSpeaking = false;

    this.activeKeypadTab = 'phrases';

    this.init();
  }

  init() {
    this.cacheElements();
    if (!this.outputTextarea) return;

    if (window.ASLClassifier) {
      if (window.ASLClassifier.SignSmoother) {
        this.smoother = new window.ASLClassifier.SignSmoother(8, 4);
      }
      if (window.ASLClassifier.MotionTracker) {
        this.motionTracker = new window.ASLClassifier.MotionTracker(1400);
      }
    }

    this.bindEvents();
    this.populateVoices();
    this.renderKeypad('phrases');
    this.renderWordStream();
    this.updateModelBadge('idle', 'AI Model: Loads when you start');
    this.updateSpeakingUI(false, '');
  }

  cacheElements() {
    // Direction toggle
    this.dirVoiceToAslBtn = document.getElementById('sign-dir-v2a-btn');
    this.dirAslToVoiceBtn = document.getElementById('sign-dir-a2v-btn');
    this.panelVoiceToAsl = document.getElementById('sign-dir-voice-to-asl');
    this.panelAslToVoice = document.getElementById('sign-dir-asl-to-voice');

    // Source toggle (Camera vs Sign Video)
    this.srcCameraBtn = document.getElementById('s2v-src-camera-btn');
    this.srcVideoBtn = document.getElementById('s2v-src-video-btn');
    this.videoUploadInput = document.getElementById('s2v-video-input');
    this.uploadVideoBtn = document.getElementById('s2v-upload-video-btn');

    // Stage elements
    this.videoEl = document.getElementById('s2v-video');
    this.canvasEl = document.getElementById('s2v-canvas');
    this.ctx = this.canvasEl ? this.canvasEl.getContext('2d') : null;
    this.placeholder = document.getElementById('s2v-placeholder');
    this.placeholderText = document.getElementById('s2v-placeholder-text');
    this.modelBadge = document.getElementById('s2v-model-badge');
    this.startBtn = document.getElementById('s2v-start-btn');
    this.startLabel = document.getElementById('s2v-start-label');

    // Live overlay status badges
    this.handsBadge = document.getElementById('s2v-hands-badge');
    this.confBadge = document.getElementById('s2v-conf-badge');
    this.sourceTag = document.getElementById('s2v-source-tag');

    // Recognition mode, hold speed & live readout
    this.modeWordsBtn = document.getElementById('s2v-mode-words');
    this.modeSpellBtn = document.getElementById('s2v-mode-spell');
    this.holdSpeedBtns = document.querySelectorAll('.s2v-hold-btn');
    this.detectedLabel = document.getElementById('s2v-detected-label');
    this.detectedSub = document.getElementById('s2v-detected-sub');
    this.holdFill = document.getElementById('s2v-hold-fill');
    this.detectedVisual = document.getElementById('s2v-detected-visual');

    // Transcript, word chips & speech controls
    this.outputTextarea = document.getElementById('s2v-output-textarea');
    this.wordStream = document.getElementById('s2v-word-stream');
    this.speakingIndicator = document.getElementById('s2v-speaking-indicator');
    this.speakingText = document.getElementById('s2v-speaking-text');
    this.speakBtn = document.getElementById('s2v-speak-btn');
    this.stopSpeakBtn = document.getElementById('s2v-stop-speak-btn');
    this.autoSpeakToggle = document.getElementById('s2v-autospeak-toggle');
    this.autoSentenceToggle = document.getElementById('s2v-autosentence-toggle');
    this.voiceSelect = document.getElementById('s2v-voice-select');
    this.rateSlider = document.getElementById('s2v-rate-slider');
    this.rateValue = document.getElementById('s2v-rate-value');
    this.spaceBtn = document.getElementById('s2v-space-btn');
    this.periodBtn = document.getElementById('s2v-period-btn');
    this.backspaceBtn = document.getElementById('s2v-backspace-btn');
    this.clearBtn = document.getElementById('s2v-clear-btn');
    this.copyBtn = document.getElementById('s2v-copy-btn');
    this.sendBrailleBtn = document.getElementById('s2v-send-braille-btn');

    // Interactive Keypad
    this.keypadTabs = document.querySelectorAll('.s2v-keypad-tab');
    this.keypadGrid = document.getElementById('s2v-keypad-grid');
  }

  bindEvents() {
    // Direction switcher
    if (this.dirVoiceToAslBtn) {
      this.dirVoiceToAslBtn.addEventListener('click', () => this.setDirection('voice-to-asl'));
    }
    if (this.dirAslToVoiceBtn) {
      this.dirAslToVoiceBtn.addEventListener('click', () => this.setDirection('asl-to-voice'));
    }

    // Source toggle (camera / uploaded sign video)
    if (this.srcCameraBtn) {
      this.srcCameraBtn.addEventListener('click', () => this.setInputSource('camera'));
    }
    if (this.srcVideoBtn) {
      this.srcVideoBtn.addEventListener('click', () => this.setInputSource('video'));
    }

    if (this.uploadVideoBtn && this.videoUploadInput) {
      this.uploadVideoBtn.addEventListener('click', () => this.videoUploadInput.click());
      this.videoUploadInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.loadSignVideo(e.target.files[0]);
        }
        e.target.value = '';
      });
    }

    if (this.startBtn) {
      this.startBtn.addEventListener('click', () => this.toggleDetection());
    }

    if (this.videoEl) {
      this.videoEl.addEventListener('play', () => {
        if (this.inputSource === 'video' && this.handLandmarker && !this.isDetecting) {
          this.isDetecting = true;
          this.updateStartButton(true);
          this.loopDetect();
        }
      });
      this.videoEl.addEventListener('seeked', () => {
        this.lastVideoTime = -1;
        this.resetTrackingBuffers();
      });
      this.videoEl.addEventListener('ended', () => {
        if (this.inputSource === 'video') {
          this.isDetecting = false;
          cancelAnimationFrame(this.rafId);
          this.updateStartButton(false);
          if (this.autoSpeakSentence && this.outputTextarea.value.trim()) {
            this.speakText(this.outputTextarea.value.trim());
          }
        }
      });
    }

    // Vocabulary mode toggle
    if (this.modeWordsBtn) {
      this.modeWordsBtn.addEventListener('click', () => this.setVocabMode('words'));
    }
    if (this.modeSpellBtn) {
      this.modeSpellBtn.addEventListener('click', () => this.setVocabMode('spell'));
    }

    // Hold duration / sensitivity buttons
    this.holdSpeedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const ms = parseInt(btn.dataset.holdms, 10);
        if (!Number.isNaN(ms)) {
          this.holdDurationMs = ms;
          this.holdSpeedBtns.forEach((b) => b.classList.toggle('active', b === btn));
        }
      });
    });

    // Speech controls
    if (this.speakBtn) {
      this.speakBtn.addEventListener('click', () => this.speakText(this.outputTextarea.value));
    }
    if (this.stopSpeakBtn) {
      this.stopSpeakBtn.addEventListener('click', () => this.stopSpeaking());
    }
    if (this.autoSpeakToggle) {
      this.autoSpeakToggle.checked = this.autoSpeak;
      this.autoSpeakToggle.addEventListener('change', (e) => {
        this.autoSpeak = Boolean(e.target.checked);
      });
    }
    if (this.autoSentenceToggle) {
      this.autoSentenceToggle.checked = this.autoSpeakSentence;
      this.autoSentenceToggle.addEventListener('change', (e) => {
        this.autoSpeakSentence = Boolean(e.target.checked);
      });
    }
    if (this.voiceSelect) {
      this.voiceSelect.addEventListener('change', (e) => {
        this.selectedVoiceURI = e.target.value;
        localStorage.setItem('bv_tts_voice', this.selectedVoiceURI);
      });
    }
    if (this.rateSlider) {
      this.rateSlider.addEventListener('input', (e) => {
        this.speechRate = parseFloat(e.target.value) || 0.95;
        if (this.rateValue) this.rateValue.textContent = `${this.speechRate.toFixed(2)}×`;
      });
    }

    // Transcript editing buttons
    if (this.spaceBtn) {
      this.spaceBtn.addEventListener('click', () => {
        this.finalizePendingSpelledWord();
        if (this.outputTextarea.value && !/\s$/.test(this.outputTextarea.value)) {
          this.outputTextarea.value += ' ';
        }
        this.outputTextarea.focus();
      });
    }
    if (this.periodBtn) {
      this.periodBtn.addEventListener('click', () => {
        this.finalizePendingSpelledWord();
        const trimmed = this.outputTextarea.value.trimEnd();
        if (!trimmed) return;
        this.outputTextarea.value = `${trimmed}. `;
        if (this.autoSpeakSentence) {
          this.speakText(trimmed.split(/(?<=[.!?])\s+/).pop() || trimmed);
        }
      });
    }
    if (this.backspaceBtn) {
      this.backspaceBtn.addEventListener('click', () => {
        this.deleteLastWord();
      });
    }
    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => {
        clearTimeout(this.sentencePauseTimer);
        this.outputTextarea.value = '';
        this.wordEntries = [];
        this.pendingSpelledChars = '';
        this.lastConfirmedKey = null;
        this.lastSpokenSentence = '';
        this.renderWordStream();
        this.resetDetectedCard();
        this.stopSpeaking();
      });
    }
    if (this.copyBtn) {
      this.copyBtn.addEventListener('click', () => {
        const txt = this.outputTextarea.value.trim();
        if (!txt) {
          window.showToast('No text to copy yet');
          return;
        }
        navigator.clipboard.writeText(txt).then(() => {
          window.showToast('Copied spoken message to clipboard!');
        });
      });
    }
    if (this.sendBrailleBtn) {
      this.sendBrailleBtn.addEventListener('click', () => {
        const txt = this.outputTextarea.value.trim();
        if (!txt) {
          window.showToast('Sign or tap a message first');
          return;
        }
        if (typeof window.setTranslationDirection === 'function') {
          window.setTranslationDirection('text-to-braille');
        }
        const src = document.getElementById('source-textarea');
        if (src) {
          src.value = txt;
          src.dispatchEvent(new Event('input'));
        }
        if (typeof window.switchTab === 'function') {
          window.switchTab('translator-view');
        }
        window.showToast('Sent sign message to Braille Translator!');
      });
    }

    // Keep word chip stream synced if user edits textarea manually
    if (this.outputTextarea) {
      this.outputTextarea.addEventListener('input', () => {
        clearTimeout(this.sentencePauseTimer);
      });
    }

    // Keypad tabs
    this.keypadTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.activeKeypadTab = tab.dataset.kcat;
        this.keypadTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        this.renderKeypad(this.activeKeypadTab);
      });
    });

    // Keyboard shortcut: Ctrl+Enter speaks entire message
    window.addEventListener('keydown', (e) => {
      const signView = document.getElementById('sign-view');
      if (!signView || !signView.classList.contains('active')) return;
      if (this.direction !== 'asl-to-voice') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.speakText(this.outputTextarea.value);
      }
    });

    // Reload voice list when browser populates async voices
    if (window.speechSynthesis) {
      window.speechSynthesis.addEventListener('voiceschanged', () => this.populateVoices());
    }
  }

  setDirection(dir) {
    if (this.direction === dir) return;
    if (dir === 'asl-to-voice') {
      if (window.signController) window.signController.deactivate();
      if (window.brailleSpeech && window.brailleSpeech.isListening) {
        window.brailleSpeech.stopListening(true);
      }
    } else {
      this.deactivate();
    }

    this.direction = dir;
    const isReverse = dir === 'asl-to-voice';
    if (this.dirVoiceToAslBtn) this.dirVoiceToAslBtn.classList.toggle('active', !isReverse);
    if (this.dirAslToVoiceBtn) this.dirAslToVoiceBtn.classList.toggle('active', isReverse);
    if (this.panelVoiceToAsl) this.panelVoiceToAsl.classList.toggle('hidden', isReverse);
    if (this.panelAslToVoice) this.panelAslToVoice.classList.toggle('hidden', !isReverse);
  }

  setInputSource(source) {
    if (this.inputSource === source) return;
    this.stopDetection();
    this.inputSource = source;

    if (this.srcCameraBtn) {
      this.srcCameraBtn.classList.toggle('active', source === 'camera');
      this.srcCameraBtn.setAttribute('aria-selected', String(source === 'camera'));
    }
    if (this.srcVideoBtn) {
      this.srcVideoBtn.classList.toggle('active', source === 'video');
      this.srcVideoBtn.setAttribute('aria-selected', String(source === 'video'));
    }
    if (this.uploadVideoBtn) this.uploadVideoBtn.classList.toggle('hidden', source !== 'video');

    if (this.videoEl) {
      this.videoEl.classList.toggle('sign-mirror', source === 'camera');
      this.videoEl.controls = source === 'video';
      this.videoEl.muted = source === 'camera';
    }

    if (source === 'video') {
      if (this.startLabel) this.startLabel.textContent = 'Analyze Sign Video';
      if (this.placeholderText) {
        this.placeholderText.textContent = 'Upload a video of someone signing, then click "Analyze Sign Video" to translate signs into words & voice.';
      }
      if (!this.mediaObjectUrl && this.placeholder) this.placeholder.classList.remove('hidden');
    } else {
      if (this.startLabel) this.startLabel.textContent = 'Start AI Sign Camera';
      if (this.placeholderText) {
        this.placeholderText.textContent = 'Click "Start AI Sign Camera" to track hand signs live, translate them to words, and speak aloud automatically.';
      }
      if (this.placeholder) this.placeholder.classList.remove('hidden');
    }
  }

  setVocabMode(mode) {
    this.vocabMode = mode;
    if (this.modeWordsBtn) this.modeWordsBtn.classList.toggle('active', mode === 'words');
    if (this.modeSpellBtn) this.modeSpellBtn.classList.toggle('active', mode === 'spell');
    this.resetTrackingBuffers();
    this.lastConfirmedKey = null;
    if (mode === 'words') {
      this.finalizePendingSpelledWord();
    }
  }

  resetTrackingBuffers() {
    this.candidateKey = null;
    if (this.smoother) this.smoother.reset();
    if (this.motionTracker) this.motionTracker.reset();
    if (this.holdFill) this.holdFill.style.width = '0%';
  }

  updateModelBadge(state, text) {
    if (!this.modelBadge) return;
    this.modelBadge.textContent = text;
    this.modelBadge.className = `s2v-model-badge badge-${state}`;
  }

  async _createLandmarkerWithDelegate(delegate) {
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    return vision.HandLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.58,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
  }

  async ensureHandLandmarker(forceCPU = false) {
    if (this.handLandmarker && !forceCPU) return this.handLandmarker;
    if (this.modelLoadingPromise && !forceCPU) return this.modelLoadingPromise;

    this.updateModelBadge('loading', forceCPU ? 'Switching to CPU Hand Tracker...' : 'Loading AI Hand Tracker...');

    this.modelLoadingPromise = (async () => {
      if (!forceCPU) {
        try {
          const landmarker = await this._createLandmarkerWithDelegate('GPU');
          this.handLandmarker = landmarker;
          this.activeDelegate = 'GPU';
          this.runtimeErrors = 0;
          this.updateModelBadge('ready', 'AI Hand Tracking Ready (Local GPU)');
          return landmarker;
        } catch (err) {
          console.warn('MediaPipe GPU init failed, retrying CPU fallback:', err);
        }
      }

      try {
        const landmarker = await this._createLandmarkerWithDelegate('CPU');
        this.handLandmarker = landmarker;
        this.activeDelegate = 'CPU';
        this.runtimeErrors = 0;
        this.updateModelBadge('ready', 'AI Hand Tracking Ready (Local CPU)');
        return landmarker;
      } catch (cpuErr) {
        console.error('Could not load MediaPipe HandLandmarker:', cpuErr);
        this.updateModelBadge('error', 'AI Offline — Use Sign Keypad below');
        window.showToast('Could not load AI hand model (check internet). You can still tap the ASL Sign Keypad to speak!');
        this.modelLoadingPromise = null;
        return null;
      }
    })();

    return this.modelLoadingPromise;
  }

  loadSignVideo(file) {
    if (this.mediaObjectUrl) {
      URL.revokeObjectURL(this.mediaObjectUrl);
    }
    this.stopDetection();
    this.lastVideoTime = -1;
    this.mediaObjectUrl = URL.createObjectURL(file);
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl.src = this.mediaObjectUrl;
      this.videoEl.controls = true;
      this.videoEl.muted = false;
      this.videoEl.classList.remove('sign-mirror');
    }
    if (this.placeholder) this.placeholder.classList.add('hidden');
    window.showToast(`Loaded ${file.name} — click "Analyze Sign Video" to translate signs to words & voice`);
  }

  async toggleDetection() {
    if (this.isDetecting) {
      this.stopDetection();
      window.showToast('Sign detection stopped');
      return;
    }

    const model = await this.ensureHandLandmarker();
    if (!model) return;

    this.lastVideoTime = -1;
    this.resetTrackingBuffers();

    if (this.inputSource === 'video') {
      if (!this.mediaObjectUrl) {
        window.showToast('Upload a sign language video first');
        if (this.videoUploadInput) this.videoUploadInput.click();
        return;
      }
      if (this.placeholder) this.placeholder.classList.add('hidden');
      this.isDetecting = true;
      this.updateStartButton(true);
      this.videoEl.play().catch(() => {
        window.showToast('Click Play on the video to start analyzing signs');
      });
      this.loopDetect();
      return;
    }

    // Live camera mode
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      window.showToast('Camera is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      this.cameraStream = stream;
      if (this.videoEl) {
        this.videoEl.src = '';
        this.videoEl.srcObject = stream;
        this.videoEl.muted = true;
        this.videoEl.controls = false;
        this.videoEl.classList.add('sign-mirror');
        await this.videoEl.play();
      }
      if (this.placeholder) this.placeholder.classList.add('hidden');
      this.isDetecting = true;
      this.updateStartButton(true);
      window.showToast('AI Sign Camera active — sign naturally and hear words spoken aloud!');
      this.loopDetect();
    } catch (err) {
      const msg = err && err.name === 'NotAllowedError'
        ? 'Camera permission denied. Allow camera access or use the ASL Sign Keypad below.'
        : 'Could not open camera. Make sure no other app is using it.';
      window.showToast(msg);
    }
  }

  stopDetection() {
    this.isDetecting = false;
    cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.lastVideoTime = -1;
    clearTimeout(this.sentencePauseTimer);

    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
    if (this.videoEl) {
      if (this.inputSource === 'camera') {
        this.videoEl.srcObject = null;
      } else {
        this.videoEl.pause();
      }
    }
    if (this.ctx && this.canvasEl) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
    this.resetTrackingBuffers();
    this.updateOverlayBadges(0, null);
    this.updateStartButton(false);
    if (this.inputSource === 'camera' && this.placeholder) {
      this.placeholder.classList.remove('hidden');
    }
  }

  deactivate() {
    this.stopDetection();
    this.stopSpeaking();
  }

  updateStartButton(active) {
    if (!this.startBtn) return;
    this.startBtn.classList.toggle('listening', active);
    this.startBtn.setAttribute('aria-pressed', String(active));
    if (this.startLabel) {
      if (active) {
        this.startLabel.textContent = this.inputSource === 'video' ? 'Stop Analyzing' : 'Stop AI Sign Camera';
      } else {
        this.startLabel.textContent = this.inputSource === 'video' ? 'Analyze Sign Video' : 'Start AI Sign Camera';
      }
    }
  }

  updateOverlayBadges(handCount, pred) {
    if (this.handsBadge) {
      if (handCount === 0) {
        this.handsBadge.textContent = 'No hands';
        this.handsBadge.className = 's2v-overlay-pill';
      } else {
        this.handsBadge.textContent = handCount === 1 ? '1 hand detected' : `${handCount} hands detected`;
        this.handsBadge.className = 's2v-overlay-pill pill-active';
      }
    }
    if (this.confBadge) {
      if (pred && pred.confidence) {
        this.confBadge.textContent = `${Math.round(pred.confidence * 100)}%`;
        this.confBadge.classList.remove('hidden');
      } else {
        this.confBadge.classList.add('hidden');
      }
    }
    if (this.sourceTag) {
      if (pred && pred.source === 'two-hand') {
        this.sourceTag.textContent = '2-Hand Sign';
        this.sourceTag.className = 's2v-source-tag tag-twohand';
      } else if (pred && pred.source === 'motion') {
        this.sourceTag.textContent = 'Motion Sign';
        this.sourceTag.className = 's2v-source-tag tag-motion';
      } else if (pred) {
        this.sourceTag.textContent = this.vocabMode === 'spell' ? 'Fingerspell' : 'Hand Shape';
        this.sourceTag.className = 's2v-source-tag tag-static';
      } else {
        this.sourceTag.className = 's2v-source-tag hidden';
      }
    }
  }

  async _fallbackToCPU() {
    this.handLandmarker = null;
    this.modelLoadingPromise = null;
    const cpuModel = await this.ensureHandLandmarker(true);
    if (cpuModel) {
      window.showToast('Switched hand tracker to CPU mode for stability');
    }
  }

  loopDetect() {
    if (!this.isDetecting || !this.videoEl || !this.handLandmarker) return;

    if (this.videoEl.readyState >= 2 && this.videoEl.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.videoEl.currentTime;

      const w = this.videoEl.videoWidth || 640;
      const h = this.videoEl.videoHeight || 480;
      if (this.canvasEl && (this.canvasEl.width !== w || this.canvasEl.height !== h)) {
        this.canvasEl.width = w;
        this.canvasEl.height = h;
      }

      if (this.ctx && this.canvasEl) {
        this.ctx.clearRect(0, 0, w, h);
      }

      const nowMs = performance.now();
      let result = null;
      try {
        result = this.handLandmarker.detectForVideo(this.videoEl, nowMs);
        this.runtimeErrors = 0;
      } catch (e) {
        this.runtimeErrors += 1;
        if (this.runtimeErrors >= 4 && this.activeDelegate === 'GPU') {
          this.runtimeErrors = 0;
          this._fallbackToCPU();
        }
        result = null;
      }

      const landmarksList = result && result.landmarks ? result.landmarks : [];
      if (landmarksList.length > 0 && window.ASLClassifier) {
        this.lastHandSeenMs = nowMs;
        const mirror = this.inputSource === 'camera';

        // Draw skeleton for each detected hand (primary cyan, secondary violet)
        landmarksList.forEach((lm, idx) => {
          if (this.ctx) {
            window.ASLClassifier.drawHandSkeleton(this.ctx, lm, w, h, {
              mirror,
              lineColor: idx === 0 ? '#38bdf8' : '#a78bfa',
              tipColor: idx === 0 ? '#10b981' : '#f472b6',
            });
          }
        });

        // 1. Single-hand static shape
        const singlePred = window.ASLClassifier.classifyHandLandmarks(landmarksList[0], this.vocabMode);

        // 2. Push primary hand into motion tracker
        let motionPred = null;
        if (this.motionTracker) {
          this.motionTracker.push(landmarksList[0], nowMs, singlePred);
          if (this.ctx && window.ASLClassifier.drawMotionTrail) {
            window.ASLClassifier.drawMotionTrail(this.ctx, this.motionTracker.getTrail(16), w, h, mirror);
          }
          motionPred = this.motionTracker.detect(this.vocabMode);
        }

        // 3. Two-hand sign classification (takes priority over single hand when both visible)
        let twoHandPred = null;
        if (landmarksList.length >= 2 && window.ASLClassifier.classifyTwoHands) {
          twoHandPred = window.ASLClassifier.classifyTwoHands(landmarksList, this.vocabMode);
        }

        // Priority: dynamic motion sign > two-hand word sign > smoothed single-hand sign
        let finalPred = null;
        if (motionPred) {
          finalPred = motionPred;
        } else if (twoHandPred) {
          finalPred = this.smoother ? this.smoother.update(twoHandPred) : twoHandPred;
        } else {
          finalPred = this.smoother ? this.smoother.update(singlePred) : singlePred;
        }

        this.updateOverlayBadges(landmarksList.length, finalPred);
        this.handlePrediction(finalPred, nowMs);
      } else {
        this.updateOverlayBadges(0, null);
        this.handleNoHand(nowMs);
      }
    }

    this.rafId = requestAnimationFrame(() => this.loopDetect());
  }

  handleNoHand(nowMs) {
    const missingMs = nowMs - this.lastHandSeenMs;

    // Brief grace period so momentary tracking blips don't wipe hold progress
    if (missingMs < this.handGraceMs) return;

    this.candidateKey = null;
    if (this.smoother) this.smoother.reset();
    if (this.motionTracker) this.motionTracker.reset();
    if (this.holdFill) this.holdFill.style.width = '0%';

    // Allow repeating the exact same sign or double letters (e.g. L + drop + L)
    if (missingMs > this.handResetMs) {
      this.lastConfirmedKey = null;
    }

    if (this.detectedSub) {
      this.detectedSub.textContent = 'Show one or both hands clearly inside the frame...';
    }
  }

  renderDetectedVisual(pred) {
    if (!this.detectedVisual || !pred) return;
    if (this.lastVisualKey === pred.key) return;
    this.lastVisualKey = pred.key;

    if (pred.svgKey && window.renderASLHandSVG) {
      this.detectedVisual.innerHTML = window.renderASLHandSVG(pred.svgKey, { size: 74, title: pred.label });
    } else {
      this.detectedVisual.innerHTML = `<span class="s2v-hero-emoji" aria-hidden="true">${pred.emoji || '🤟'}</span>`;
    }
  }

  handlePrediction(pred, nowMs) {
    if (!pred) {
      const missingMs = nowMs - this.lastHandSeenMs;
      if (missingMs >= this.handGraceMs) {
        this.candidateKey = null;
        if (this.holdFill) this.holdFill.style.width = '0%';
      }
      if (this.detectedSub) {
        this.detectedSub.textContent = 'Adjust fingers slightly to match a supported ASL sign...';
      }
      return;
    }

    if (this.detectedLabel) this.detectedLabel.textContent = pred.label;
    this.renderDetectedVisual(pred);

    // Dynamic motion signs confirm quickly with cooldown
    if (pred.instant) {
      const cooling = pred.key === this.lastConfirmedKey && nowMs - this.lastConfirmedMs < 1800;
      if (!cooling) {
        this.lastConfirmedKey = pred.key;
        this.lastConfirmedMs = nowMs;
        this.candidateKey = null;
        if (this.motionTracker) this.motionTracker.reset();
        if (this.holdFill) this.holdFill.style.width = '100%';
        this.commitSignText(pred.label, this.vocabMode === 'words', pred.source);
      }
      return;
    }

    if (pred.key !== this.candidateKey) {
      this.candidateKey = pred.key;
      this.candidateStartMs = nowMs;
    }

    const elapsed = nowMs - this.candidateStartMs;
    const pct = Math.min(100, Math.round((elapsed / this.holdDurationMs) * 100));
    if (this.holdFill) this.holdFill.style.width = `${pct}%`;

    const isCoolingDown =
      pred.key === this.lastConfirmedKey && nowMs - this.lastConfirmedMs < this.confirmCooldownMs;

    if (elapsed >= this.holdDurationMs && !isCoolingDown) {
      this.lastConfirmedKey = pred.key;
      this.lastConfirmedMs = nowMs;
      this.candidateStartMs = nowMs;
      this.commitSignText(pred.label, this.vocabMode === 'words', pred.source);
    } else if (this.detectedSub) {
      this.detectedSub.textContent = isCoolingDown
        ? `Added "${pred.label}" — drop hand or switch sign for next word`
        : `Hold steady to add & speak "${pred.label}" (${pct}%)`;
    }
  }

  commitSignText(tokenText, addSpace = true, source = 'static') {
    if (!tokenText) return;

    const current = this.outputTextarea.value;
    if (addSpace) {
      this.finalizePendingSpelledWord(false);
      const sep = !current || /\s$/.test(current) ? '' : ' ';
      this.outputTextarea.value = `${current}${sep}${tokenText}`;
      this.wordEntries.push({
        id: this.nextEntryId++,
        text: tokenText,
        source,
        isChar: false,
      });
    } else {
      this.outputTextarea.value = `${current}${tokenText}`;
      this.pendingSpelledChars += tokenText;
      this.wordEntries.push({
        id: this.nextEntryId++,
        text: tokenText,
        source,
        isChar: true,
      });
    }

    this.outputTextarea.scrollTop = this.outputTextarea.scrollHeight;
    this.renderWordStream();

    if (this.detectedSub) {
      this.detectedSub.textContent = `Confirmed: "${tokenText}"`;
    }

    // Immediate audio feedback
    if (this.autoSpeak) {
      this.speakText(tokenText);
    }

    // Schedule sentence / spelled-word auto-speak after brief signing pause
    this.scheduleSentencePauseSpeak();
  }

  finalizePendingSpelledWord(speakIt = false) {
    if (!this.pendingSpelledChars) return;
    const word = this.pendingSpelledChars;
    this.pendingSpelledChars = '';
    if (speakIt && this.autoSpeakSentence && word.length > 1) {
      this.speakText(word.toLowerCase());
    }
  }

  scheduleSentencePauseSpeak() {
    clearTimeout(this.sentencePauseTimer);
    if (!this.autoSpeakSentence) return;

    this.sentencePauseTimer = setTimeout(() => {
      // If user was fingerspelling letters, speak the assembled word cleanly
      if (this.pendingSpelledChars.length > 1) {
        const spelledWord = this.pendingSpelledChars.toLowerCase();
        this.pendingSpelledChars = '';
        this.speakText(spelledWord);
        return;
      }

      // Otherwise speak the latest assembled sentence if it has 2+ words and wasn't just spoken
      const full = this.outputTextarea.value.trim();
      if (!full) return;
      const parts = full.split(/(?<=[.!?])\s+/).filter(Boolean);
      const latestSentence = parts[parts.length - 1] || full;
      const wordCount = latestSentence.split(/\s+/).filter(Boolean).length;

      if (wordCount >= 2 && latestSentence !== this.lastSpokenSentence) {
        this.lastSpokenSentence = latestSentence;
        this.speakText(latestSentence);
      }
    }, this.sentencePauseMs);
  }

  deleteLastWord() {
    const val = this.outputTextarea.value.trimEnd();
    if (!val) {
      this.wordEntries = [];
      this.pendingSpelledChars = '';
      this.renderWordStream();
      return;
    }
    const lastSpace = val.lastIndexOf(' ');
    this.outputTextarea.value = lastSpace === -1 ? '' : val.slice(0, lastSpace + 1);
    if (this.wordEntries.length > 0) {
      this.wordEntries.pop();
    }
    this.pendingSpelledChars = '';
    this.renderWordStream();
  }

  renderWordStream() {
    if (!this.wordStream) return;
    if (!this.wordEntries.length) {
      this.wordStream.innerHTML = '<span class="s2v-stream-empty">Detected signs appear here as clickable word chips — click any word to hear it again.</span>';
      return;
    }

    this.wordStream.innerHTML = this.wordEntries
      .slice(-24)
      .map(
        (entry) => `
          <span class="s2v-word-chip chip-src-${entry.source}" data-entry-id="${entry.id}">
            <button type="button" class="s2v-chip-speak" data-speak-chip="${entry.text.replace(/"/g, '&quot;')}" title="Click to speak '${entry.text}'">
              ${entry.text}
            </button>
            <button type="button" class="s2v-chip-del" data-del-id="${entry.id}" aria-label="Remove ${entry.text}" title="Remove">×</button>
          </span>
        `
      )
      .join('');

    this.wordStream.querySelectorAll('[data-speak-chip]').forEach((btn) => {
      btn.addEventListener('click', () => this.speakText(btn.dataset.speakChip));
    });

    this.wordStream.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.delId, 10);
        this.wordEntries = this.wordEntries.filter((e) => e.id !== id);
        this.outputTextarea.value = this.wordEntries
          .map((e, i) => (e.isChar || i === 0 ? e.text : ` ${e.text}`))
          .join('');
        this.renderWordStream();
      });
    });

    this.wordStream.scrollLeft = this.wordStream.scrollWidth;
  }

  resetDetectedCard() {
    this.lastVisualKey = '';
    if (this.detectedLabel) this.detectedLabel.textContent = 'Waiting for sign...';
    if (this.detectedSub) this.detectedSub.textContent = 'Hold a hand sign steady (or wave for Goodbye) to speak it aloud.';
    if (this.detectedVisual) this.detectedVisual.innerHTML = '<span class="s2v-hero-emoji" aria-hidden="true">🖐️</span>';
    if (this.holdFill) this.holdFill.style.width = '0%';
  }

  // ==================== Text-to-Speech Output ====================

  populateVoices() {
    if (!this.voiceSelect || !window.speechSynthesis) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    const english = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    const list = english.length ? english : voices;
    this.voiceSelect.innerHTML = list
      .map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`)
      .join('');

    if (this.selectedVoiceURI && list.some((v) => v.voiceURI === this.selectedVoiceURI)) {
      this.voiceSelect.value = this.selectedVoiceURI;
    }
  }

  updateSpeakingUI(active, text) {
    this.isSpeaking = active;
    if (!this.speakingIndicator) return;
    this.speakingIndicator.classList.toggle('is-speaking', active);
    this.speakingIndicator.classList.toggle('hidden', !active);
    if (this.speakingText) {
      const preview = (text || '').length > 48 ? `${text.slice(0, 48)}…` : (text || '');
      this.speakingText.textContent = active ? `Speaking: "${preview}"` : '';
    }
  }

  speakText(text) {
    const clean = (text || '').trim();
    if (!clean) {
      window.showToast('Nothing to speak yet — sign or tap a card first');
      return;
    }
    if (!window.speechSynthesis) {
      window.showToast('Text-to-Speech is not supported in this browser.');
      return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.rate = this.speechRate;
    utter.pitch = 1.0;

    if (this.selectedVoiceURI) {
      const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === this.selectedVoiceURI);
      if (match) utter.voice = match;
    }

    utter.onstart = () => this.updateSpeakingUI(true, clean);
    utter.onend = () => this.updateSpeakingUI(false, '');
    utter.onerror = () => this.updateSpeakingUI(false, '');

    window.speechSynthesis.speak(utter);
  }

  stopSpeaking() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.updateSpeakingUI(false, '');
  }

  // ==================== Interactive Sign-to-Voice Keypad ====================

  renderKeypad(cat) {
    if (!this.keypadGrid || !window.ASL_DATA) return;
    const data = window.ASL_DATA;

    if (cat === 'phrases') {
      const seen = new Set();
      const entries = Object.entries(data.phrases).filter(([, meta]) => {
        if (seen.has(meta.label)) return false;
        seen.add(meta.label);
        return true;
      });
      this.keypadGrid.innerHTML = entries
        .map(([, meta]) => {
          const visual = meta.svgKey && window.renderASLHandSVG
            ? window.renderASLHandSVG(meta.svgKey, { size: 52, title: meta.label })
            : `<span class="ref-phrase-emoji" aria-hidden="true">${meta.emoji}</span>`;
          const spoken = meta.label.charAt(0) + meta.label.slice(1).toLowerCase();
          return `
            <button type="button" class="sign-ref-card s2v-key-phrase" data-speak-word="${spoken}" title="Tap to add & speak '${spoken}'">
              <span class="ref-visual">${visual}</span>
              <span class="ref-label">${meta.label}</span>
            </button>
          `;
        })
        .join('');

      this.keypadGrid.querySelectorAll('[data-speak-word]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.commitSignText(btn.dataset.speakWord, true, 'keypad');
        });
      });
      return;
    }

    const src = cat === 'digits' ? data.digits : data.letters;
    this.keypadGrid.innerHTML = Object.entries(src)
      .map(
        ([k]) => `
          <button type="button" class="sign-ref-card" data-speak-char="${k}" title="Tap to add & speak '${k}'">
            <span class="ref-visual">${window.renderASLHandSVG(k, { size: 56, title: `ASL ${k}` })}</span>
            <span class="ref-label">${k}</span>
          </button>
        `
      )
      .join('');

    this.keypadGrid.querySelectorAll('[data-speak-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.commitSignText(btn.dataset.speakChar, false, 'keypad');
      });
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.signToVoiceController = new SignToVoiceController();
});
