"""
Grade 1 (Uncontracted) Braille Translation Engine.
Bidirectional translation between plain English text and Grade 1 Braille.
"""

import re
from .braille_constants import (
    LETTERS_TO_BRAILLE,
    BRAILLE_TO_LETTERS,
    DIGIT_LETTER_MAP,
    LETTER_DIGIT_MAP,
    PUNCTUATION_TO_BRAILLE,
    BRAILLE_TO_PUNCTUATION,
    CAPITAL_INDICATOR,
    CAPITAL_WORD_INDICATOR,
    NUMBER_INDICATOR,
    BRAILLE_BLANK,
)


def text_to_grade1(text: str) -> str:
    """
    Translates plain text to Grade 1 Braille.
    Handles capitalization indicators, numeric indicators, and punctuation.
    """
    if not text:
        return ""

    result = []
    i = 0
    n = len(text)

    while i < n:
        char = text[i]

        # Handle whitespace & newlines
        if char.isspace():
            result.append(char)
            i += 1
            continue

        # Check for numbers sequence
        if char.isdigit():
            result.append(NUMBER_INDICATOR)
            while i < n and (text[i].isdigit() or text[i] in [',', '.']):
                c = text[i]
                if c.isdigit():
                    letter = DIGIT_LETTER_MAP[c]
                    result.append(LETTERS_TO_BRAILLE[letter])
                elif c in PUNCTUATION_TO_BRAILLE:
                    result.append(PUNCTUATION_TO_BRAILLE[c])
                i += 1
            continue

        # Check if whole word is uppercase (at least 2 letters)
        if char.isupper():
            # Lookahead to see word boundary
            word_match = re.match(r'^[A-Z]{2,}\b', text[i:])
            if word_match:
                # Word capital indicator
                result.append(CAPITAL_WORD_INDICATOR)
                word = word_match.group(0)
                for c in word:
                    low = c.lower()
                    result.append(LETTERS_TO_BRAILLE.get(low, c))
                i += len(word)
                continue
            else:
                # Single capital indicator
                result.append(CAPITAL_INDICATOR)
                low = char.lower()
                result.append(LETTERS_TO_BRAILLE.get(low, char))
                i += 1
                continue

        # Lowercase letters
        if char in LETTERS_TO_BRAILLE:
            result.append(LETTERS_TO_BRAILLE[char])
            i += 1
            continue

        # Punctuation
        if char in PUNCTUATION_TO_BRAILLE:
            result.append(PUNCTUATION_TO_BRAILLE[char])
            i += 1
            continue

        # Fallback for unknown characters
        result.append(char)
        i += 1

    return "".join(result)


def grade1_to_text(braille: str) -> str:
    """
    Translates Grade 1 Braille to plain English text.
    Handles uppercase indicators, number mode, punctuation, and spaces.
    """
    if not braille:
        return ""

    result = []
    i = 0
    n = len(braille)

    is_number_mode = False
    capitalize_next = False
    capitalize_word = False

    while i < n:
        char = braille[i]

        # Whitespace resets number mode and capitalization
        if char.isspace() or char == BRAILLE_BLANK:
            is_number_mode = False
            capitalize_next = False
            capitalize_word = False
            result.append(' ' if char == BRAILLE_BLANK else char)
            i += 1
            continue

        # Double capital indicator (CAPITAL_WORD_INDICATOR: '⠠⠠')
        if char == CAPITAL_INDICATOR:
            if i + 1 < n and braille[i + 1] == CAPITAL_INDICATOR:
                capitalize_word = True
                i += 2
                continue
            else:
                capitalize_next = True
                i += 1
                continue

        # Number indicator ('⠼')
        if char == NUMBER_INDICATOR:
            is_number_mode = True
            i += 1
            continue

        # Number mode processing
        if is_number_mode:
            if char in BRAILLE_TO_LETTERS:
                letter = BRAILLE_TO_LETTERS[char]
                if letter in LETTER_DIGIT_MAP:
                    result.append(LETTER_DIGIT_MAP[letter])
                    i += 1
                    continue
                else:
                    # Letter not representing a digit ends number mode
                    is_number_mode = False
            elif char in BRAILLE_TO_PUNCTUATION and BRAILLE_TO_PUNCTUATION[char] in ['.', ',']:
                result.append(BRAILLE_TO_PUNCTUATION[char])
                i += 1
                continue
            else:
                is_number_mode = False

        # Regular letters
        if char in BRAILLE_TO_LETTERS:
            letter = BRAILLE_TO_LETTERS[char]
            if capitalize_word or capitalize_next:
                result.append(letter.upper())
                capitalize_next = False
            else:
                result.append(letter)
            i += 1
            continue

        # Punctuation
        if char in BRAILLE_TO_PUNCTUATION:
            result.append(BRAILLE_TO_PUNCTUATION[char])
            i += 1
            continue

        # Fallback / unmapped symbols
        result.append(char)
        i += 1

    return "".join(result)
