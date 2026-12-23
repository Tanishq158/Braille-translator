/**
 * Virtual Perkins Brailler Controller.
 * Manages 6-key chording, interactive dot cells, and mechanical keyboard simulation.
 */

class PerkinsBraillerController {
  constructor() {
    this.activeDots = new Set();
    this.buffer = "";

    // Mapping physical keyboard keys to Braille dots
    // Left hand: S (Dot 3), D (Dot 2), F (Dot 1)
    // Right hand: J (Dot 4), K (Dot 5), L (Dot 6)
    this.keyMap = {
      'f': 1, 'F': 1,
      'd': 2, 'D': 2,
      's': 3, 'S': 3,
      'j': 4, 'J': 4,
      'k': 5, 'K': 5,
      'l': 6, 'L': 6,
    };

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.interactiveCell = document.getElementById('perkins-interactive-cell');
    this.activeCharEl = document.getElementById('perkins-active-char');
    this.activeDescEl = document.getElementById('perkins-active-desc');
    this.brailleBufferEl = document.getElementById('perkins-braille-buffer');
    this.englishTextEl = document.getElementById('perkins-english-text');

    this.commitBtn = document.getElementById('perkins-commit-btn');
    this.backspaceBtn = document.getElementById('perkins-backspace-btn');
    this.clearBtn = document.getElementById('perkins-clear-btn');
    this.spaceBtn = document.getElementById('perkins-space-btn');

    this.sendToTransBtn = document.getElementById('send-to-translator-btn');
    this.speakBtn = document.getElementById('perkins-speak-btn');
    this.copyBtn = document.getElementById('perkins-copy-btn');
  }

  bindEvents() {
    // 1. Interactive 6-Dot Buttons click
    for (let i = 1; i <= 6; i++) {
      const dotBtn = document.getElementById(`dot-btn-${i}`);
      if (dotBtn) {
        dotBtn.addEventListener('click', () => {
          this.toggleDot(i);
        });
      }

      // Mechanical Lever Buttons
      const lever = document.getElementById(`lever-${i}`);
      if (lever) {
        lever.addEventListener('mousedown', () => {
          lever.classList.add('pressed');
          this.toggleDot(i);
        });
        lever.addEventListener('mouseup', () => {
          lever.classList.remove('pressed');
        });
        lever.addEventListener('mouseleave', () => {
          lever.classList.remove('pressed');
        });
      }
    }

    // 2. Spacebar
    if (this.spaceBtn) {
      this.spaceBtn.addEventListener('click', () => {
        this.commitSpace();
      });
    }

    // 3. Commit Button
    if (this.commitBtn) {
      this.commitBtn.addEventListener('click', () => {
        this.commitCell();
      });
    }

    // 4. Backspace Button
    if (this.backspaceBtn) {
      this.backspaceBtn.addEventListener('click', () => {
        this.backspace();
      });
    }

    // 5. Clear All Button
    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => {
        this.clearAll();
      });
    }

    // 6. Action buttons
    if (this.sendToTransBtn) {
      this.sendToTransBtn.addEventListener('click', () => {
        this.sendToTranslator();
      });
    }

    if (this.speakBtn) {
      this.speakBtn.addEventListener('click', () => {
        const text = this.englishTextEl.textContent;
        if (text && !text.startsWith('(')) {
          window.brailleSpeech.speak(text);
        } else {
          window.brailleSpeech.speak(this.buffer || "Buffer is empty");
        }
      });
    }

    if (this.copyBtn) {
      this.copyBtn.addEventListener('click', () => {
        if (this.buffer) {
          navigator.clipboard.writeText(this.buffer).then(() => {
            window.showToast("Copied Braille from Perkins Brailler!");
          });
        }
      });
    }

    // 7. Global Physical Keyboard Listeners (active when Perkins view is visible)
    window.addEventListener('keydown', (e) => {
      // Don't intercept if user is typing in regular textarea or input
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (activeTag === 'textarea' || activeTag === 'input') {
        return;
      }

      const perkinsView = document.getElementById('perkins-view');
      if (!perkinsView || !perkinsView.classList.contains('active')) {
        return;
      }

      if (e.key in this.keyMap) {
        e.preventDefault();
        const dotNum = this.keyMap[e.key];
        const lever = document.getElementById(`lever-${dotNum}`);
        if (lever) lever.classList.add('pressed');
        this.toggleDot(dotNum);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (this.spaceBtn) this.spaceBtn.classList.add('pressed');
        this.commitSpace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.commitCell();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        this.backspace();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key in this.keyMap) {
        const dotNum = this.keyMap[e.key];
        const lever = document.getElementById(`lever-${dotNum}`);
        if (lever) lever.classList.remove('pressed');
      } else if (e.code === 'Space') {
        if (this.spaceBtn) this.spaceBtn.classList.remove('pressed');
      }
    });
  }

  toggleDot(dotNum) {
    if (this.activeDots.has(dotNum)) {
      this.activeDots.delete(dotNum);
    } else {
      this.activeDots.add(dotNum);
      window.brailleAudio.playDot(dotNum);
    }
    this.updateActiveCellDisplay();
  }

  computeBrailleChar(dotsSet) {
    if (dotsSet.size === 0) return '⠀';
    let mask = 0;
    dotsSet.forEach((d) => {
      mask |= (1 << (d - 1));
    });
    return String.fromCharCode(0x2800 + mask);
  }

  updateActiveCellDisplay() {
    // Update dot buttons active state
    for (let i = 1; i <= 6; i++) {
      const dotBtn = document.getElementById(`dot-btn-${i}`);
      if (dotBtn) {
        dotBtn.classList.toggle('active', this.activeDots.has(i));
      }
    }

    const brailleChar = this.computeBrailleChar(this.activeDots);
    this.activeCharEl.textContent = brailleChar;

    if (this.activeDots.size === 0) {
      this.activeDescEl.textContent = "Empty Cell";
    } else {
      const sortedDots = Array.from(this.activeDots).sort();
      const decoded = window.brailleEngine.translateBrailleToText(brailleChar);
      this.activeDescEl.textContent = `Dots [${sortedDots.join(', ')}] ${decoded ? `→ '${decoded}'` : ''}`;
    }
  }

  commitCell() {
    if (this.activeDots.size === 0) {
      this.commitSpace();
      return;
    }

    const char = this.computeBrailleChar(this.activeDots);
    window.brailleAudio.playChord(Array.from(this.activeDots));

    this.buffer += char;
    this.activeDots.clear();
    this.updateActiveCellDisplay();
    this.renderBuffer();
  }

  commitSpace() {
    window.brailleAudio.playDot(3);
    this.buffer += '⠀';
    this.activeDots.clear();
    this.updateActiveCellDisplay();
    this.renderBuffer();
  }

  backspace() {
    if (this.activeDots.size > 0) {
      this.activeDots.clear();
      this.updateActiveCellDisplay();
    } else if (this.buffer.length > 0) {
      this.buffer = this.buffer.slice(0, -1);
      this.renderBuffer();
    }
  }

  clearAll() {
    this.activeDots.clear();
    this.buffer = "";
    this.updateActiveCellDisplay();
    this.renderBuffer();
  }

  renderBuffer() {
    if (this.brailleBufferEl) {
      this.brailleBufferEl.textContent = this.buffer || "⠀";
    }

    if (this.englishTextEl) {
      if (!this.buffer) {
        this.englishTextEl.textContent = "(Start typing to see live translation...)";
      } else {
        const decoded = window.brailleEngine.translateBrailleToText(this.buffer, 1);
        this.englishTextEl.textContent = decoded || "(empty)";
      }
    }
  }

  sendToTranslator() {
    if (!this.buffer) {
      window.showToast("Type something on the Perkins Brailler first!");
      return;
    }

    // Switch to translator tab and set direction to Braille -> Text
    window.setTranslationDirection('braille-to-text');
    const sourceTextarea = document.getElementById('source-textarea');
    if (sourceTextarea) {
      sourceTextarea.value = this.buffer;
      sourceTextarea.dispatchEvent(new Event('input'));
    }

    window.switchTab('translator-view');
    window.showToast("Transferred Perkins Braille text to Translator!");
  }
}

window.perkinsController = new PerkinsBraillerController();
