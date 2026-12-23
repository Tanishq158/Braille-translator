/**
 * Video / Audio / Live Camera / Voice -> ASL Sign Language Controller.
 * Converts spoken audio coming through videos, live webcam mic, timed
 * .vtt/.srt captions, or typed text into animated American Sign Language (ASL).
 */

class SignLanguageController {
  constructor() {
    this.tokens = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.playTimer = null;
    this.speed = 1; // 0.5, 1, 1.5, 2
    this.mode = 'smart'; // 'smart' (phrases + fingerspelling) or 'fingerspell'
    this.loop = false;
    this.dictationBaseText = '';
    this.activeRefTab = 'letters';
    this.sourceMode = 'video'; // 'video' | 'camera' | 'voice'

    // Media & Captions state
    this.mediaObjectUrl = null;
    this.activeMediaEl = null; // HTMLVideoElement or HTMLAudioElement
    this.isListeningToVideo = false;
    this.cues = []; // Array<{ start: number, end: number, text: string }>
    this.activeCueIndex = -1;

    // Web Audio API level meter cache (createMediaElementSource allowed once/element)
    this.audioCtx = null;
    this.mediaSourceMap = new WeakMap();
    this.analyserNode = null;
    this.levelRafId = null;

    // Live Camera state
    this.cameraStream = null;
    this.isCameraMicActive = false;

    this.init();
  }

  init() {
    this.cacheElements();
    if (!this.textarea) return;

    this.renderQuickExamples();
    this.renderReferenceChart('letters');
    this.bindEvents();
    this.syncLanguageSelect();
    this.updateStageEmpty();
  }

  cacheElements() {
    // Source mode tabs & panels
    this.sourceTabs = document.querySelectorAll('.sign-source-tab');
    this.mediaPanel = document.getElementById('sign-media-panel');
    this.cameraPanel = document.getElementById('sign-camera-panel');
    this.voicePanel = document.getElementById('sign-voice-panel');

    // Video / Audio file elements
    this.mediaInput = document.getElementById('sign-media-input');
    this.captionInput = document.getElementById('sign-caption-input');
    this.mediaDropzone = document.getElementById('sign-media-dropzone');
    this.mediaActiveWrap = document.getElementById('sign-media-active');
    this.videoFrame = document.getElementById('sign-video-frame');
    this.videoPlayer = document.getElementById('sign-video-player');
    this.audioPlayer = document.getElementById('sign-audio-player');
    this.captionOverlay = document.getElementById('sign-caption-overlay');
    this.mediaFilename = document.getElementById('sign-media-filename');
    this.audioLevelFill = document.getElementById('sign-audio-level-fill');
    this.listenVideoBtn = document.getElementById('sign-listen-video-btn');
    this.listenVideoLabel = document.getElementById('sign-listen-video-label');
    this.attachCaptionBtn = document.getElementById('sign-attach-caption-btn');
    this.captionBtnLabel = document.getElementById('sign-caption-btn-label');
    this.removeMediaBtn = document.getElementById('sign-remove-media-btn');
    this.cuesPanel = document.getElementById('sign-cues-panel');
    this.cuesTitle = document.getElementById('sign-cues-title');
    this.cuesList = document.getElementById('sign-cues-list');
    this.clearCuesBtn = document.getElementById('sign-clear-cues-btn');

    // Live Camera elements
    this.cameraVideo = document.getElementById('sign-camera-video');
    this.cameraPlaceholder = document.getElementById('sign-camera-placeholder');
    this.cameraCaption = document.getElementById('sign-camera-caption');
    this.cameraToggleBtn = document.getElementById('sign-camera-toggle-btn');
    this.cameraToggleLabel = document.getElementById('sign-camera-toggle-label');
    this.cameraMicBtn = document.getElementById('sign-camera-mic-btn');
    this.cameraMicLabel = document.getElementById('sign-camera-mic-label');

    // Voice & shared speech elements
    this.micBtn = document.getElementById('sign-mic-btn');
    this.micBtnLabel = document.getElementById('sign-mic-btn-label');
    this.voiceStatusBar = document.getElementById('sign-voice-status');
    this.interimPreview = document.getElementById('sign-interim-preview');
    this.langSelect = document.getElementById('sign-lang-select');
    this.stopVoiceBtn = document.getElementById('sign-voice-stop-btn');

    // Shared transcript & utility elements
    this.textarea = document.getElementById('sign-textarea');
    this.charCount = document.getElementById('sign-char-count');
    this.clearBtn = document.getElementById('sign-clear-btn');
    this.pasteBtn = document.getElementById('sign-paste-btn');
    this.fromTranslatorBtn = document.getElementById('sign-from-translator-btn');
    this.copyGlossBtn = document.getElementById('sign-copy-gloss-btn');
    this.quickExamplesEl = document.getElementById('sign-quick-examples');

    // Mode & stage elements
    this.modeSmartBtn = document.getElementById('sign-mode-smart');
    this.modeSpellBtn = document.getElementById('sign-mode-spell');
    this.stageVisual = document.getElementById('sign-stage-visual');
    this.stageLabel = document.getElementById('sign-stage-label');
    this.stageType = document.getElementById('sign-stage-type');
    this.stageWordContext = document.getElementById('sign-stage-word-context');
    this.stageDesc = document.getElementById('sign-stage-desc');
    this.stageProgress = document.getElementById('sign-stage-progress');
    this.stageProgressFill = document.getElementById('sign-progress-fill');

    // Playback elements
    this.prevBtn = document.getElementById('sign-prev-btn');
    this.playBtn = document.getElementById('sign-play-btn');
    this.nextBtn = document.getElementById('sign-next-btn');
    this.replayBtn = document.getElementById('sign-replay-btn');
    this.loopBtn = document.getElementById('sign-loop-btn');
    this.speedBtns = document.querySelectorAll('.sign-speed-btn');

    // Sequence & reference elements
    this.sequenceStream = document.getElementById('sign-sequence-stream');
    this.statSigns = document.getElementById('sign-stat-total');
    this.statPhrases = document.getElementById('sign-stat-phrases');
    this.statSpelled = document.getElementById('sign-stat-spelled');
    this.refTabs = document.querySelectorAll('.sign-ref-tab');
    this.refGrid = document.getElementById('sign-ref-grid');
  }

  bindEvents() {
    // Source mode switching
    this.sourceTabs.forEach((tab) => {
      tab.addEventListener('click', () => this.switchSourceMode(tab.dataset.srcmode));
    });

    // Video/Audio dropzone & file inputs
    if (this.mediaDropzone && this.mediaInput) {
      this.mediaDropzone.addEventListener('click', () => this.mediaInput.click());
      this.mediaDropzone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.mediaInput.click();
        }
      });
      this.mediaDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        this.mediaDropzone.classList.add('dragover');
      });
      this.mediaDropzone.addEventListener('dragleave', () => {
        this.mediaDropzone.classList.remove('dragover');
      });
      this.mediaDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        this.mediaDropzone.classList.remove('dragover');
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        if (files.length) this.handleDroppedFiles(files);
      });
      this.mediaInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.loadMediaFile(e.target.files[0]);
        }
        e.target.value = '';
      });
    }

    if (this.attachCaptionBtn && this.captionInput) {
      this.attachCaptionBtn.addEventListener('click', () => this.captionInput.click());
      this.captionInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.loadCaptionFile(e.target.files[0]);
        }
        e.target.value = '';
      });
    }

    if (this.clearCuesBtn) {
      this.clearCuesBtn.addEventListener('click', () => this.clearCaptions());
    }

    if (this.removeMediaBtn) {
      this.removeMediaBtn.addEventListener('click', () => this.clearMedia());
    }

    if (this.listenVideoBtn) {
      this.listenVideoBtn.addEventListener('click', () => this.toggleListenToVideo());
    }

    // Bind media playback events on both video & audio players
    [this.videoPlayer, this.audioPlayer].forEach((el) => {
      if (!el) return;
      el.addEventListener('play', () => {
        this.startAudioLevelMeter(el);
      });
      el.addEventListener('pause', () => {
        this.stopAudioLevelMeter();
      });
      el.addEventListener('ended', () => {
        this.stopAudioLevelMeter();
        if (this.isListeningToVideo && window.brailleSpeech) {
          window.brailleSpeech.stopListening(true);
          this.setVoiceUI(false, { announce: false });
          window.showToast('Video finished — stopped listening');
        }
      });
      el.addEventListener('timeupdate', () => this.syncCueToTime(el.currentTime));
      el.addEventListener('seeked', () => this.syncCueToTime(el.currentTime, true));
    });

    // Live Camera controls
    if (this.cameraToggleBtn) {
      this.cameraToggleBtn.addEventListener('click', () => this.toggleCamera());
    }
    if (this.cameraMicBtn) {
      this.cameraMicBtn.addEventListener('click', () => this.toggleVoiceDictation('camera'));
    }

    // Voice/Text controls
    if (this.textarea) {
      this.textarea.addEventListener('input', () => {
        this.rebuildSequence(true);
      });
    }
    if (this.micBtn) {
      this.micBtn.addEventListener('click', () => this.toggleVoiceDictation('voice'));
    }
    if (this.stopVoiceBtn) {
      this.stopVoiceBtn.addEventListener('click', () => {
        window.brailleSpeech.stopListening();
      });
    }
    if (this.langSelect) {
      this.langSelect.addEventListener('change', (e) => {
        const lang = e.target.value;
        window.brailleSpeech.setLanguage(lang);
        const mainLang = document.getElementById('voice-lang-select');
        if (mainLang) mainLang.value = lang;
        window.showToast(`Voice language set to ${lang}`);
      });
    }

    // Utility buttons
    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => {
        window.brailleSpeech.stopListening(true);
        this.setVoiceUI(false, { announce: false });
        this.stopPlayback();
        this.textarea.value = '';
        this.dictationBaseText = '';
        this.rebuildSequence(true);
        window.showToast('Cleared sign language input');
      });
    }
    if (this.pasteBtn) {
      this.pasteBtn.addEventListener('click', async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            this.textarea.value = this.joinText(this.textarea.value, text);
            this.rebuildSequence(true);
            window.showToast('Pasted clipboard message');
          }
        } catch (err) {
          window.showToast('Please allow clipboard permission');
        }
      });
    }
    if (this.fromTranslatorBtn) {
      this.fromTranslatorBtn.addEventListener('click', () => {
        const src = document.getElementById('source-textarea');
        const out = document.getElementById('target-output-display');
        let englishText = '';
        if (window.currentDirection === 'text-to-braille' && src) {
          englishText = src.value.trim();
        } else if (out && out.textContent.trim() !== '⠀') {
          englishText = out.textContent.trim();
        }
        if (!englishText) {
          window.showToast('Enter some English text in the Translator first');
          return;
        }
        this.textarea.value = englishText;
        this.rebuildSequence(true);
        window.showToast('Imported text from Translator');
      });
    }
    if (this.copyGlossBtn) {
      this.copyGlossBtn.addEventListener('click', () => {
        if (!this.tokens.length) {
          window.showToast('Nothing to copy yet');
          return;
        }
        const gloss = this.tokens
          .filter((t) => t.kind !== 'break')
          .map((t) => (t.kind === 'phrase' ? `[${t.gloss || t.label}]` : t.label))
          .join(' ');
        navigator.clipboard.writeText(gloss).then(() => {
          window.showToast('Copied ASL gloss sequence!');
        });
      });
    }

    // Mode & playback controls
    if (this.modeSmartBtn) this.modeSmartBtn.addEventListener('click', () => this.setMode('smart'));
    if (this.modeSpellBtn) this.modeSpellBtn.addEventListener('click', () => this.setMode('fingerspell'));
    if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.step(-1));
    if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.step(1));
    if (this.playBtn) this.playBtn.addEventListener('click', () => this.togglePlay());
    if (this.replayBtn) this.replayBtn.addEventListener('click', () => this.replay());
    if (this.loopBtn) {
      this.loopBtn.addEventListener('click', () => {
        this.loop = !this.loop;
        this.loopBtn.classList.toggle('active', this.loop);
        this.loopBtn.setAttribute('aria-pressed', String(this.loop));
        window.showToast(this.loop ? 'Loop playback enabled' : 'Loop playback disabled');
      });
    }
    this.speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.speed = parseFloat(btn.dataset.speed) || 1;
        this.speedBtns.forEach((b) => b.classList.toggle('active', b === btn));
        if (this.isPlaying) this.scheduleNextTick();
      });
    });

    // Reference chart tabs
    this.refTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const cat = tab.dataset.refcat;
        this.activeRefTab = cat;
        this.refTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        this.renderReferenceChart(cat);
      });
    });

    // Keyboard shortcuts while Sign Language view is active
    window.addEventListener('keydown', (e) => {
      const signView = document.getElementById('sign-view');
      if (!signView || !signView.classList.contains('active')) return;
      const tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (tag === 'textarea' || tag === 'input' || tag === 'select' || tag === 'video' || tag === 'audio') return;

      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.step(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.step(-1);
      }
    });
  }

  // ==================== Source Mode & Cleanup ====================

  switchSourceMode(mode) {
    if (this.sourceMode === mode) return;
    // Cleanly stop active mic/camera/media when switching source panels
    if (window.brailleSpeech && window.brailleSpeech.isListening) {
      window.brailleSpeech.stopListening(true);
    }
    this.setVoiceUI(false, { announce: false });
    if (this.sourceMode === 'camera' && mode !== 'camera') {
      this.stopCamera();
    }
    if (this.sourceMode === 'video' && mode !== 'video' && this.activeMediaEl) {
      this.activeMediaEl.pause();
      this.stopAudioLevelMeter();
    }

    this.sourceMode = mode;
    this.sourceTabs.forEach((t) => {
      const active = t.dataset.srcmode === mode;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    if (this.mediaPanel) this.mediaPanel.classList.toggle('hidden', mode !== 'video');
    if (this.cameraPanel) this.cameraPanel.classList.toggle('hidden', mode !== 'camera');
    if (this.voicePanel) this.voicePanel.classList.toggle('hidden', mode !== 'voice');
  }

  deactivate() {
    this.stopPlayback();
    this.setVoiceUI(false, { announce: false });
    this.stopCamera();
    if (this.activeMediaEl) {
      this.activeMediaEl.pause();
    }
    this.stopAudioLevelMeter();
  }

  // ==================== Video / Audio File Handling ====================

  handleDroppedFiles(files) {
    const captionFile = files.find((f) => /\.(vtt|srt)$/i.test(f.name));
    const mediaFile = files.find((f) => f.type.startsWith('video/') || f.type.startsWith('audio/') || /\.(mp4|webm|mov|m4v|ogg|mp3|wav|m4a)$/i.test(f.name));

    if (mediaFile) this.loadMediaFile(mediaFile);
    if (captionFile) this.loadCaptionFile(captionFile);
    if (!mediaFile && !captionFile) {
      window.showToast('Please drop a video (.mp4/.webm/.mov), audio (.mp3/.wav), or caption (.vtt/.srt) file.');
    }
  }

  loadMediaFile(file) {
    const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|m4a)$/i.test(file.name);

    // Release previous object URL
    if (this.mediaObjectUrl) {
      URL.revokeObjectURL(this.mediaObjectUrl);
      this.mediaObjectUrl = null;
    }

    this.mediaObjectUrl = URL.createObjectURL(file);
    this.clearCaptions();

    if (isAudio) {
      if (this.videoPlayer) {
        this.videoPlayer.pause();
        this.videoPlayer.removeAttribute('src');
        this.videoPlayer.classList.add('hidden');
      }
      if (this.audioPlayer) {
        this.audioPlayer.src = this.mediaObjectUrl;
        this.audioPlayer.classList.remove('hidden');
      }
      this.activeMediaEl = this.audioPlayer;
      if (this.videoFrame) this.videoFrame.classList.add('is-audio-only');
    } else {
      if (this.audioPlayer) {
        this.audioPlayer.pause();
        this.audioPlayer.removeAttribute('src');
        this.audioPlayer.classList.add('hidden');
      }
      if (this.videoPlayer) {
        this.videoPlayer.src = this.mediaObjectUrl;
        this.videoPlayer.classList.remove('hidden');
      }
      this.activeMediaEl = this.videoPlayer;
      if (this.videoFrame) this.videoFrame.classList.remove('is-audio-only');
    }

    if (this.mediaFilename) this.mediaFilename.textContent = file.name;
    if (this.mediaDropzone) this.mediaDropzone.classList.add('hidden');
    if (this.mediaActiveWrap) this.mediaActiveWrap.classList.remove('hidden');
    if (this.audioLevelFill) this.audioLevelFill.style.width = '0%';

    window.showToast(`Loaded ${file.name} — play & listen or attach .vtt/.srt captions`);
  }

  clearMedia() {
    if (window.brailleSpeech && this.isListeningToVideo) {
      window.brailleSpeech.stopListening(true);
    }
    this.setVoiceUI(false, { announce: false });
    this.stopAudioLevelMeter();
    this.clearCaptions();

    [this.videoPlayer, this.audioPlayer].forEach((el) => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
    });
    if (this.mediaObjectUrl) {
      URL.revokeObjectURL(this.mediaObjectUrl);
      this.mediaObjectUrl = null;
    }
    this.activeMediaEl = null;

    if (this.mediaActiveWrap) this.mediaActiveWrap.classList.add('hidden');
    if (this.mediaDropzone) this.mediaDropzone.classList.remove('hidden');
    if (this.audioLevelFill) this.audioLevelFill.style.width = '0%';
  }

  toggleListenToVideo() {
    if (!this.activeMediaEl) {
      window.showToast('Load a video or audio file first');
      return;
    }
    if (this.isListeningToVideo && window.brailleSpeech.isListening) {
      window.brailleSpeech.stopListening();
      return;
    }
    if (this.activeMediaEl.muted) {
      this.activeMediaEl.muted = false;
      window.showToast('Unmuted video so its audio can be heard');
    }
    this.toggleVoiceDictation('video');
    if (this.activeMediaEl.paused) {
      this.activeMediaEl.play().catch(() => {
        window.showToast('Click Play on the video player to start audio');
      });
    }
  }

  // ==================== Web Audio API Live Level Meter ====================

  startAudioLevelMeter(mediaEl) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || !this.audioLevelFill) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      let bundle = this.mediaSourceMap.get(mediaEl);
      if (!bundle) {
        const source = this.audioCtx.createMediaElementSource(mediaEl);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(this.audioCtx.destination);
        bundle = { source, analyser };
        this.mediaSourceMap.set(mediaEl, bundle);
      }

      this.analyserNode = bundle.analyser;
      const dataArray = new Uint8Array(this.analyserNode.frequencyBinCount);

      cancelAnimationFrame(this.levelRafId);
      const tick = () => {
        if (!this.analyserNode || !this.activeMediaEl || this.activeMediaEl.paused) {
          if (this.audioLevelFill) this.audioLevelFill.style.width = '0%';
          return;
        }
        this.analyserNode.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        const pct = Math.min(100, Math.round((avg / 110) * 100));
        if (this.audioLevelFill) this.audioLevelFill.style.width = `${pct}%`;
        this.levelRafId = requestAnimationFrame(tick);
      };
      this.levelRafId = requestAnimationFrame(tick);
    } catch (e) {
      // Safe fallback if browser restricts analyser node
    }
  }

  stopAudioLevelMeter() {
    cancelAnimationFrame(this.levelRafId);
    this.levelRafId = null;
    if (this.audioLevelFill) this.audioLevelFill.style.width = '0%';
  }

  // ==================== Subtitle (.vtt / .srt) Parsing & Sync ====================

  parseTimestamp(ts) {
    // Supports HH:MM:SS.mmm, HH:MM:SS,mmm, and MM:SS.mmm
    const clean = ts.trim().replace(',', '.');
    const parts = clean.split(':').map(Number);
    if (parts.some(Number.isNaN)) return NaN;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return NaN;
  }

  parseSubtitles(rawContent) {
    if (!rawContent) return [];
    const normalized = rawContent
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/^WEBVTT[^\n]*\n?/i, '');

    const blocks = normalized.split(/\n{2,}/);
    const cues = [];

    for (const block of blocks) {
      const lines = block.trim().split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (/^NOTE\b/i.test(lines[0]) || /^STYLE\b/i.test(lines[0])) continue;

      const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeLineIdx === -1) continue;

      const match = lines[timeLineIdx].match(/(\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}[,.]\d{1,3}/);
      if (!match) continue;

      const [startStr, endStr] = match[0].split('-->');
      const start = this.parseTimestamp(startStr);
      const end = this.parseTimestamp(endStr);
      if (Number.isNaN(start) || Number.isNaN(end)) continue;

      const text = lines
        .slice(timeLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (text) {
        cues.push({ start, end, text });
      }
    }

    return cues.sort((a, b) => a.start - b.start);
  }

  formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  loadCaptionFile(file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target.result || '';
      const parsed = this.parseSubtitles(content);
      if (!parsed.length) {
        window.showToast('Could not find valid timestamped cues in that caption file.');
        return;
      }
      this.cues = parsed;
      this.activeCueIndex = -1;
      this.renderCuesList();
      if (this.cuesTitle) this.cuesTitle.textContent = `Synced Captions (${parsed.length} lines)`;
      if (this.captionBtnLabel) this.captionBtnLabel.textContent = 'Replace .vtt/.srt';
      if (this.cuesPanel) this.cuesPanel.classList.remove('hidden');

      // Populate initial cue or sync immediately
      if (this.activeMediaEl) {
        this.syncCueToTime(this.activeMediaEl.currentTime, true);
      }
      window.showToast(`Loaded ${parsed.length} synced captions from ${file.name}`);
    };
    reader.readAsText(file);
  }

  clearCaptions() {
    this.cues = [];
    this.activeCueIndex = -1;
    if (this.cuesPanel) this.cuesPanel.classList.add('hidden');
    if (this.cuesList) this.cuesList.innerHTML = '';
    if (this.captionOverlay) {
      this.captionOverlay.textContent = '';
      this.captionOverlay.classList.add('hidden');
    }
    if (this.captionBtnLabel) this.captionBtnLabel.textContent = 'Attach .vtt/.srt';
  }

  renderCuesList() {
    if (!this.cuesList) return;
    this.cuesList.innerHTML = this.cues
      .map(
        (cue, idx) => `
          <button type="button" class="sign-cue-row" data-cue-idx="${idx}" role="listitem">
            <span class="cue-time">${this.formatTime(cue.start)}</span>
            <span class="cue-text">${cue.text}</span>
          </button>
        `
      )
      .join('');

    this.cuesList.querySelectorAll('.sign-cue-row').forEach((row) => {
      row.addEventListener('click', () => {
        const idx = parseInt(row.dataset.cueIdx, 10);
        const cue = this.cues[idx];
        if (!cue) return;
        if (this.activeMediaEl) {
          this.activeMediaEl.currentTime = cue.start + 0.05;
        }
        this.activateCue(idx, true);
      });
    });
  }

  syncCueToTime(currentTime, force = false) {
    if (!this.cues.length) return;
    const idx = this.cues.findIndex((c) => currentTime >= c.start && currentTime <= c.end);
    if (idx === -1) {
      if (this.captionOverlay && !force) {
        this.captionOverlay.classList.add('hidden');
      }
      return;
    }
    if (idx !== this.activeCueIndex || force) {
      this.activateCue(idx, true);
    }
  }

  activateCue(idx, autoPlaySigns = false) {
    const cue = this.cues[idx];
    if (!cue) return;
    this.activeCueIndex = idx;

    if (this.captionOverlay) {
      this.captionOverlay.textContent = cue.text;
      this.captionOverlay.classList.remove('hidden');
    }

    if (this.cuesList) {
      this.cuesList.querySelectorAll('.sign-cue-row').forEach((row) => {
        const active = parseInt(row.dataset.cueIdx, 10) === idx;
        row.classList.toggle('active', active);
        if (active) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    if (this.textarea) {
      this.textarea.value = cue.text;
      this.rebuildSequence(true);
      if (autoPlaySigns && this.getPlayableIndices().length > 0) {
        this.isPlaying = true;
        this.updatePlayButton();
        this.scheduleNextTick();
      }
    }
  }

  // ==================== Live Camera Handling ====================

  async toggleCamera() {
    if (this.cameraStream) {
      this.stopCamera();
      window.showToast('Camera stopped');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      window.showToast('Camera access is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      this.cameraStream = stream;
      if (this.cameraVideo) {
        this.cameraVideo.srcObject = stream;
      }
      if (this.cameraPlaceholder) this.cameraPlaceholder.classList.add('hidden');
      if (this.cameraToggleLabel) this.cameraToggleLabel.textContent = 'Stop Camera';
      if (this.cameraToggleBtn) this.cameraToggleBtn.setAttribute('aria-pressed', 'true');
      window.showToast('Live camera started — click Start Mic → ASL to translate speech');
    } catch (err) {
      const msg = err && err.name === 'NotAllowedError'
        ? 'Camera permission denied. Please allow camera access in your browser.'
        : 'Could not start camera. Make sure no other app is using it.';
      window.showToast(msg);
    }
  }

  stopCamera() {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((track) => track.stop());
      this.cameraStream = null;
    }
    if (this.cameraVideo) {
      this.cameraVideo.srcObject = null;
    }
    if (this.cameraPlaceholder) this.cameraPlaceholder.classList.remove('hidden');
    if (this.cameraCaption) {
      this.cameraCaption.textContent = '';
      this.cameraCaption.classList.add('hidden');
    }
    if (this.cameraToggleLabel) this.cameraToggleLabel.textContent = 'Start Camera';
    if (this.cameraToggleBtn) this.cameraToggleBtn.setAttribute('aria-pressed', 'false');
  }

  // ==================== Speech Recognition Integration ====================

  syncLanguageSelect() {
    if (this.langSelect && window.brailleSpeech) {
      this.langSelect.value = window.brailleSpeech.lang;
    }
  }

  joinText(baseText, segment) {
    if (!baseText) return (segment || '').trimStart();
    if (!segment) return baseText;
    if (/\s$/.test(baseText) || /^\s/.test(segment) || /^[,.;:!?]/.test(segment)) {
      return baseText + segment;
    }
    return `${baseText} ${segment}`;
  }

  setVoiceUI(isListening, meta = {}) {
    const listeningVideo = isListening && this.isListeningToVideo;
    const listeningCamera = isListening && this.isCameraMicActive;
    const listeningVoice = isListening && !this.isListeningToVideo && !this.isCameraMicActive;

    if (!isListening) {
      this.isListeningToVideo = false;
      this.isCameraMicActive = false;
    }

    if (this.micBtn) {
      this.micBtn.classList.toggle('listening', listeningVoice);
      this.micBtn.setAttribute('aria-pressed', String(listeningVoice));
    }
    if (this.micBtnLabel) {
      this.micBtnLabel.textContent = listeningVoice ? 'Stop Voice Message' : 'Record Voice Message';
    }
    if (this.listenVideoBtn) {
      this.listenVideoBtn.classList.toggle('listening', listeningVideo);
      this.listenVideoBtn.setAttribute('aria-pressed', String(listeningVideo));
    }
    if (this.listenVideoLabel) {
      this.listenVideoLabel.textContent = listeningVideo ? 'Stop Listening to Video' : 'Listen to Video Audio → ASL';
    }
    if (this.cameraMicBtn) {
      this.cameraMicBtn.classList.toggle('listening', listeningCamera);
      this.cameraMicBtn.setAttribute('aria-pressed', String(listeningCamera));
    }
    if (this.cameraMicLabel) {
      this.cameraMicLabel.textContent = listeningCamera ? 'Stop Mic → ASL' : 'Start Mic → ASL';
    }
    if (this.voiceStatusBar) {
      this.voiceStatusBar.classList.toggle('hidden', !isListening);
    }
    if (isListening && this.interimPreview) {
      this.interimPreview.textContent = listeningVideo
        ? 'Listening to audio coming from your video...'
        : 'Speak clearly to translate into ASL...';
    }
    if (!isListening && !meta.hadError && meta.announce !== false) {
      window.showToast('Stopped listening');
    }
  }

  toggleVoiceDictation(origin = 'voice') {
    if (!window.brailleSpeech) return;
    this.syncLanguageSelect();

    if (!window.brailleSpeech.isListening) {
      this.dictationBaseText = this.textarea.value;
      this.isListeningToVideo = origin === 'video';
      this.isCameraMicActive = origin === 'camera';
    }

    window.brailleSpeech.toggleVoiceInput(
      ({ finalTranscript, interimTranscript, fullTranscript }) => {
        this.textarea.value = this.joinText(this.dictationBaseText, fullTranscript);
        this.textarea.scrollTop = this.textarea.scrollHeight;

        const liveLine = interimTranscript || finalTranscript;
        if (this.interimPreview) {
          this.interimPreview.textContent = interimTranscript
            || (finalTranscript ? 'Speak next phrase...' : 'Listening...');
        }
        if (this.isListeningToVideo && this.captionOverlay && liveLine) {
          this.captionOverlay.textContent = liveLine.slice(-120);
          this.captionOverlay.classList.remove('hidden');
        }
        if (this.isCameraMicActive && this.cameraCaption && liveLine) {
          this.cameraCaption.textContent = liveLine.slice(-120);
          this.cameraCaption.classList.remove('hidden');
        }

        this.rebuildSequence(false);
      },
      (isListening, meta = {}) => {
        this.setVoiceUI(isListening, meta);
        if (isListening) {
          const msg = origin === 'video'
            ? 'Listening to video audio — play unmuted to translate into ASL'
            : 'Listening for speech → ASL';
          window.showToast(msg);
        }
      },
      (errMessage) => {
        window.showToast(errMessage);
      }
    );
  }

  // ==================== ASL Tokenizer & Stage Playback ====================

  setMode(mode) {
    this.mode = mode;
    if (this.modeSmartBtn) this.modeSmartBtn.classList.toggle('active', mode === 'smart');
    if (this.modeSpellBtn) this.modeSpellBtn.classList.toggle('active', mode === 'fingerspell');
    this.rebuildSequence(true);
  }

  tokenize(text) {
    const cleaned = (text || '').trim();
    if (!cleaned) return [];

    const data = window.ASL_DATA;
    const phrases = data.phrases || {};
    const phraseKeys = Object.keys(phrases).sort((a, b) => b.split(' ').length - a.split(' ').length);

    const words = cleaned.match(/[A-Za-z0-9']+/g) || [];
    const tokens = [];

    let i = 0;
    while (i < words.length) {
      let matchedPhrase = null;
      let matchedLen = 0;

      if (this.mode === 'smart') {
        for (const key of phraseKeys) {
          const keyParts = key.split(' ');
          if (i + keyParts.length <= words.length) {
            const slice = words
              .slice(i, i + keyParts.length)
              .map((w) => w.toLowerCase().replace(/'/g, ''))
              .join(' ');
            if (slice === key) {
              matchedPhrase = phrases[key];
              matchedLen = keyParts.length;
              break;
            }
          }
        }
      }

      if (matchedPhrase) {
        tokens.push({
          kind: 'phrase',
          label: matchedPhrase.label,
          emoji: matchedPhrase.emoji,
          svgKey: matchedPhrase.svgKey || null,
          location: matchedPhrase.location,
          desc: matchedPhrase.motion,
          gloss: matchedPhrase.gloss,
          wordContext: matchedPhrase.label,
          duration: 1650,
        });
        i += matchedLen;
      } else {
        const rawWord = words[i].toUpperCase();
        const chars = rawWord.split('').filter((ch) => data.letters[ch] || data.digits[ch]);
        chars.forEach((ch, idx) => {
          const isDigit = Boolean(data.digits[ch]);
          const meta = isDigit ? data.digits[ch] : data.letters[ch];
          tokens.push({
            kind: isDigit ? 'digit' : 'letter',
            label: ch,
            svgKey: ch,
            desc: meta.desc,
            dynamic: Boolean(meta.dynamic),
            wordContext: rawWord,
            letterPos: `${idx + 1}/${chars.length}`,
            duration: meta.dynamic ? 1200 : 880,
          });
        });
        i += 1;
      }

      if (i < words.length) {
        tokens.push({ kind: 'break', label: '·' });
      }
    }

    if (tokens.length && tokens[tokens.length - 1].kind === 'break') {
      tokens.pop();
    }
    return tokens;
  }

  getPlayableIndices() {
    const indices = [];
    this.tokens.forEach((t, idx) => {
      if (t.kind !== 'break') indices.push(idx);
    });
    return indices;
  }

  rebuildSequence(resetPosition = true) {
    const text = this.textarea.value;
    if (this.charCount) this.charCount.textContent = `${text.length} chars`;

    const prevCount = this.getPlayableIndices().length;
    this.tokens = this.tokenize(text);
    const playable = this.getPlayableIndices();

    const phraseCount = this.tokens.filter((t) => t.kind === 'phrase').length;
    const spelledCount = this.tokens.filter((t) => t.kind === 'letter' || t.kind === 'digit').length;

    if (this.statSigns) this.statSigns.textContent = String(playable.length);
    if (this.statPhrases) this.statPhrases.textContent = String(phraseCount);
    if (this.statSpelled) this.statSpelled.textContent = String(spelledCount);

    this.renderSequenceStream();

    if (!playable.length) {
      this.stopPlayback();
      this.currentIndex = 0;
      this.updateStageEmpty();
      return;
    }

    if (resetPosition) {
      this.stopPlayback();
      this.currentIndex = playable[0];
    } else if (playable.length !== prevCount && !this.isPlaying) {
      this.currentIndex = playable[playable.length - 1];
    } else if (!playable.includes(this.currentIndex)) {
      this.currentIndex = playable[0];
    }

    this.renderStage(this.currentIndex);
  }

  updateStageEmpty() {
    if (this.stageVisual) {
      this.stageVisual.innerHTML = `<div class="sign-empty-icon" aria-hidden="true">🤟</div>`;
    }
    if (this.stageLabel) this.stageLabel.textContent = 'Ready to Sign';
    if (this.stageType) {
      this.stageType.textContent = 'ASL Translator';
      this.stageType.className = 'sign-type-badge badge-idle';
    }
    if (this.stageWordContext) this.stageWordContext.textContent = '';
    if (this.stageDesc) {
      this.stageDesc.textContent = 'Load a video/audio file, start your camera, record voice, or type text to see ASL signs.';
    }
    if (this.stageProgress) this.stageProgress.textContent = '0 / 0';
    if (this.stageProgressFill) this.stageProgressFill.style.width = '0%';
  }

  renderStage(tokenIdx) {
    const token = this.tokens[tokenIdx];
    if (!token || token.kind === 'break') return;

    const playable = this.getPlayableIndices();
    const pos = playable.indexOf(tokenIdx);

    if (this.stageVisual) {
      if (token.kind === 'phrase') {
        const handVisual = token.svgKey && window.renderASLHandSVG
          ? window.renderASLHandSVG(token.svgKey, { size: 145, title: `ASL sign for ${token.label}` })
          : `<div class="sign-phrase-hero-emoji" aria-hidden="true">${token.emoji}</div>`;
        this.stageVisual.innerHTML = `
          <div class="sign-stage-anim sign-stage-phrase">
            ${handVisual}
            ${token.location ? `<span class="sign-location-pill">📍 ${token.location}</span>` : ''}
          </div>
        `;
      } else {
        this.stageVisual.innerHTML = `
          <div class="sign-stage-anim">
            ${window.renderASLHandSVG(token.svgKey, { size: 165, title: `ASL fingerspelling for ${token.label}` })}
          </div>
        `;
      }
    }

    if (this.stageLabel) this.stageLabel.textContent = token.label;
    if (this.stageType) {
      if (token.kind === 'phrase') {
        this.stageType.textContent = 'ASL Word / Phrase Sign';
        this.stageType.className = 'sign-type-badge badge-phrase';
      } else if (token.kind === 'digit') {
        this.stageType.textContent = 'ASL Number';
        this.stageType.className = 'sign-type-badge badge-digit';
      } else {
        this.stageType.textContent = token.dynamic ? 'Fingerspelling (Motion)' : 'Fingerspelling';
        this.stageType.className = 'sign-type-badge badge-letter';
      }
    }
    if (this.stageWordContext) {
      this.stageWordContext.textContent =
        token.kind === 'phrase'
          ? (token.gloss ? `Gloss: ${token.gloss}` : '')
          : `Word: ${token.wordContext} (${token.letterPos})`;
    }
    if (this.stageDesc) this.stageDesc.textContent = token.desc;

    if (this.stageProgress) this.stageProgress.textContent = `${pos + 1} / ${playable.length}`;
    if (this.stageProgressFill) {
      const pct = playable.length ? ((pos + 1) / playable.length) * 100 : 0;
      this.stageProgressFill.style.width = `${pct}%`;
    }

    if (this.sequenceStream) {
      this.sequenceStream.querySelectorAll('.sign-seq-card').forEach((card) => {
        const isActive = parseInt(card.dataset.idx, 10) === tokenIdx;
        card.classList.toggle('active', isActive);
        if (isActive) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      });
    }
  }

  renderSequenceStream() {
    if (!this.sequenceStream) return;
    if (!this.tokens.length) {
      this.sequenceStream.innerHTML = `<div class="sign-seq-empty">Your ASL sign cards will appear here as video audio, captions, or speech arrive.</div>`;
      return;
    }

    this.sequenceStream.innerHTML = this.tokens
      .map((token, idx) => {
        if (token.kind === 'break') return `<span class="sign-word-gap" aria-hidden="true"></span>`;
        if (token.kind === 'phrase') {
          const inner = token.svgKey
            ? window.renderASLHandSVG(token.svgKey, { size: 52, title: `ASL ${token.label}` })
            : `<span class="seq-phrase-emoji" aria-hidden="true">${token.emoji}</span>`;
          return `
            <button type="button" class="sign-seq-card seq-phrase" data-idx="${idx}" title="${token.desc}">
              <span class="seq-badge">SIGN</span>
              <span class="seq-visual">${inner}</span>
              <span class="seq-label">${token.label}</span>
            </button>
          `;
        }
        return `
          <button type="button" class="sign-seq-card" data-idx="${idx}" title="${token.label}: ${token.desc}">
            <span class="seq-visual">${window.renderASLHandSVG(token.svgKey, { size: 54, title: `ASL ${token.label}` })}</span>
            <span class="seq-label">${token.label}</span>
          </button>
        `;
      })
      .join('');

    this.sequenceStream.querySelectorAll('.sign-seq-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.stopPlayback();
        this.currentIndex = parseInt(card.dataset.idx, 10);
        this.renderStage(this.currentIndex);
      });
    });
  }

  step(delta) {
    const playable = this.getPlayableIndices();
    if (!playable.length) return;
    this.stopPlayback();
    let pos = playable.indexOf(this.currentIndex);
    if (pos === -1) pos = 0;
    pos = (pos + delta + playable.length) % playable.length;
    this.currentIndex = playable[pos];
    this.renderStage(this.currentIndex);
  }

  togglePlay() {
    if (this.isPlaying) {
      this.stopPlayback();
      return;
    }
    const playable = this.getPlayableIndices();
    if (!playable.length) {
      window.showToast('Load a video, speak, or enter a message first');
      return;
    }
    if (this.currentIndex === playable[playable.length - 1]) {
      this.currentIndex = playable[0];
      this.renderStage(this.currentIndex);
    }
    this.isPlaying = true;
    this.updatePlayButton();
    this.scheduleNextTick();
  }

  replay() {
    const playable = this.getPlayableIndices();
    if (!playable.length) return;
    this.currentIndex = playable[0];
    this.renderStage(this.currentIndex);
    this.isPlaying = true;
    this.updatePlayButton();
    this.scheduleNextTick();
  }

  scheduleNextTick() {
    clearTimeout(this.playTimer);
    if (!this.isPlaying) return;
    const token = this.tokens[this.currentIndex];
    const baseMs = token && token.duration ? token.duration : 900;
    const delay = Math.max(250, baseMs / this.speed);

    this.playTimer = setTimeout(() => {
      const playable = this.getPlayableIndices();
      if (!playable.length) {
        this.stopPlayback();
        return;
      }
      const pos = playable.indexOf(this.currentIndex);
      if (pos + 1 < playable.length) {
        this.currentIndex = playable[pos + 1];
        this.renderStage(this.currentIndex);
        this.scheduleNextTick();
      } else if (this.loop) {
        this.currentIndex = playable[0];
        this.renderStage(this.currentIndex);
        this.scheduleNextTick();
      } else {
        this.stopPlayback();
      }
    }, delay);
  }

  stopPlayback() {
    this.isPlaying = false;
    clearTimeout(this.playTimer);
    this.updatePlayButton();
  }

  updatePlayButton() {
    if (!this.playBtn) return;
    this.playBtn.innerHTML = this.isPlaying ? '<span>⏸</span> Pause' : '<span>▶</span> Play';
    this.playBtn.setAttribute('aria-pressed', String(this.isPlaying));
  }

  renderQuickExamples() {
    if (!this.quickExamplesEl) return;
    this.quickExamplesEl.innerHTML = window.ASL_DATA.quickExamples
      .map((ex) => `<button type="button" class="example-chip" data-sign-example="${ex.text}">${ex.label}</button>`)
      .join('');

    this.quickExamplesEl.querySelectorAll('.example-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        window.brailleSpeech.stopListening(true);
        this.setVoiceUI(false, { announce: false });
        this.textarea.value = chip.dataset.signExample;
        this.rebuildSequence(true);
      });
    });
  }

  renderReferenceChart(category) {
    if (!this.refGrid) return;
    const data = window.ASL_DATA;

    if (category === 'phrases') {
      const seen = new Set();
      const entries = Object.entries(data.phrases).filter(([, meta]) => {
        if (seen.has(meta.label)) return false;
        seen.add(meta.label);
        return true;
      });
      this.refGrid.innerHTML = entries
        .map(([phrase, meta]) => {
          const visual = meta.svgKey
            ? window.renderASLHandSVG(meta.svgKey, { size: 58, title: `ASL ${meta.label}` })
            : `<span class="ref-phrase-emoji" aria-hidden="true">${meta.emoji}</span>`;
          return `
            <button type="button" class="sign-ref-card ref-card-phrase" data-ref-phrase="${phrase}" title="${meta.motion}">
              <span class="ref-visual">${visual}</span>
              <span class="ref-label">${meta.label}</span>
              <span class="ref-sub">${meta.location}</span>
            </button>
          `;
        })
        .join('');

      this.refGrid.querySelectorAll('[data-ref-phrase]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const phrase = btn.dataset.refPhrase;
          this.textarea.value = this.joinText(this.textarea.value, phrase);
          this.rebuildSequence(false);
          window.showToast(`Added "${phrase}" to message`);
        });
      });
      return;
    }

    const source = category === 'digits' ? data.digits : data.letters;
    this.refGrid.innerHTML = Object.entries(source)
      .map(
        ([key, meta]) => `
          <button type="button" class="sign-ref-card" data-ref-char="${key}" title="${meta.desc}">
            <span class="ref-visual">${window.renderASLHandSVG(key, { size: 64, title: `ASL ${key}` })}</span>
            <span class="ref-label">${key}</span>
          </button>
        `
      )
      .join('');

    this.refGrid.querySelectorAll('[data-ref-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.refChar;
        const meta = source[key];
        this.stopPlayback();
        if (this.stageVisual) {
          this.stageVisual.innerHTML = `<div class="sign-stage-anim">${window.renderASLHandSVG(key, { size: 165, title: `ASL ${key}` })}</div>`;
        }
        if (this.stageLabel) this.stageLabel.textContent = key;
        if (this.stageType) {
          this.stageType.textContent = category === 'digits' ? 'ASL Number (Reference)' : 'ASL Letter (Reference)';
          this.stageType.className = category === 'digits' ? 'sign-type-badge badge-digit' : 'sign-type-badge badge-letter';
        }
        if (this.stageWordContext) this.stageWordContext.textContent = '';
        if (this.stageDesc && meta) this.stageDesc.textContent = meta.desc;
      });
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.signController = new SignLanguageController();
});
