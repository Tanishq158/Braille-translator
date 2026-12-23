/**
 * Braille Translator Client Engine.
 * Provides instant real-time translation fallback and communicates
 * with the FastAPI backend for rich linguistic cell inspection.
 */

class ClientBrailleEngine {
  constructor() {
    this.letters = {
      'a': '⠁', 'b': '⠃', 'c': '⠉', 'd': '⠙', 'e': '⠑',
      'f': '⠋', 'g': '⠛', 'h': '⠓', 'i': '⠊', 'j': '⠚',
      'k': '⠅', 'l': '⠇', 'm': '⠍', 'n': '⠝', 'o': '⠕',
      'p': '⠏', 'q': '⠟', 'r': '⠗', 's': '⠎', 't': '⠞',
      'u': '⠥', 'v': '⠧', 'w': '⠺', 'x': '⠭', 'y': '⠽', 'z': '⠵'
    };

    this.lettersReverse = Object.fromEntries(
      Object.entries(this.letters).map(([k, v]) => [v, k])
    );

    this.digits = {
      '1': 'a', '2': 'b', '3': 'c', '4': 'd', '5': 'e',
      '6': 'f', '7': 'g', '8': 'h', '9': 'i', '0': 'j'
    };
    this.digitsReverse = Object.fromEntries(
      Object.entries(this.digits).map(([k, v]) => [v, k])
    );

    this.punct = {
      '.': '⠲', ',': '⠂', ';': '⠆', ':': '⠒', '!': '⠖', '?': '⠦',
      '\'': '⠄', '-': '⠤', '"': '⠶', '(': '⠶', ')': '⠶', '/': '⠌', '@': '⠈'
    };
    this.punctReverse = Object.fromEntries(
      Object.entries(this.punct).map(([k, v]) => [v, k])
    );

    this.capitalIndicator = '⠠';
    this.capitalWordIndicator = '⠠⠠';
    this.numberIndicator = '⠼';

    // Grade 2 Contractions
    this.strongWordsigns = {
      'and': '⠯', 'for': '⠿', 'of': '⠷', 'the': '⠮', 'with': '⠾'
    };
    this.strongWordsignsReverse = Object.fromEntries(
      Object.entries(this.strongWordsigns).map(([k, v]) => [v, k])
    );

    this.alphabeticWordsigns = {
      'but': 'b', 'can': 'c', 'do': 'd', 'every': 'e', 'from': 'f',
      'go': 'g', 'have': 'h', 'just': 'j', 'knowledge': 'k', 'like': 'l',
      'more': 'm', 'not': 'n', 'people': 'p', 'quite': 'q', 'rather': 'r',
      'so': 's', 'that': 't', 'us': 'u', 'very': 'v', 'will': 'w',
      'it': 'x', 'you': 'y', 'as': 'z'
    };
    this.alphabeticWordsignsReverse = Object.fromEntries(
      Object.entries(this.alphabeticWordsigns).map(([k, v]) => [v, k])
    );

    this.groupSigns = {
      'ch': '⠡', 'gh': '⠣', 'sh': '⠩', 'th': '⠹', 'wh': '⠱',
      'ed': '⠫', 'er': '⠻', 'ou': '⠳', 'ow': '⠪', 'st': '⠌',
      'ar': '⠜', 'ing': '⠬', 'in': '⠔', 'en': '⠢'
    };
    this.groupSignsReverse = Object.fromEntries(
      Object.entries(this.groupSigns).map(([k, v]) => [v, k])
    );

    this.shortforms = {
      'about': 'ab', 'above': 'abv', 'according': 'ac', 'across': 'acr',
      'after': 'af', 'again': 'agn', 'blind': 'bl', 'braille': 'brl',
      'could': 'cd', 'friend': 'fr', 'good': 'gd', 'great': 'grt',
      'letter': 'lr', 'little': 'll', 'quick': 'qk', 'said': 'sd',
      'today': 'td', 'tomorrow': 'tm', 'tonight': 'tn', 'would': 'wd'
    };
    this.shortformsReverse = Object.fromEntries(
      Object.entries(this.shortforms).map(([k, v]) => [v, k])
    );

    // North American Braille ASCII Table (for .brf files)
    this.brailleAsciiTable = [
      0x2800, 0x282E, 0x2810, 0x283C, 0x282B, 0x2829, 0x282F, 0x2804,
      0x2837, 0x283E, 0x2821, 0x282C, 0x2820, 0x2824, 0x2828, 0x280C,
      0x2834, 0x2802, 0x2806, 0x2812, 0x2832, 0x2822, 0x2816, 0x2826,
      0x2836, 0x2814, 0x2831, 0x2830, 0x2823, 0x283F, 0x281C, 0x2839,
      0x2808, 0x2801, 0x2803, 0x2809, 0x2819, 0x2811, 0x280B, 0x281B,
      0x2813, 0x280A, 0x281A, 0x2805, 0x2807, 0x280D, 0x281D, 0x2815,
      0x280F, 0x281F, 0x2817, 0x280E, 0x281E, 0x2825, 0x2827, 0x283A,
      0x282D, 0x283D, 0x2835, 0x282A, 0x2833, 0x283B, 0x2818, 0x2838,
    ];
    this.asciiToUnicodeMap = {};
    this.unicodeToAsciiMap = {};
    for (let i = 0; i < 64; i++) {
      const asciiChar = String.fromCharCode(0x20 + i);
      const brailleChar = String.fromCharCode(this.brailleAsciiTable[i]);
      this.asciiToUnicodeMap[asciiChar] = brailleChar;
      this.unicodeToAsciiMap[brailleChar] = asciiChar;
    }
    for (let i = 0; i < 26; i++) {
      const lowChar = String.fromCharCode(97 + i);
      const brailleChar = String.fromCharCode(this.brailleAsciiTable[33 + i]);
      this.asciiToUnicodeMap[lowChar] = brailleChar;
    }
  }

  hasBrailleUnicode(str) {
    if (!str) return false;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0x2800 && code <= 0x28FF) return true;
    }
    return false;
  }

  asciiToUnicode(text) {
    if (!text) return "";
    let out = [];
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      out.push(this.asciiToUnicodeMap[ch] || ch);
    }
    return out.join('');
  }

  unicodeToAscii(braille) {
    if (!braille) return "";
    let out = [];
    for (let i = 0; i < braille.length; i++) {
      const ch = braille[i];
      out.push(this.unicodeToAsciiMap[ch] || ch);
    }
    return out.join('');
  }


  /**
   * Fast client-side translation
   */
  translateTextToBraille(text, grade = 1) {
    if (!text) return "";
    if (grade === 2) {
      return this._textToGrade2(text);
    }
    return this._textToGrade1(text);
  }

  _textToGrade1(text) {
    let out = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === ' ' || ch === '\n' || ch === '\t') {
        out.push(ch);
        i++;
        continue;
      }
      if (/\d/.test(ch)) {
        out.push(this.numberIndicator);
        while (i < text.length && (/[\d,.]/.test(text[i]))) {
          const c = text[i];
          if (this.digits[c]) {
            out.push(this.letters[this.digits[c]]);
          } else if (this.punct[c]) {
            out.push(this.punct[c]);
          }
          i++;
        }
        continue;
      }
      if (/[A-Z]/.test(ch)) {
        // Lookahead for ALL CAPS word
        const remaining = text.slice(i);
        const match = remaining.match(/^[A-Z]{2,}\b/);
        if (match) {
          out.push(this.capitalWordIndicator);
          for (const c of match[0]) {
            out.push(this.letters[c.toLowerCase()] || c);
          }
          i += match[0].length;
          continue;
        } else {
          out.push(this.capitalIndicator);
          out.push(this.letters[ch.toLowerCase()] || ch);
          i++;
          continue;
        }
      }
      if (this.letters[ch]) {
        out.push(this.letters[ch]);
      } else if (this.punct[ch]) {
        out.push(this.punct[ch]);
      } else {
        out.push(ch);
      }
      i++;
    }
    return out.join('');
  }

  _textToGrade2(text) {
    // Tokenize into words, numbers, punctuation, spaces
    const tokens = text.match(/[A-Za-z]+|\d+(?:[.,]\d+)*|\s+|[^\s\w]/g) || [];
    let out = [];

    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        out.push(token);
      } else if (/^\d/.test(token)) {
        // Number
        out.push(this.numberIndicator);
        for (const c of token) {
          if (this.digits[c]) out.push(this.letters[this.digits[c]]);
          else if (this.punct[c]) out.push(this.punct[c]);
          else out.push(c);
        }
      } else if (/^[A-Za-z]+$/.test(token)) {
        const isAllCaps = token === token.toUpperCase() && token.length > 1;
        const isCap = token[0] === token[0].toUpperCase() && !isAllCaps;
        const lower = token.toLowerCase();
        let prefix = isAllCaps ? this.capitalWordIndicator : (isCap ? this.capitalIndicator : '');

        if (this.strongWordsigns[lower]) {
          out.push(prefix + this.strongWordsigns[lower]);
        } else if (this.alphabeticWordsigns[lower]) {
          out.push(prefix + this.letters[this.alphabeticWordsigns[lower]]);
        } else if (this.shortforms[lower]) {
          const sf = this.shortforms[lower];
          out.push(prefix + sf.split('').map(c => this.letters[c] || c).join(''));
        } else {
          // Substring group signs
          let pos = 0;
          let wordBraille = [];
          const sortedGroups = Object.keys(this.groupSigns).sort((a, b) => b.length - a.length);

          while (pos < lower.length) {
            let matched = false;
            for (const grp of sortedGroups) {
              if (lower.startsWith(grp, pos)) {
                wordBraille.push(this.groupSigns[grp]);
                pos += grp.length;
                matched = true;
                break;
              }
            }
            if (!matched) {
              wordBraille.push(this.letters[lower[pos]] || lower[pos]);
              pos++;
            }
          }
          out.push(prefix + wordBraille.join(''));
        }
      } else if (this.punct[token]) {
        out.push(this.punct[token]);
      } else {
        out.push(token);
      }
    }
    return out.join('');
  }

  /**
   * Fast client-side reverse translation
   */
  translateBrailleToText(braille, grade = 1) {
    if (!braille) return "";
    // If not containing Unicode braille, decode from ASCII Braille (e.g. from .brf or Perkins ASCII)
    if (!this.hasBrailleUnicode(braille) && braille.trim()) {
      const converted = this.asciiToUnicode(braille);
      if (this.hasBrailleUnicode(converted)) {
        braille = converted;
      }
    }
    let out = [];
    let i = 0;
    let isNumMode = false;
    let capNext = false;
    let capWord = false;


    while (i < braille.length) {
      const ch = braille[i];
      if (ch === ' ' || ch === '\n' || ch === '⠀') {
        isNumMode = false;
        capNext = false;
        capWord = false;
        out.push(ch === '⠀' ? ' ' : ch);
        i++;
        continue;
      }
      if (ch === this.capitalIndicator) {
        if (i + 1 < braille.length && braille[i + 1] === this.capitalIndicator) {
          capWord = true;
          i += 2;
          continue;
        } else {
          capNext = true;
          i++;
          continue;
        }
      }
      if (ch === this.numberIndicator) {
        isNumMode = true;
        i++;
        continue;
      }
      if (isNumMode) {
        if (this.lettersReverse[ch]) {
          const letter = this.lettersReverse[ch];
          if (this.digitsReverse[letter]) {
            out.push(this.digitsReverse[letter]);
            i++;
            continue;
          }
        } else if (this.punctReverse[ch] && ['.', ','].includes(this.punctReverse[ch])) {
          out.push(this.punctReverse[ch]);
          i++;
          continue;
        }
        isNumMode = false;
      }

      // Check Grade 2 wordsigns
      if (grade === 2 && this.strongWordsignsReverse[ch]) {
        let word = this.strongWordsignsReverse[ch];
        if (capWord) word = word.toUpperCase();
        else if (capNext) { word = word.charAt(0).toUpperCase() + word.slice(1); capNext = false; }
        out.push(word);
        i++;
        continue;
      }

      if (this.lettersReverse[ch]) {
        let letter = this.lettersReverse[ch];
        if (capWord || capNext) {
          letter = letter.toUpperCase();
          capNext = false;
        }
        out.push(letter);
        i++;
        continue;
      }

      if (grade === 2 && this.groupSignsReverse[ch]) {
        out.push(this.groupSignsReverse[ch]);
        i++;
        continue;
      }

      if (this.punctReverse[ch]) {
        out.push(this.punctReverse[ch]);
        i++;
        continue;
      }

      out.push(ch);
      i++;
    }
    return out.join('');
  }

  /**
   * Parse Unicode Braille into dot indices (1-6)
   */
  getDots(char) {
    const code = char.charCodeAt(0);
    if (code >= 0x2800 && code <= 0x28FF) {
      const mask = code - 0x2800;
      const dots = [];
      for (let i = 0; i < 6; i++) {
        if ((mask & (1 << i)) !== 0) {
          dots.push(i + 1);
        }
      }
      return dots;
    }
    return [];
  }
}

window.brailleEngine = new ClientBrailleEngine();
