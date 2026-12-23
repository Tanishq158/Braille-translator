# ⠃⠗⠇ BrailleVerse — Bidirectional Braille Translator & Educational Suite

> A modern, accessible, full-stack bidirectional translation platform and educational suite for standard Unified English Braille (UEB Grade 1 & Grade 2).

---

## 🌟 Key Features       

### 1. Bidirectional Real-Time Translation
- **Text to Braille**: Instantly converts English text (letters, numbers, capitalization, and punctuation) into standard Unicode Braille characters.
- **Braille to Text**: Decodes Unicode Braille characters or Perkins-typed cells back into readable English text.
- **Grade 1 (Uncontracted)**: Precise letter-by-letter mapping, number prefix indicators (`⠼`), capitalization prefix indicators (`⠠` / `⠠⠠`), and punctuation.
- **Grade 2 (Contracted UEB)**: Supports whole-word alphabetic wordsigns (e.g., `b` = but, `y` = you), strong wordsigns (`the`, `and`, `for`, `of`, `with`), group signs (`ch`, `sh`, `th`, `ou`, `ed`, `ing`), and common shortforms.

### 2. Virtual Perkins Brailler (6-Key Typist)
- Realistic mechanical typing simulator mirroring the authentic Perkins Brailler used worldwide.
- **Physical Keyboard Support**:
  - Left Hand: `F` (Dot 1), `D` (Dot 2), `S` (Dot 3)
  - Right Hand: `J` (Dot 4), `K` (Dot 5), `L` (Dot 6)
  - Center: `Space` (Space cell)
  - Control: `Enter` (Commit cell), `Backspace` (Erase)
- Real-time decoding of Perkins chords into plain English text.
- Direct "Send to Translator" transfer button.

### 3. Tactile 3D Embossing Simulation & SVG Export
- Visual 3D paper embossing simulator with customizable paper textures (Classic Manila, Dark Velvet, High-Contrast Yellow & Slate).
- Export directly to:
  - Plain Text (`.txt`)
  - Braille Ready Format (`.brf`)
  - Scalable Vector Graphics (`.svg`) formatted for tactile printing or physical embossing machines.

### 4. Interactive Learning Chart & Dictionary
- Searchable directory of all Braille symbols (A-Z, 0-9, Punctuation, UEB Contractions).
- Real-time filtering by character, word, or dot numbers (e.g. search "th" or "dots 1, 2").
- Click any item to hear its acoustic chord or insert it into the translator.

### 5. Braille Mastery Quiz Studio
- Randomized flashcards & practice testing with scoring and streak counters.
- Tests symbol recognition, dot positions, and Grade 2 contractions.
- Immediate educational explanations for each question.

### 6. Accessibility & Multimodal Experience
- **Web Audio API Sound Synthesizer**: Assigns harmonic frequencies (260Hz - 520Hz) to each Braille dot; generates pleasant multi-dot chords when cells are activated.
- **Text-to-Speech (TTS)**: Reads out translations with speech synthesis.
- **Voice Input (STT)**: Dictate directly into the microphone for hands-free translation.
- **Themes**: Deep Glassmorphic Dark Mode, Crisp Light Mode, and High-Contrast Low-Vision Mode.

### 7. Bidirectional Sign Language Studio (Sign ⇄ Voice)
- **ASL Sign ➔ Words ➔ Audio**: Tracks 1-hand, 2-hand, and dynamic motion ASL signs locally in the browser using MediaPipe HandLandmarker (live webcam or uploaded sign video), converts them to words/sentences with clickable word chips, and speaks them aloud automatically via Web Speech API TTS.
- **Voice / Video ➔ ASL**: Converts spoken microphone audio, video/audio files, timed `.vtt`/`.srt` captions, or typed text into animated ASL signs with fingerspelling fallback.
- **Interactive Quick Keypad**: Tap any phrase, letter, or number card to build messages and speak them aloud immediately.

---

## 🚀 Quick Start

### 1. Prerequisites
- Python 3.10+ installed.

### 2. Installation
Dependencies are already configured or can be installed via:
```bash
pip install -r requirements.txt
```

### 3. Launch the Application
Run the one-click startup script:
```bash
python run.py
```
This automatically launches the FastAPI backend and opens `http://127.0.0.1:8000` in your default browser.

---

## 📡 REST API Reference

The backend provides a typed FastAPI REST API with automatic interactive documentation at `http://127.0.0.1:8000/docs`:

| Endpoint | Method | Description |
|---|---|---|
| `/api/translate` | `POST` | Translates English text to Braille with cell analysis and dot counts |
| `/api/reverse` | `POST` | Translates Braille characters to English text |
| `/api/dots-to-braille` | `POST` | Converts a list of active dots (e.g. `[1, 2, 4]`) to a Braille cell |
| `/api/chart` | `GET` | Returns the complete educational reference dataset |
| `/api/quiz` | `GET` | Generates randomized Braille quiz questions |
| `/api/health` | `GET` | System health check |

---

## 🧪 Running Automated Tests

Run the test suite with `pytest`:
```bash
.\venv\Scripts\python -m pytest backend/tests
```

All tests verify bidirectional translation accuracy, capitalization markers, number parsing, UEB Grade 2 contractions, and dot inspections.
