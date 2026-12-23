"""
Unified Braille Translation Service.
Provides bidirectional translation, detailed cell inspection,
educational breakdowns, and format exports.
"""

from typing import List, Dict, Any
from .braille_constants import (
    dots_to_braille,
    braille_to_dots,
    LETTERS_TO_BRAILLE,
    BRAILLE_TO_LETTERS,
    PUNCTUATION_TO_BRAILLE,
    BRAILLE_TO_PUNCTUATION,
    CAPITAL_INDICATOR,
    NUMBER_INDICATOR,
    BRAILLE_BLANK,
    ALPHABETIC_WORDSIGNS,
    STRONG_WORDSIGNS,
    GROUP_SIGNS,
    SHORTFORMS,
    ascii_braille_to_unicode,
    unicode_to_ascii_braille,
)
from .grade1 import text_to_grade1, grade1_to_text
from .grade2 import text_to_grade2, grade2_to_text


class BrailleTranslator:
    """Unified service for Grade 1 & Grade 2 Braille translation and inspection."""

    @staticmethod
    def is_braille_unicode(text: str) -> bool:
        """Check if string contains any Unicode Braille characters."""
        return any(0x2800 <= ord(c) <= 0x28FF for c in text)

    @staticmethod
    def auto_detect_direction(content: str, filename: str = "") -> str:
        """
        Auto-detects translation direction: 'braille-to-text' or 'text-to-braille'.
        """
        if filename.lower().endswith('.brf'):
            return "braille-to-text"
        if BrailleTranslator.is_braille_unicode(content):
            return "braille-to-text"
        return "text-to-braille"

    @staticmethod
    def translate_to_braille(text: str, grade: int = 1) -> str:
        """Translate English text to Braille Unicode."""
        if grade == 2:
            return text_to_grade2(text)
        return text_to_grade1(text)

    @staticmethod
    def translate_to_text(braille: str, grade: int = 1, is_ascii_braille: bool = False) -> str:
        """
        Translate Braille Unicode or ASCII Braille to English text.
        """
        # If explicitly marked as ASCII Braille or filename is .brf, convert first
        if is_ascii_braille or (not BrailleTranslator.is_braille_unicode(braille) and braille.strip()):
            # Test if it decodes via ASCII Braille
            unicode_candidate = ascii_braille_to_unicode(braille)
            if BrailleTranslator.is_braille_unicode(unicode_candidate):
                braille = unicode_candidate

        if grade == 2:
            return grade2_to_text(braille)
        return grade1_to_text(braille)

    @staticmethod
    def to_brf_ascii(braille: str) -> str:
        """Convert Braille Unicode to .brf ASCII format."""
        return unicode_to_ascii_braille(braille)

    @staticmethod
    def inspect_braille(braille_str: str) -> List[Dict[str, Any]]:
        """
        Inspect each Braille character, returning dot numbers, Unicode hex,
        description, and educational info.
        """
        cells = []
        for ch in braille_str:
            code = ord(ch)
            if 0x2800 <= code <= 0x28FF:
                dots = braille_to_dots(ch)
                desc = "Blank / Space"
                if ch == CAPITAL_INDICATOR:
                    desc = "Capital Indicator (Dot 6)"
                elif ch == NUMBER_INDICATOR:
                    desc = "Number Sign (Dots 3,4,5,6)"
                elif ch in BRAILLE_TO_LETTERS:
                    desc = f"Letter '{BRAILLE_TO_LETTERS[ch].upper()}'"
                elif ch in BRAILLE_TO_PUNCTUATION:
                    desc = f"Punctuation '{BRAILLE_TO_PUNCTUATION[ch]}'"
                elif any(ch == v for v in STRONG_WORDSIGNS.values()):
                    word = [k for k, v in STRONG_WORDSIGNS.items() if v == ch][0]
                    desc = f"Strong Wordsign '{word}'"
                elif any(ch == v for v in GROUP_SIGNS.values()):
                    grp = [k for k, v in GROUP_SIGNS.items() if v == ch][0]
                    desc = f"Group Sign '{grp}'"
                else:
                    desc = f"Braille Cell (Dots: {','.join(map(str, dots)) or 'none'})"

                cells.append({
                    "char": ch,
                    "unicode": f"U+{code:04X}",
                    "dots": dots,
                    "dot_mask": code - 0x2800,
                    "description": desc,
                    "is_space": ch == BRAILLE_BLANK or ch == ' ',
                })
            elif ch.isspace():
                cells.append({
                    "char": ' ',
                    "unicode": "U+0020",
                    "dots": [],
                    "dot_mask": 0,
                    "description": "Space",
                    "is_space": True,
                })
            else:
                cells.append({
                    "char": ch,
                    "unicode": f"U+{code:04X}",
                    "dots": [],
                    "dot_mask": 0,
                    "description": f"Standard Character '{ch}'",
                    "is_space": False,
                })
        return cells

    @staticmethod
    def get_reference_chart() -> Dict[str, List[Dict[str, Any]]]:
        """Returns the full educational reference chart for the frontend."""
        alphabet = []
        for letter in "abcdefghijklmnopqrstuvwxyz":
            b_char = LETTERS_TO_BRAILLE[letter]
            alphabet.append({
                "symbol": letter.upper(),
                "braille": b_char,
                "dots": braille_to_dots(b_char),
                "wordsign": ALPHABETIC_WORDSIGNS.get(letter, None),
            })

        numbers = []
        for digit in "1234567890":
            b_char = text_to_grade1(digit)
            numbers.append({
                "symbol": digit,
                "braille": b_char,
                "dots": braille_to_dots(b_char[-1]),  # dots of the letter part
                "indicator": NUMBER_INDICATOR,
            })

        punctuation = []
        for sym, b_char in PUNCTUATION_TO_BRAILLE.items():
            punctuation.append({
                "symbol": sym,
                "braille": b_char,
                "dots": braille_to_dots(b_char),
            })

        strong_words = []
        for word, b_char in STRONG_WORDSIGNS.items():
            strong_words.append({
                "symbol": word,
                "braille": b_char,
                "dots": braille_to_dots(b_char),
            })

        groups = []
        for grp, b_char in GROUP_SIGNS.items():
            groups.append({
                "symbol": grp,
                "braille": b_char,
                "dots": braille_to_dots(b_char),
            })

        shortform_list = []
        for word, contracted in SHORTFORMS.items():
            b_chars = "".join(LETTERS_TO_BRAILLE.get(c, c) for c in contracted)
            shortform_list.append({
                "symbol": word,
                "contracted": contracted,
                "braille": b_chars,
            })

        return {
            "alphabet": alphabet,
            "numbers": numbers,
            "punctuation": punctuation,
            "strong_words": strong_words,
            "groups": groups,
            "shortforms": shortform_list,
        }
