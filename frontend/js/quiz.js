/**
 * Braille Mastery Quiz & Practice Studio.
 * Randomized interactive testing with instant acoustic feedback,
 * scoring, streak tracking, and educational explanations.
 */

class BrailleQuizManager {
  constructor() {
    this.questions = [];
    this.currentIndex = 0;
    this.score = 0;
    this.streak = 0;
    this.selectedOption = null;
    this.answered = false;

    this.initElements();
    this.bindEvents();
    this.loadQuiz();
  }

  initElements() {
    this.scoreEl = document.getElementById('quiz-score');
    this.streakEl = document.getElementById('quiz-streak');
    this.progressEl = document.getElementById('quiz-progress');

    this.promptEl = document.getElementById('quiz-prompt');
    this.brailleCellEl = document.getElementById('quiz-braille-cell');
    this.dotsHintEl = document.getElementById('quiz-dots-hint');
    this.optionsContainer = document.getElementById('quiz-options-container');

    this.feedbackBox = document.getElementById('quiz-feedback-box');
    this.feedbackIcon = document.getElementById('feedback-icon');
    this.feedbackTitle = document.getElementById('feedback-title');
    this.feedbackText = document.getElementById('feedback-text');

    this.nextBtn = document.getElementById('next-question-btn');
    this.restartBtn = document.getElementById('new-quiz-btn');
  }

  bindEvents() {
    if (this.nextBtn) {
      this.nextBtn.addEventListener('click', () => {
        this.nextQuestion();
      });
    }

    if (this.restartBtn) {
      this.restartBtn.addEventListener('click', () => {
        this.loadQuiz();
      });
    }
  }

  async loadQuiz() {
    this.score = 0;
    this.streak = 0;
    this.currentIndex = 0;
    this.updateStats();

    try {
      const res = await fetch('/api/quiz?count=8');
      if (res.ok) {
        this.questions = await res.json();
        this.displayQuestion();
        return;
      }
    } catch (e) {
      console.warn("Could not fetch quiz from backend, falling back to local questions:", e);
    }

    // Local fallback questions generator
    this.questions = this.generateLocalQuiz();
    this.displayQuestion();
  }

  generateLocalQuiz() {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'L', 'M', 'O', 'P', 'R', 'S', 'T', 'W'];
    const engine = window.brailleEngine;
    const questions = [];

    letters.slice(0, 8).forEach((letter, idx) => {
      const low = letter.toLowerCase();
      const bChar = engine.letters[low];
      const dots = engine.getDots(bChar);

      const wrong = letters.filter(l => l !== letter).sort(() => 0.5 - Math.random()).slice(0, 3);
      const options = [letter, ...wrong].sort(() => 0.5 - Math.random());

      questions.push({
        id: idx + 1,
        prompt: `Which English letter does this Braille cell represent?`,
        braille: bChar,
        dots: dots,
        options: options,
        correct_answer: letter,
        explanation: `The cell '${bChar}' has raised dots [${dots.join(', ')}], representing the letter '${letter}'.`,
      });
    });

    return questions;
  }

  updateStats() {
    if (this.scoreEl) this.scoreEl.textContent = this.score;
    if (this.streakEl) this.streakEl.textContent = `${this.streak} 🔥`;
    if (this.progressEl) this.progressEl.textContent = `${this.currentIndex + 1} / ${this.questions.length || 8}`;
  }

  displayQuestion() {
    if (!this.questions || this.questions.length === 0) return;

    if (this.currentIndex >= this.questions.length) {
      this.showQuizCompleted();
      return;
    }

    this.answered = false;
    this.nextBtn.disabled = true;
    this.feedbackBox.classList.add('hidden');
    this.feedbackBox.classList.remove('correct', 'wrong');

    const q = this.questions[this.currentIndex];
    this.updateStats();

    this.promptEl.textContent = q.prompt;
    this.brailleCellEl.textContent = q.braille || '⠿';

    if (q.dots && q.dots.length > 0) {
      this.dotsHintEl.textContent = `Dots: ${q.dots.join(', ')}`;
    } else {
      this.dotsHintEl.textContent = `UEB Contraction`;
    }

    // Play chord of the cell
    if (q.dots && q.dots.length > 0) {
      window.brailleAudio.playChord(q.dots);
    }

    // Render options
    this.optionsContainer.innerHTML = q.options.map((opt) => `
      <button class="quiz-option-btn" data-option="${opt}">${opt}</button>
    `).join('');

    this.optionsContainer.querySelectorAll('.quiz-option-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.answered) {
          this.handleAnswer(btn.dataset.option, btn);
        }
      });
    });
  }

  handleAnswer(selected, buttonEl) {
    this.answered = true;
    const q = this.questions[this.currentIndex];
    const isCorrect = selected === q.correct_answer;

    // Disable all option buttons
    this.optionsContainer.querySelectorAll('.quiz-option-btn').forEach((btn) => {
      btn.disabled = true;
      if (btn.dataset.option === q.correct_answer) {
        btn.classList.add('selected-correct');
      }
    });

    if (isCorrect) {
      buttonEl.classList.add('selected-correct');
      this.score += 10;
      this.streak += 1;
      window.brailleAudio.playSuccess();

      this.feedbackBox.className = 'quiz-feedback correct';
      this.feedbackIcon.textContent = '✓';
      this.feedbackTitle.textContent = 'Excellent!';
      this.feedbackText.textContent = q.explanation;
    } else {
      buttonEl.classList.add('selected-wrong');
      this.streak = 0;
      window.brailleAudio.playError();

      this.feedbackBox.className = 'quiz-feedback wrong';
      this.feedbackIcon.textContent = '✗';
      this.feedbackTitle.textContent = `Incorrect! The correct answer was '${q.correct_answer}'`;
      this.feedbackText.textContent = q.explanation;
    }

    this.updateStats();
    this.nextBtn.disabled = false;
  }

  nextQuestion() {
    this.currentIndex++;
    this.displayQuestion();
  }

  showQuizCompleted() {
    this.promptEl.textContent = `Quiz Completed! 🎉`;
    this.brailleCellEl.textContent = '⠿';
    this.dotsHintEl.textContent = `Final Score: ${this.score} points`;
    this.optionsContainer.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 1.5rem;">
        <p style="font-size: 1.15rem; margin-bottom: 1rem; color: var(--text-highlight);">
          You completed all questions with a final score of <strong>${this.score}</strong>!
        </p>
        <button class="primary-btn" onclick="window.brailleQuiz.loadQuiz()">Play Again</button>
      </div>
    `;
    this.feedbackBox.classList.add('hidden');
    this.nextBtn.disabled = true;
  }
}

window.brailleQuiz = new BrailleQuizManager();
