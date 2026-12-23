/**
 * Web Speech API Integration for Text-to-Speech (TTS)
 * and Voice Dictation (Speech-to-Text).
 */

class BrailleSpeechService {
  constructor() {
    this.synth = window.speechSynthesis || null;
    this.recognition = null;
    this.isListening = false;
    this.lang = localStorage.getItem('bv_voice_lang') || 'en-US';
    this._onStateChange = null;
    this._onError = null;
    this._hadFatalError = false;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = this.lang;
    }
  }

  isSupported() {
    return Boolean(this.recognition);
  }

  setLanguage(lang) {
    if (!lang) return;
    this.lang = lang;
    localStorage.setItem('bv_voice_lang', lang);
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  _setListening(nextState, { silent = false } = {}) {
    if (this.isListening === nextState) return;
    this.isListening = nextState;
    if (!silent && this._onStateChange) {
      this._onStateChange(nextState, { hadError: this._hadFatalError });
    }
  }

  _appendSegment(acc, segment) {
    if (!segment) return acc;
    if (!acc) return segment;
    if (/\s$/.test(acc) || /^\s/.test(segment) || /^[,.;:!?]/.test(segment)) {
      return acc + segment;
    }
    return `${acc} ${segment}`;
  }

  _getErrorMessage(errorCode) {
    const messages = {
      'not-allowed': 'Microphone permission denied. Please allow microphone access in your browser.',
      'service-not-allowed': 'Voice dictation is blocked by your browser settings.',
      'audio-capture': 'No microphone detected. Please connect a microphone and try again.',
      'no-speech': 'No speech detected. Try speaking closer to your microphone.',
      'network': 'Voice recognition requires an active internet connection.',
      'language-not-supported': `Selected language (${this.lang}) is not supported in this browser.`,
      'aborted': 'Voice input stopped.',
    };
    return messages[errorCode] || `Voice input error: ${errorCode || 'unknown error'}`;
  }

  /**
   * Speak English text or spell out Braille
   * @param {string} text 
   * @param {function} onEndCallback
   */
  speak(text, onEndCallback) {
    if (!this.synth) {
      console.warn("Speech synthesis not supported in this browser.");
      if (onEndCallback) onEndCallback();
      return;
    }

    this.synth.cancel(); // Stop any pending speech

    if (!text || text.trim() === '') {
      if (onEndCallback) onEndCallback();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      if (onEndCallback) onEndCallback();
    };

    utterance.onerror = (e) => {
      console.warn("Speech synthesis error:", e);
      if (onEndCallback) onEndCallback();
    };

    this.synth.speak(utterance);
  }

  stopSpeaking() {
    if (this.synth) {
      this.synth.cancel();
    }
  }

  /**
   * Stop active voice recognition cleanly
   * @param {boolean} silent - suppress state toast when stopping programmatically
   */
  stopListening(silent = false) {
    if (!this.recognition || !this.isListening) return;
    this._stopSilently = silent;
    try {
      this.recognition.stop();
    } catch (e) {
      this._setListening(false, { silent });
      this._stopSilently = false;
    }
  }

  /**
   * Start / stop voice recognition
   * @param {function} onResultCallback - receives { finalTranscript, interimTranscript, fullTranscript }
   * @param {function} onStateChange - receives (isListening, meta)
   * @param {function} onError - receives (message, code)
   */
  toggleVoiceInput(onResultCallback, onStateChange, onError) {
    this._onStateChange = onStateChange || null;
    this._onError = onError || null;

    if (!this.recognition) {
      const msg = "Speech recognition is not supported in this browser. Please use Chrome or Edge.";
      if (this._onError) {
        this._onError(msg, 'unsupported');
      } else {
        alert(msg);
      }
      return;
    }

    if (this.isListening) {
      this.stopListening(false);
      return;
    }

    // Stop any active TTS so the microphone doesn't record speaker output
    this.stopSpeaking();
    this._hadFatalError = false;
    this._stopSilently = false;
    this.recognition.lang = this.lang;

    this.recognition.onstart = () => {
      this._setListening(true);
    };

    this.recognition.onresult = (event) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = 0; i < event.results.length; ++i) {
        const result = event.results[i];
        const text = result && result[0] ? result[0].transcript : '';
        if (result.isFinal) {
          finalTranscript = this._appendSegment(finalTranscript, text);
        } else {
          interimTranscript = this._appendSegment(interimTranscript, text);
        }
      }

      const fullTranscript = this._appendSegment(finalTranscript, interimTranscript);
      if (onResultCallback) {
        onResultCallback({
          finalTranscript,
          interimTranscript,
          fullTranscript,
        });
      }
    };

    this.recognition.onerror = (err) => {
      console.warn("Speech recognition error:", err);
      const code = err && err.error ? err.error : 'unknown';

      // Ignore aborted triggered manually
      if (code === 'aborted' && this._stopSilently) {
        return;
      }

      if (code !== 'aborted') {
        this._hadFatalError = true;
      }
      if (this._onError && code !== 'aborted') {
        this._onError(this._getErrorMessage(code), code);
      }
      if (code !== 'no-speech') {
        this._setListening(false, { silent: this._stopSilently });
      }
    };

    this.recognition.onend = () => {
      const silent = Boolean(this._stopSilently);
      this._stopSilently = false;
      this._setListening(false, { silent });
      this._hadFatalError = false;
    };

    try {
      this.recognition.start();
    } catch (e) {
      console.error("Speech recognition start failed:", e);
      this._hadFatalError = true;
      this._setListening(false, { silent: true });
      if (this._onError) {
        this._onError("Could not start microphone. Please try again.", 'start-failed');
      }
    }
  }
}

window.brailleSpeech = new BrailleSpeechService();
