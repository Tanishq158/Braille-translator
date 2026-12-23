/**
 * BrailleVerse Master Application Coordinator.
 * Handles state synchronization, bidirectional translation events,
 * export formatting, modal views, and accessibility options.
 */

// Global State
window.currentDirection = 'text-to-braille'; // or 'braille-to-text'
window.currentGrade = 1;

document.addEventListener('DOMContentLoaded', () => {
  // Navigation Tabs
  const navTabs = document.querySelectorAll('.nav-tab');
  const viewPanels = document.querySelectorAll('.view-panel');

  window.switchTab = (tabId) => {
    // Stop active voice dictation & sign playback cleanly when switching tabs
    if (window.brailleSpeech && window.brailleSpeech.isListening) {
      window.brailleSpeech.stopListening(true);
    }
    if (window.signController) {
      if (typeof window.signController.deactivate === 'function') {
        window.signController.deactivate();
      } else {
        window.signController.stopPlayback();
        window.signController.setVoiceUI(false, { announce: false });
      }
    }
    if (window.signToVoiceController && typeof window.signToVoiceController.deactivate === 'function') {
      window.signToVoiceController.deactivate();
    }
    const mainMicBtn = document.getElementById('mic-btn');
    const mainVoiceBar = document.getElementById('voice-status-bar');
    if (mainMicBtn) {
      mainMicBtn.classList.remove('listening');
      mainMicBtn.setAttribute('aria-pressed', 'false');
    }
    if (mainVoiceBar) mainVoiceBar.classList.add('hidden');

    navTabs.forEach((t) => {
      const isTarget = t.dataset.tab === tabId;
      t.classList.toggle('active', isTarget);
      t.setAttribute('aria-selected', isTarget);
    });

    viewPanels.forEach((p) => {
      const isTarget = p.id === tabId;
      p.classList.toggle('active', isTarget);
    });
  };

  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      window.switchTab(tab.dataset.tab);
    });
  });

  // Global Theme Controls
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeIcon = document.getElementById('theme-icon');
  const highContrastBtn = document.getElementById('high-contrast-btn');
  const soundToggleBtn = document.getElementById('sound-toggle-btn');
  const soundIcon = document.getElementById('sound-icon');

  // Load saved preferences
  const savedTheme = localStorage.getItem('bv_theme') || 'dark';
  document.body.className = `theme-${savedTheme}`;
  if (themeIcon) themeIcon.textContent = savedTheme === 'dark' ? '🌙' : '☀️';

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const isDark = document.body.classList.contains('theme-dark');
      const nextTheme = isDark ? 'light' : 'dark';
      document.body.className = `theme-${nextTheme}`;
      localStorage.setItem('bv_theme', nextTheme);
      themeIcon.textContent = nextTheme === 'dark' ? '🌙' : '☀️';
      window.showToast(`Switched to ${nextTheme} theme`);
    });
  }

  if (highContrastBtn) {
    highContrastBtn.addEventListener('click', () => {
      const isHC = document.body.classList.toggle('theme-high-contrast');
      highContrastBtn.setAttribute('aria-pressed', isHC);
      window.showToast(isHC ? "High contrast mode enabled" : "High contrast mode disabled");
    });
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      const soundState = window.brailleAudio.toggleSound();
      soundToggleBtn.setAttribute('aria-pressed', soundState);
      if (soundIcon) soundIcon.textContent = soundState ? '🔊' : '🔇';
      window.showToast(soundState ? "Acoustic feedback enabled" : "Sound muted");
    });
  }

  // ==================== Translator Component ====================
  const sourceTextarea = document.getElementById('source-textarea');
  const targetOutput = document.getElementById('target-output-display');
  const sourceCharCount = document.getElementById('source-char-count');
  const swapBtn = document.getElementById('swap-mode-btn');
  const clearBtn = document.getElementById('clear-all-btn');
  const pasteBtn = document.getElementById('paste-btn');
  const micBtn = document.getElementById('mic-btn');
  const speakBtn = document.getElementById('speak-output-btn');
  const copyBtn = document.getElementById('copy-output-btn');
  const gradeRadios = document.querySelectorAll('input[name="braille-grade"]');

  const sourceHeading = document.getElementById('source-heading');
  const targetHeading = document.getElementById('target-heading');
  const sourceTitleChip = document.getElementById('source-title-chip');
  const targetTitleChip = document.getElementById('target-title-chip');

  const statCells = document.getElementById('stat-cells-count');
  const statDots = document.getElementById('stat-dots-count');
  const statGrade = document.getElementById('stat-grade-label');
  const cellStream = document.getElementById('cell-stream');
  const playAllCellsBtn = document.getElementById('play-all-cells-btn');

  let currentCellsData = [];
  let translateDebounceTimer = null;

  function performTranslation() {
    const text = sourceTextarea.value;
    sourceCharCount.textContent = `${text.length} chars`;

    if (!text.trim()) {
      targetOutput.textContent = '⠀';
      statCells.textContent = '0';
      statDots.textContent = '0';
      cellStream.innerHTML = '';
      currentCellsData = [];
      return;
    }

    // 1. Instant client-side fallback translation for 0ms lag
    let instantResult = "";
    if (window.currentDirection === 'text-to-braille') {
      instantResult = window.brailleEngine.translateTextToBraille(text, window.currentGrade);
    } else {
      instantResult = window.brailleEngine.translateBrailleToText(text, window.currentGrade);
    }
    targetOutput.textContent = instantResult || '⠀';

    // 2. Debounced API call for rich server analysis, dot counting & cell inspection
    clearTimeout(translateDebounceTimer);
    translateDebounceTimer = setTimeout(async () => {
      try {
        const endpoint = window.currentDirection === 'text-to-braille' ? '/api/translate' : '/api/reverse';
        const payload = window.currentDirection === 'text-to-braille' 
          ? { text: text, grade: window.currentGrade } 
          : { braille: text, grade: window.currentGrade };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          const data = await res.json();
          targetOutput.textContent = data.translated || '⠀';
          statCells.textContent = data.cell_count || data.cells.filter(c => !c.is_space).length;
          statDots.textContent = data.dot_count || data.cells.reduce((acc, c) => acc + c.dots.length, 0);
          statGrade.textContent = `Grade ${window.currentGrade}`;
          currentCellsData = data.cells;
          renderCellStream(data.cells);
          return;
        }
      } catch (err) {
        console.warn("Backend translation API unavailable, using client inspector:", err);
      }

      // Local inspection fallback
      fallbackClientInspect(instantResult);
    }, 180);
  }

  function fallbackClientInspect(brailleString) {
    if (window.currentDirection !== 'text-to-braille') return;
    const cells = [];
    let totalDots = 0;
    for (const ch of brailleString) {
      const dots = window.brailleEngine.getDots(ch);
      totalDots += dots.length;
      cells.push({
        char: ch,
        unicode: `U+${ch.charCodeAt(0).toString(16).toUpperCase()}`,
        dots: dots,
        description: dots.length ? `Dots: ${dots.join(',')}` : 'Space',
        is_space: ch === ' ' || ch === '⠀',
      });
    }
    statCells.textContent = cells.filter(c => !c.is_space).length;
    statDots.textContent = totalDots;
    currentCellsData = cells;
    renderCellStream(cells);
  }

  function renderCellStream(cells) {
    if (!cellStream) return;
    if (!cells || cells.length === 0) {
      cellStream.innerHTML = '';
      return;
    }

    cellStream.innerHTML = cells.map((cell, idx) => {
      if (cell.is_space) {
        return `
          <div class="cell-badge-card cell-space" title="Space break">
            <span class="cell-glyph">␣</span>
            <span class="cell-label">Space</span>
          </div>
        `;
      }
      return `
        <div class="cell-badge-card" data-index="${idx}" title="${cell.description}">
          <span class="cell-glyph">${cell.char}</span>
          <span class="cell-dots-desc">${cell.dots.length ? cell.dots.join(',') : '—'}</span>
          <span class="cell-label">${cell.unicode}</span>
        </div>
      `;
    }).join('');

    // Attach click acoustic events
    cellStream.querySelectorAll('.cell-badge-card:not(.cell-space)').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.dataset.index, 10);
        const cell = cells[idx];
        if (cell && cell.dots) {
          window.brailleAudio.playChord(cell.dots);
          window.showToast(`${cell.description} (${cell.unicode})`);
        }
      });
    });
  }

  // Play acoustic sequence across all cells
  if (playAllCellsBtn) {
    playAllCellsBtn.addEventListener('click', () => {
      if (!currentCellsData || currentCellsData.length === 0) {
        window.showToast("No Braille cells to play!");
        return;
      }
      let idx = 0;
      const interval = setInterval(() => {
        while (idx < currentCellsData.length && currentCellsData[idx].is_space) {
          idx++;
        }
        if (idx >= currentCellsData.length) {
          clearInterval(interval);
          return;
        }
        const cell = currentCellsData[idx];
        if (cell && cell.dots && cell.dots.length) {
          window.brailleAudio.playChord(cell.dots);
        }
        idx++;
      }, 220);
    });
  }

  // Event Listeners for translation
  if (sourceTextarea) {
    sourceTextarea.addEventListener('input', performTranslation);
  }

  // Segmented Direction Control
  const dirEnToBrBtn = document.getElementById('dir-en-to-br-btn');
  const dirBrToEnBtn = document.getElementById('dir-br-to-en-btn');
  const brailleQuickpad = document.getElementById('braille-quickpad');
  const qpadActiveChar = document.getElementById('qpad-active-char');
  const qpadInsertBtn = document.getElementById('qpad-insert-btn');
  const quickExamplesList = document.getElementById('quick-examples-list');

  // Quickpad Dot state
  const quickpadDots = new Set();

  function updateQuickpadActiveChar() {
    if (!qpadActiveChar) return;
    if (quickpadDots.size === 0) {
      qpadActiveChar.textContent = '⠀';
      return;
    }
    let mask = 0;
    quickpadDots.forEach((d) => { mask |= (1 << (d - 1)); });
    qpadActiveChar.textContent = String.fromCharCode(0x2800 + mask);
  }

  // Quickpad dot buttons
  document.querySelectorAll('.qpad-dot-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dotNum = parseInt(btn.dataset.qdot, 10);
      if (quickpadDots.has(dotNum)) {
        quickpadDots.delete(dotNum);
        btn.classList.remove('active');
      } else {
        quickpadDots.add(dotNum);
        btn.classList.add('active');
        window.brailleAudio.playDot(dotNum);
      }
      updateQuickpadActiveChar();
    });
  });

  // Quickpad insert cell
  if (qpadInsertBtn) {
    qpadInsertBtn.addEventListener('click', () => {
      let charToInsert = '⠀';
      if (quickpadDots.size > 0) {
        let mask = 0;
        quickpadDots.forEach((d) => { mask |= (1 << (d - 1)); });
        charToInsert = String.fromCharCode(0x2800 + mask);
        window.brailleAudio.playChord(Array.from(quickpadDots));
      } else {
        window.brailleAudio.playDot(3);
      }

      // Insert at cursor or append
      const start = sourceTextarea.selectionStart || sourceTextarea.value.length;
      const end = sourceTextarea.selectionEnd || sourceTextarea.value.length;
      const val = sourceTextarea.value;
      sourceTextarea.value = val.substring(0, start) + charToInsert + val.substring(end);
      sourceTextarea.selectionStart = sourceTextarea.selectionEnd = start + charToInsert.length;
      sourceTextarea.focus();

      // Clear dots
      quickpadDots.clear();
      document.querySelectorAll('.qpad-dot-btn').forEach((b) => b.classList.remove('active'));
      updateQuickpadActiveChar();
      performTranslation();
    });
  }

  // Quickpad indicator buttons
  document.querySelectorAll('.qpad-sym-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sym = btn.dataset.sym;
      const start = sourceTextarea.selectionStart || sourceTextarea.value.length;
      const end = sourceTextarea.selectionEnd || sourceTextarea.value.length;
      const val = sourceTextarea.value;
      sourceTextarea.value = val.substring(0, start) + sym + val.substring(end);
      sourceTextarea.selectionStart = sourceTextarea.selectionEnd = start + sym.length;
      sourceTextarea.focus();
      window.brailleAudio.playDot(1);
      performTranslation();
    });
  });

  const englishExamples = [
    { label: "Hello, World!", val: "Hello, World!" },
    { label: "Pangram", val: "The quick brown fox jumps over the lazy dog." },
    { label: "UEB Grade 2", val: "Knowledge is power. Today and tomorrow." },
    { label: "Numbers & Punctuation", val: "Year 2026: Braille code 42!" },
  ];

  const brailleExamples = [
    { label: "Hello World", val: "⠠⠓⠑⠇⠇⠕ ⠠⠺⠕⠗⠇⠙" },
    { label: "Fox Pangram", val: "⠠⠮ ⠟⠅ ⠃⠗⠪⠝ ⠋⠕⠭ ⠚⠥⠍⠏⠎ ⠕⠧ ⠮ ⠇⠁⠵⠽ ⠙⠕⠛⠲" },
    { label: "Numbers (123)", val: "⠼⠁⠃⠉" },
    { label: "Grade 2 UEB", val: "⠠⠽ ⠉ ⠙ ⠭⠲" },
    { label: "ASCII Braille (BRF)", val: ",HELLO ,WORLD #BJBJ" },
  ];

  function renderQuickExamples(isBraille) {
    if (!quickExamplesList) return;
    const items = isBraille ? brailleExamples : englishExamples;
    quickExamplesList.innerHTML = items.map((ex) => `
      <button type="button" class="example-chip" data-example="${ex.val}">${ex.label}</button>
    `).join('');

    quickExamplesList.querySelectorAll('.example-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        sourceTextarea.value = chip.dataset.example;
        performTranslation();
      });
    });
  }

  // Direction Switcher
  window.setTranslationDirection = (dir) => {
    window.currentDirection = dir;
    const isToBraille = dir === 'text-to-braille';

    if (dirEnToBrBtn) dirEnToBrBtn.classList.toggle('active', isToBraille);
    if (dirBrToEnBtn) dirBrToEnBtn.classList.toggle('active', !isToBraille);

    if (isToBraille) {
      if (sourceHeading) sourceHeading.textContent = "English Input";
      if (targetHeading) targetHeading.textContent = "Braille Result";
      if (sourceTitleChip) sourceTitleChip.textContent = "Source (English)";
      if (targetTitleChip) targetTitleChip.textContent = "Output (Braille)";
      sourceTextarea.classList.remove('braille-font');
      targetOutput.classList.add('braille-font');
      sourceTextarea.placeholder = "Type English text here to translate into Braille (e.g. 'Hello World 2026')...";
      sourceTextarea.setAttribute('aria-label', 'English text source input');
      if (brailleQuickpad) brailleQuickpad.classList.add('hidden');
      renderQuickExamples(false);
    } else {
      if (sourceHeading) sourceHeading.textContent = "Braille Input";
      if (targetHeading) targetHeading.textContent = "English Result";
      if (sourceTitleChip) sourceTitleChip.textContent = "Source (Braille)";
      if (targetTitleChip) targetTitleChip.textContent = "Output (English)";
      sourceTextarea.classList.add('braille-font');
      targetOutput.classList.remove('braille-font');
      sourceTextarea.placeholder = "Paste or type Braille characters here (e.g. \u2820\u2823\u2811\u2807\u2807\u2815 or ASCII Braille like ,HELLO ,WORLD)...";
      sourceTextarea.setAttribute('aria-label', 'Braille characters source input');
      if (brailleQuickpad) brailleQuickpad.classList.remove('hidden');
      renderQuickExamples(true);
    }
  };

  if (dirEnToBrBtn) {
    dirEnToBrBtn.addEventListener('click', () => {
      if (window.currentDirection !== 'text-to-braille') {
        window.setTranslationDirection('text-to-braille');
        performTranslation();
        window.showToast("Mode: English ➔ Braille");
      }
    });
  }

  if (dirBrToEnBtn) {
    dirBrToEnBtn.addEventListener('click', () => {
      if (window.currentDirection !== 'braille-to-text') {
        window.brailleSpeech.stopListening();
        window.setTranslationDirection('braille-to-text');
        performTranslation();
        window.showToast("Mode: Braille ➔ English");
      }
    });
  }

  if (swapBtn) {
    swapBtn.addEventListener('click', () => {
      window.brailleSpeech.stopListening(true);
      const currentTargetVal = targetOutput.textContent.trim();
      const nextDir = window.currentDirection === 'text-to-braille' ? 'braille-to-text' : 'text-to-braille';
      window.setTranslationDirection(nextDir);

      if (currentTargetVal && currentTargetVal !== '⠀') {
        sourceTextarea.value = currentTargetVal;
      }
      performTranslation();
      const fromLabel = nextDir === 'braille-to-text' ? 'Braille' : 'English';
      const toLabel = nextDir === 'braille-to-text' ? 'English' : 'Braille';
      window.showToast(`Swapped direction: ${fromLabel} ⇄ ${toLabel}`);
    });
  }

  // Clear button
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      window.brailleSpeech.stopListening(true);
      sourceTextarea.value = '';
      performTranslation();
      window.showToast("Cleared text input");
    });
  }


  // Paste button
  if (pasteBtn) {
    pasteBtn.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          sourceTextarea.value += text;
          performTranslation();
          window.showToast("Pasted clipboard text");
        }
      } catch (e) {
        window.showToast("Please allow clipboard permission");
      }
    });
  }

  // Copy Output
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const out = targetOutput.textContent;
      if (out && out !== '⠀') {
        navigator.clipboard.writeText(out).then(() => {
          window.showToast("Copied translated output to clipboard!");
        });
      }
    });
  }

  // Speech TTS Readout
  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      window.brailleSpeech.stopListening(true);
      let toSpeak = "";
      if (window.currentDirection === 'text-to-braille') {
        toSpeak = sourceTextarea.value || "No text entered to speak.";
      } else {
        toSpeak = targetOutput.textContent || "No translated text to speak.";
      }
      window.brailleSpeech.speak(toSpeak);
    });
  }

  // Speech STT Dictation
  const voiceStatusBar = document.getElementById('voice-status-bar');
  const voiceInterimPreview = document.getElementById('voice-interim-preview');
  const voiceLangSelect = document.getElementById('voice-lang-select');
  const voiceStopBtn = document.getElementById('voice-stop-btn');

  let dictationBaseText = '';

  function joinDictationText(baseText, spokenText) {
    if (!baseText) return spokenText.trimStart();
    if (!spokenText) return baseText;
    if (/\s$/.test(baseText) || /^\s/.test(spokenText) || /^[,.;:!?]/.test(spokenText)) {
      return baseText + spokenText;
    }
    return `${baseText} ${spokenText}`;
  }

  if (voiceLangSelect) {
    voiceLangSelect.value = window.brailleSpeech.lang;
    voiceLangSelect.addEventListener('change', (e) => {
      window.brailleSpeech.setLanguage(e.target.value);
      const signLang = document.getElementById('sign-lang-select');
      if (signLang) signLang.value = e.target.value;
      if (window.brailleSpeech.isListening) {
        window.showToast(`Language set to ${e.target.value} (applies on next start)`);
      } else {
        window.showToast(`Voice language set to ${e.target.value}`);
      }
    });
  }

  if (voiceStopBtn) {
    voiceStopBtn.addEventListener('click', () => {
      window.brailleSpeech.stopListening();
    });
  }

  if (micBtn) {
    micBtn.addEventListener('click', () => {
      // Starting a new session: preserve existing English text or switch from Braille mode
      if (!window.brailleSpeech.isListening) {
        if (window.currentDirection !== 'text-to-braille') {
          window.setTranslationDirection('text-to-braille');
          dictationBaseText = '';
          sourceTextarea.value = '';
          performTranslation();
          window.showToast("Switched to English ➔ Braille for voice dictation");
        } else {
          dictationBaseText = sourceTextarea.value;
        }
      }

      window.brailleSpeech.toggleVoiceInput(
        ({ finalTranscript, interimTranscript, fullTranscript }) => {
          sourceTextarea.value = joinDictationText(dictationBaseText, fullTranscript);
          sourceTextarea.scrollTop = sourceTextarea.scrollHeight;
          if (voiceInterimPreview) {
            voiceInterimPreview.textContent = interimTranscript
              || (finalTranscript ? 'Speak next phrase...' : 'Speak English clearly...');
          }
          performTranslation();
        },
        (isListening, meta = {}) => {
          micBtn.classList.toggle('listening', isListening);
          micBtn.setAttribute('aria-pressed', String(isListening));
          micBtn.setAttribute('aria-label', isListening ? 'Stop voice dictation' : 'Start voice dictation');
          micBtn.title = isListening ? 'Stop Voice Input' : 'Voice Input (Speech-to-Text)';

          if (voiceStatusBar) {
            voiceStatusBar.classList.toggle('hidden', !isListening);
          }
          if (isListening && voiceInterimPreview) {
            voiceInterimPreview.textContent = 'Speak English clearly...';
          }
          if (!isListening && meta.hadError) {
            return;
          }
          window.showToast(isListening ? "Listening... Speak now" : "Voice input stopped");
        },
        (errorMessage) => {
          window.showToast(errorMessage);
        }
      );
    });
  }

  // Upload File button in Translator header switches to File Translator tab
  const uploadFileBtn = document.getElementById('upload-file-btn');
  if (uploadFileBtn) {
    uploadFileBtn.addEventListener('click', () => {
      window.switchTab('file-view');
      window.showToast("Opened Document & File Translator");
    });
  }

  // ==================== Document & File Translator Component ====================
  const fileDropzone = document.getElementById('file-dropzone');
  const fileStudioInput = document.getElementById('file-studio-input');
  const fileMetaCard = document.getElementById('file-meta-card');

  const fileDisplayName = document.getElementById('file-display-name');
  const fileSizePill = document.getElementById('file-size-pill');
  const fileLinesPill = document.getElementById('file-lines-pill');
  const fileCharsPill = document.getElementById('file-chars-pill');
  const fileFormatPill = document.getElementById('file-format-pill');

  const fileDirEnBr = document.getElementById('file-dir-en-br');
  const fileDirBrEn = document.getElementById('file-dir-br-en');
  const fileGrade1Btn = document.getElementById('file-grade-1-btn');
  const fileGrade2Btn = document.getElementById('file-grade-2-btn');
  const translateFileBtn = document.getElementById('translate-file-btn');

  const fileSourceChip = document.getElementById('file-source-chip');
  const fileSourceCount = document.getElementById('file-source-count');
  const fileSourcePreview = document.getElementById('file-source-preview');

  const fileTargetChip = document.getElementById('file-target-chip');
  const fileTargetCount = document.getElementById('file-target-count');
  const fileTargetPreview = document.getElementById('file-target-preview');

  const fileDownloadBtn = document.getElementById('file-download-btn');
  const fileDownloadSvgBtn = document.getElementById('file-download-svg-btn');
  const fileCopyBtn = document.getElementById('file-copy-btn');
  const fileSpeakBtn = document.getElementById('file-speak-btn');
  const fileOpenEditorBtn = document.getElementById('file-open-editor-btn');

  let currentLoadedFile = null;
  let currentFileContent = "";
  let currentFileTranslation = "";
  let currentFileDirection = "text-to-braille";
  let currentFileGrade = 1;

  if (fileDropzone && fileStudioInput) {
    fileDropzone.addEventListener('click', () => {
      fileStudioInput.click();
    });

    fileDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileStudioInput.click();
      }
    });

    fileDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileDropzone.classList.add('dragover');
    });

    fileDropzone.addEventListener('dragleave', () => {
      fileDropzone.classList.remove('dragover');
    });

    fileDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      fileDropzone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleIncomingFile(e.dataTransfer.files[0]);
      }
    });

    fileStudioInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleIncomingFile(e.target.files[0]);
      }
    });
  }

  async function handleIncomingFile(file) {
    currentLoadedFile = file;
    const reader = new FileReader();

    reader.onload = async (event) => {
      currentFileContent = event.target.result;
      const isBrf = file.name.toLowerCase().endsWith('.brf');
      const hasBraille = window.brailleEngine.hasBrailleUnicode(currentFileContent) || isBrf;

      // Auto-detect direction
      currentFileDirection = hasBraille ? 'braille-to-text' : 'text-to-braille';
      updateFileDirectionUI(currentFileDirection);

      // Metadata
      fileDisplayName.textContent = file.name;
      const sizeKB = (file.size / 1024).toFixed(1);
      fileSizePill.textContent = `${sizeKB} KB`;
      const lines = currentFileContent.split('\n').length;
      fileLinesPill.textContent = `${lines} lines`;
      fileCharsPill.textContent = `${currentFileContent.length} chars`;
      fileFormatPill.textContent = isBrf 
        ? "Format: Braille Ready Format (.brf)" 
        : (hasBraille ? "Format: Braille Unicode" : "Format: Plain Text");

      // Show preview
      fileSourceCount.textContent = `${currentFileContent.length} chars`;
      fileSourcePreview.textContent = currentFileContent.substring(0, 5000);
      fileSourcePreview.className = hasBraille ? "file-preview-text braille-font" : "file-preview-text";

      fileMetaCard.classList.remove('hidden');

      // Trigger translation
      await executeFileTranslation();
      window.showToast(`Loaded ${file.name} — Auto-detected: ${currentFileDirection === 'braille-to-text' ? 'Braille ➔ English' : 'English ➔ Braille'}`);
    };

    reader.readAsText(file);
  }

  function updateFileDirectionUI(dir) {
    currentFileDirection = dir;
    if (fileDirEnBr) fileDirEnBr.classList.toggle('active', dir === 'text-to-braille');
    if (fileDirBrEn) fileDirBrEn.classList.toggle('active', dir === 'braille-to-text');

    if (dir === 'text-to-braille') {
      fileSourceChip.textContent = "Original (English)";
      fileTargetChip.textContent = "Translated (Braille)";
      fileTargetPreview.classList.add('braille-font');
      if (fileDownloadSvgBtn) fileDownloadSvgBtn.style.display = 'inline-flex';
      if (fileDownloadBtn) fileDownloadBtn.innerHTML = '<span>⬇️</span> Download Braille (.brf)';
    } else {
      fileSourceChip.textContent = "Original (Braille)";
      fileTargetChip.textContent = "Translated (English)";
      fileTargetPreview.classList.remove('braille-font');
      if (fileDownloadSvgBtn) fileDownloadSvgBtn.style.display = 'none';
      if (fileDownloadBtn) fileDownloadBtn.innerHTML = '<span>⬇️</span> Download English (.txt)';
    }
  }

  if (fileDirEnBr) {
    fileDirEnBr.addEventListener('click', () => {
      updateFileDirectionUI('text-to-braille');
      executeFileTranslation();
    });
  }

  if (fileDirBrEn) {
    fileDirBrEn.addEventListener('click', () => {
      updateFileDirectionUI('braille-to-text');
      executeFileTranslation();
    });
  }

  if (fileGrade1Btn) {
    fileGrade1Btn.addEventListener('click', () => {
      currentFileGrade = 1;
      fileGrade1Btn.classList.add('active');
      if (fileGrade2Btn) fileGrade2Btn.classList.remove('active');
      executeFileTranslation();
    });
  }

  if (fileGrade2Btn) {
    fileGrade2Btn.addEventListener('click', () => {
      currentFileGrade = 2;
      fileGrade2Btn.classList.add('active');
      if (fileGrade1Btn) fileGrade1Btn.classList.remove('active');
      executeFileTranslation();
    });
  }

  if (translateFileBtn) {
    translateFileBtn.addEventListener('click', () => {
      executeFileTranslation();
    });
  }

  async function executeFileTranslation() {
    if (!currentFileContent) return;
    fileTargetPreview.textContent = "Translating document...";

    // 1. Attempt API translation via POST /api/upload-file
    if (currentLoadedFile) {
      try {
        const formData = new FormData();
        formData.append('file', currentLoadedFile);
        formData.append('grade', currentFileGrade);
        formData.append('direction', currentFileDirection);

        const res = await fetch('/api/upload-file', {
          method: 'POST',
          body: formData,
        });

        if (res.ok) {
          const data = await res.json();
          currentFileTranslation = data.translated_content;
          fileTargetPreview.textContent = currentFileTranslation;
          fileTargetCount.textContent = `${currentFileTranslation.length} chars`;
          return;
        }
      } catch (err) {
        console.warn("Backend file upload API error, falling back to client:", err);
      }
    }

    // 2. Client-side fallback
    if (currentFileDirection === 'text-to-braille') {
      currentFileTranslation = window.brailleEngine.translateTextToBraille(currentFileContent, currentFileGrade);
    } else {
      currentFileTranslation = window.brailleEngine.translateBrailleToText(currentFileContent, currentFileGrade);
    }
    fileTargetPreview.textContent = currentFileTranslation;
    fileTargetCount.textContent = `${currentFileTranslation.length} chars`;
  }

  if (fileDownloadBtn) {
    fileDownloadBtn.addEventListener('click', () => {
      if (!currentFileTranslation) {
        window.showToast("No translated content to download!");
        return;
      }
      const isTargetBraille = currentFileDirection === 'text-to-braille';
      const ext = isTargetBraille ? 'brf' : 'txt';
      const baseName = currentLoadedFile ? currentLoadedFile.name.replace(/\.[^/.]+$/, "") : "document";
      const filename = `${baseName}_translated.${ext}`;

      const contentToDownload = isTargetBraille 
        ? window.brailleEngine.unicodeToAscii(currentFileTranslation) 
        : currentFileTranslation;

      downloadFile(filename, contentToDownload);
    });
  }

  if (fileDownloadSvgBtn) {
    fileDownloadSvgBtn.addEventListener('click', () => {
      if (!currentFileTranslation) {
        window.showToast("No translated Braille content to generate SVG!");
        return;
      }
      generateTactileSVG(currentFileTranslation);
    });
  }

  if (fileCopyBtn) {
    fileCopyBtn.addEventListener('click', () => {
      if (currentFileTranslation) {
        navigator.clipboard.writeText(currentFileTranslation).then(() => {
          window.showToast("Copied translated document to clipboard!");
        });
      }
    });
  }

  if (fileSpeakBtn) {
    fileSpeakBtn.addEventListener('click', () => {
      if (!currentFileTranslation) return;
      const text = currentFileDirection === 'braille-to-text' ? currentFileTranslation : currentFileContent;
      window.brailleSpeech.speak(text);
    });
  }

  if (fileOpenEditorBtn) {
    fileOpenEditorBtn.addEventListener('click', () => {
      if (!currentFileContent) return;
      window.setTranslationDirection(currentFileDirection);
      sourceTextarea.value = currentFileContent;
      targetOutput.textContent = currentFileTranslation;
      performTranslation();
      window.switchTab('translator-view');
      window.showToast("Transferred document to Real-Time Editor!");
    });
  }


  // Export Dropdown
  const exportDropdownBtn = document.getElementById('export-dropdown-btn');
  const exportMenu = document.getElementById('export-menu');
  if (exportDropdownBtn && exportMenu) {
    exportDropdownBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      exportMenu.classList.toggle('show');
    });

    document.addEventListener('click', () => {
      exportMenu.classList.remove('show');
    });
  }

  function downloadFile(filename, text) {
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
    element.setAttribute('download', filename);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    window.showToast(`Downloaded ${filename}`);
  }

  // Download Text (.txt)
  const exportTxtBtn = document.getElementById('export-txt-btn');
  if (exportTxtBtn) {
    exportTxtBtn.addEventListener('click', () => {
      const content = targetOutput.textContent;
      downloadFile('brailleverse_translation.txt', content);
    });
  }

  // Download Braille Ready Format (.brf)
  const exportBrfBtn = document.getElementById('export-brf-btn');
  if (exportBrfBtn) {
    exportBrfBtn.addEventListener('click', () => {
      const content = targetOutput.textContent;
      downloadFile('document.brf', content);
    });
  }

  // Download Embossed SVG
  const exportSvgBtn = document.getElementById('export-svg-btn');
  if (exportSvgBtn) {
    exportSvgBtn.addEventListener('click', () => {
      const content = targetOutput.textContent;
      generateTactileSVG(content);
    });
  }

  // 3D Embossing Sheet Modal
  const visualizeEmbossBtn = document.getElementById('visualize-emboss-btn');
  const embossModal = document.getElementById('emboss-modal');
  const closeEmbossBtn = document.getElementById('close-emboss-modal-btn');
  const embossSheetDisplay = document.getElementById('emboss-sheet-display');
  const paperTextureSelect = document.getElementById('paper-texture-select');
  const downloadEmbossSvgBtn = document.getElementById('download-emboss-svg-btn');

  if (visualizeEmbossBtn && embossModal) {
    visualizeEmbossBtn.addEventListener('click', () => {
      const brailleText = targetOutput.textContent.trim();
      if (!brailleText || brailleText === '⠀') {
        window.showToast("Enter some text to generate 3D embossing preview!");
        return;
      }
      embossSheetDisplay.innerHTML = brailleText.split('').map(ch => 
        ch === ' ' || ch === '⠀' 
          ? `<span class="emboss-char">⠀</span>` 
          : `<span class="emboss-char" title="${ch}">${ch}</span>`
      ).join('');
      embossModal.classList.remove('hidden');
    });

    closeEmbossBtn.addEventListener('click', () => {
      embossModal.classList.add('hidden');
    });

    embossModal.addEventListener('click', (e) => {
      if (e.target === embossModal) {
        embossModal.classList.add('hidden');
      }
    });

    if (paperTextureSelect) {
      paperTextureSelect.addEventListener('change', (e) => {
        embossSheetDisplay.className = `emboss-sheet ${e.target.value}`;
      });
    }

    if (downloadEmbossSvgBtn) {
      downloadEmbossSvgBtn.addEventListener('click', () => {
        generateTactileSVG(targetOutput.textContent);
      });
    }
  }

  function generateTactileSVG(brailleText) {
    const chars = brailleText.split('');
    const cols = 25;
    const cellW = 32;
    const cellH = 50;
    const dotR = 2.4;
    const margin = 30;

    let svgInner = '';
    let x = 0, y = 0;

    chars.forEach((ch, idx) => {
      if (ch === '\n') {
        x = 0;
        y++;
        return;
      }
      const dots = window.brailleEngine.getDots(ch);
      const originX = margin + x * cellW;
      const originY = margin + y * cellH;

      // 6 dot positions in 2x3 grid
      const dotCoords = {
        1: [originX + 8, originY + 10],
        2: [originX + 8, originY + 22],
        3: [originX + 8, originY + 34],
        4: [originX + 20, originY + 10],
        5: [originX + 20, originY + 22],
        6: [originX + 20, originY + 34],
      };

      for (let d = 1; d <= 6; d++) {
        const [cx, cy] = dotCoords[d];
        const isRaised = dots.includes(d);
        if (isRaised) {
          svgInner += `<circle cx="${cx}" cy="${cy}" r="${dotR}" fill="#1e293b" stroke="#000" stroke-width="0.5"/>`;
        } else {
          svgInner += `<circle cx="${cx}" cy="${cy}" r="0.8" fill="#cbd5e1" opacity="0.4"/>`;
        }
      }

      x++;
      if (x >= cols) {
        x = 0;
        y++;
      }
    });

    const totalWidth = margin * 2 + cols * cellW;
    const totalHeight = margin * 2 + (y + 1) * cellH;

    const svg = `<?xml version="1.0" standalone="no"?>
<svg width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#fbf7ee"/>
  <text x="30" y="22" font-family="sans-serif" font-size="12" fill="#64748b">BrailleVerse Embossing Layout</text>
  ${svgInner}
</svg>`;

    downloadFile('tactile_embossing_sheet.svg', svg);
  }
});

/**
 * Toast Notification Dispatcher
 */
window.showToast = (message) => {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>✨</span><span>${message}</span>`;

  container.appendChild(toast);

  // Announce to screen readers
  const announcer = document.getElementById('aria-announcer');
  if (announcer) announcer.textContent = message;

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 2800);
};
