/**
 * Interactive Braille Reference Chart & Dictionary.
 * Renders categorized cards for alphabets, numbers, punctuation,
 * strong wordsigns, group signs, and shortforms with search capabilities.
 */

class BrailleReferenceChart {
  constructor() {
    this.chartData = null;
    this.currentCategory = 'all';
    this.searchQuery = '';

    this.gridEl = document.getElementById('chart-grid');
    this.searchInput = document.getElementById('chart-search-input');
    this.catTabs = document.querySelectorAll('.cat-tab');

    this.init();
  }

  async init() {
    this.bindEvents();
    await this.fetchChartData();
    this.render();
  }

  bindEvents() {
    // Category tab clicks
    this.catTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.catTabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        this.currentCategory = tab.dataset.cat;
        this.render();
      });
    });

    // Search input
    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.toLowerCase().trim();
        this.render();
      });
    }
  }

  async fetchChartData() {
    try {
      const res = await fetch('/api/chart');
      if (res.ok) {
        this.chartData = await res.json();
        return;
      }
    } catch (e) {
      console.warn("Could not reach backend /api/chart, using client dataset:", e);
    }

    // Local fallback
    this.chartData = this.buildLocalChart();
  }

  buildLocalChart() {
    const engine = window.brailleEngine;
    const alphabet = Object.entries(engine.letters).map(([sym, b]) => ({
      symbol: sym.toUpperCase(),
      braille: b,
      dots: engine.getDots(b),
      wordsign: engine.alphabeticWordsigns[sym] ? sym : null,
    }));

    const numbers = Object.entries(engine.digits).map(([digit, letter]) => {
      const b = engine.letters[letter];
      return {
        symbol: digit,
        braille: engine.numberIndicator + b,
        dots: engine.getDots(b),
      };
    });

    const punctuation = Object.entries(engine.punct).map(([sym, b]) => ({
      symbol: sym,
      braille: b,
      dots: engine.getDots(b),
    }));

    const strong_words = Object.entries(engine.strongWordsigns).map(([w, b]) => ({
      symbol: w,
      braille: b,
      dots: engine.getDots(b),
    }));

    const groups = Object.entries(engine.groupSigns).map(([grp, b]) => ({
      symbol: grp,
      braille: b,
      dots: engine.getDots(b),
    }));

    const shortforms = Object.entries(engine.shortforms).map(([w, contracted]) => ({
      symbol: w,
      contracted: contracted,
      braille: contracted.split('').map(c => engine.letters[c] || c).join(''),
    }));

    return { alphabet, numbers, punctuation, strong_words, groups, shortforms };
  }

  getItemsToDisplay() {
    if (!this.chartData) return [];
    let items = [];

    if (this.currentCategory === 'all') {
      items = [
        ...this.chartData.alphabet.map(i => ({ ...i, type: 'Letter' })),
        ...this.chartData.numbers.map(i => ({ ...i, type: 'Number' })),
        ...this.chartData.punctuation.map(i => ({ ...i, type: 'Punctuation' })),
        ...this.chartData.strong_words.map(i => ({ ...i, type: 'Strong Word' })),
        ...this.chartData.groups.map(i => ({ ...i, type: 'Group Sign' })),
        ...this.chartData.shortforms.map(i => ({ ...i, type: 'Shortform' })),
      ];
    } else if (this.chartData[this.currentCategory]) {
      items = this.chartData[this.currentCategory].map(i => ({
        ...i,
        type: this.currentCategory.replace('_', ' ')
      }));
    }

    // Filter by search query
    if (this.searchQuery) {
      items = items.filter((item) => {
        const symMatch = item.symbol.toLowerCase().includes(this.searchQuery);
        const dotsMatch = item.dots && item.dots.join(',').includes(this.searchQuery);
        const contractedMatch = item.contracted && item.contracted.toLowerCase().includes(this.searchQuery);
        return symMatch || dotsMatch || contractedMatch;
      });
    }

    return items;
  }

  render() {
    if (!this.gridEl) return;
    const items = this.getItemsToDisplay();

    if (items.length === 0) {
      this.gridEl.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: var(--text-muted);">
          No Braille symbols found matching "${this.searchQuery}".
        </div>
      `;
      return;
    }

    this.gridEl.innerHTML = items.map((item) => {
      const dotsText = item.dots && item.dots.length > 0 
        ? `Dots ${item.dots.join(', ')}` 
        : (item.contracted ? `Shortform '${item.contracted}'` : '');

      return `
        <div class="chart-item-card" data-braille="${item.braille}" data-symbol="${item.symbol}">
          <div class="chart-item-braille">${item.braille}</div>
          <div class="chart-item-symbol">${item.symbol}</div>
          <div class="chart-item-dots">${dotsText}</div>
        </div>
      `;
    }).join('');

    // Attach click listeners to cards
    this.gridEl.querySelectorAll('.chart-item-card').forEach((card) => {
      card.addEventListener('click', () => {
        const braille = card.dataset.braille;
        const symbol = card.dataset.symbol;

        // Play chord
        const dots = window.brailleEngine.getDots(braille.charAt(braille.length - 1));
        if (dots.length > 0) {
          window.brailleAudio.playChord(dots);
        }

        // Show brief toast
        window.showToast(`Inserted '${symbol}' (${braille}) into Translator`);

        // Insert into translator source
        const sourceTextarea = document.getElementById('source-textarea');
        if (sourceTextarea) {
          sourceTextarea.value += (window.currentDirection === 'text-to-braille' ? symbol : braille);
          sourceTextarea.dispatchEvent(new Event('input'));
        }
      });
    });
  }
}

window.brailleChart = new BrailleReferenceChart();
