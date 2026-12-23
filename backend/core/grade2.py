"""
Grade 2 (Contracted) Braille Translation Engine.
Supports Unified English Braille (UEB) contractions, whole-word signs,
group signs, and shortforms.
"""

import re
from .braille_constants import (
    LETTERS_TO_BRAILLE,
    BRAILLE_TO_LETTERS,
    CAPITAL_INDICATOR,
    CAPITAL_WORD_INDICATOR,
    NUMBER_INDICATOR,
    BRAILLE_BLANK,
    ALPHABETIC_WORDSIGNS,
    WORDSIGNS_REVERSE,
    STRONG_WORDSIGNS,
    STRONG_WORDSIGNS_REVERSE,
    GROUP_SIGNS,
    GROUP_SIGNS_REVERSE,
    SHORTFORMS,
    SHORTFORMS_REVERSE,
    PUNCTUATION_TO_BRAILLE,
    BRAILLE_TO_PUNCTUATION,
    DIGIT_LETTER_MAP,
    LETTER_DIGIT_MAP,
)
from .grade1 import text_to_grade1, grade1_to_text


def _contract_word(word: str) -> str:
    """Apply Grade 2 contractions to an individual English word."""
    if not word:
        return ""

    # Check case
    is_all_caps = word.isupper() and len(word) > 1
    is_capitalized = word[0].isupper() and not is_all_caps
    clean_word = word.lower()

    prefix = ""
    if is_all_caps:
        prefix = CAPITAL_WORD_INDICATOR
    elif is_capitalized:
        prefix = CAPITAL_INDICATOR

    # 1. Check Strong Wordsigns ("and", "for", "of", "the", "with")
    if clean_word in STRONG_WORDSIGNS:
        return prefix + STRONG_WORDSIGNS[clean_word]

    # 2. Check Alphabetic Wordsigns (stand-alone single letter wordsigns)
    if clean_word in ALPHABETIC_WORDSIGNS:
        braille_char = LETTERS_TO_BRAILLE[ALPHABETIC_WORDSIGNS[clean_word]]
        return prefix + braille_char

    # 3. Check Shortforms ("about" -> "ab", "friend" -> "fr", etc.)
    if clean_word in SHORTFORMS:
        contracted = SHORTFORMS[clean_word]
        braille_chars = "".join(LETTERS_TO_BRAILLE.get(c, c) for c in contracted)
        return prefix + braille_chars

    # 4. Group signs within words (replace largest first)
    # Sort group signs by length descending ('ing' before 'in')
    sorted_groups = sorted(GROUP_SIGNS.keys(), key=len, reverse=True)
    temp = clean_word
    tokens = []

    pos = 0
    while pos < len(temp):
        matched = False
        for group in sorted_groups:
            if temp.startswith(group, pos):
                tokens.append(('group', GROUP_SIGNS[group]))
                pos += len(group)
                matched = True
                break
        if not matched:
            tokens.append(('letter', temp[pos]))
            pos += 1

    braille_result = []
    for token_type, val in tokens:
        if token_type == 'group':
            braille_result.append(val)
        else:
            braille_result.append(LETTERS_TO_BRAILLE.get(val, val))

    return prefix + "".join(braille_result)


def text_to_grade2(text: str) -> str:
    """
    Translates plain text into Grade 2 (Contracted) Braille.
    Preserves punctuation, whitespace, numbers, and casing.
    """
    if not text:
        return ""

    # Tokenize into words, whitespace, numbers, and punctuation
    # Regex splits preserving all tokens
    tokens = re.findall(r'[A-Za-z]+|\d+(?:[.,]\d+)*|\s+|[^\s\w]', text)
    result = []

    for token in tokens:
        if token.isspace():
            result.append(token)
        elif token.isdigit() or (token[0].isdigit()):
            # Numbers
            num_braille = [NUMBER_INDICATOR]
            for c in token:
                if c.isdigit():
                    num_braille.append(LETTERS_TO_BRAILLE[DIGIT_LETTER_MAP[c]])
                elif c in PUNCTUATION_TO_BRAILLE:
                    num_braille.append(PUNCTUATION_TO_BRAILLE[c])
                else:
                    num_braille.append(c)
            result.append("".join(num_braille))
        elif token.isalpha():
            result.append(_contract_word(token))
        elif token in PUNCTUATION_TO_BRAILLE:
            result.append(PUNCTUATION_TO_BRAILLE[token])
        else:
            result.append(token)

    return "".join(result)


def grade2_to_text(braille: str) -> str:
    """
    Translates Grade 2 (Contracted) Braille back into plain English text.
    Reverses wordsigns, group signs, shortforms, and numbers.
    """
    if not braille:
        return ""

    # Split into words by whitespace/blanks while preserving delimiters
    tokens = re.split(r'(\s+|' + BRAILLE_BLANK + r')', braille)
    result = []

    for token in tokens:
        if not token:
            continue
        if token.isspace() or token == BRAILLE_BLANK:
            result.append(' ' if token == BRAILLE_BLANK else token)
            continue

        # Process a token (word + potential punctuation)
        result.append(_decontract_token(token))

    return "".join(result)


def _decontract_token(token: str) -> str:
    """Decontracts a single Braille token to English text."""
    if not token:
        return ""

    # Check for prefix punctuation or number indicators
    # Handle numbers
    if token.startswith(NUMBER_INDICATOR):
        return grade1_to_text(token)

    # Check capital indicators
    is_all_caps = False
    is_capital = False
    body = token

    if body.startswith(CAPITAL_WORD_INDICATOR):
        is_all_caps = True
        body = body[len(CAPITAL_WORD_INDICATOR):]
    elif body.startswith(CAPITAL_INDICATOR):
        is_capital = True
        body = body[len(CAPITAL_INDICATOR):]

    # Separate trailing punctuation if any
    trailing_punct = []
    while body and body[-1] in BRAILLE_TO_PUNCTUATION:
        trailing_punct.insert(0, BRAILLE_TO_PUNCTUATION[body[-1]])
        body = body[:-1]

    # Separate leading punctuation if any
    leading_punct = []
    while body and body[0] in BRAILLE_TO_PUNCTUATION:
        leading_punct.append(BRAILLE_TO_PUNCTUATION[body[0]])
        body = body[1:]

    word_out = ""

    # Check Strong Wordsigns
    if body in STRONG_WORDSIGNS_REVERSE:
        word_out = STRONG_WORDSIGNS_REVERSE[body]
    # Check Alphabetic Wordsigns (single Braille letter)
    elif len(body) == 1 and body in BRAILLE_TO_LETTERS:
        letter = BRAILLE_TO_LETTERS[body]
        if letter in WORDSIGNS_REVERSE:
            word_out = WORDSIGNS_REVERSE[letter]
        else:
            word_out = letter
    else:
        # Check Shortforms (convert braille letters to English letters first)
        letters_candidate = []
        is_pure_letters = True
        for b_char in body:
            if b_char in BRAILLE_TO_LETTERS:
                letters_candidate.append(BRAILLE_TO_LETTERS[b_char])
            else:
                is_pure_letters = False
                break

        if is_pure_letters:
            shortform_candidate = "".join(letters_candidate)
            if shortform_candidate in SHORTFORMS_REVERSE:
                word_out = SHORTFORMS_REVERSE[shortform_candidate]

        # If not a shortform, decode group signs and letters
        if not word_out:
            chars = []
            for b_char in body:
                if b_char in GROUP_SIGNS_REVERSE:
                    chars.append(GROUP_SIGNS_REVERSE[b_char])
                elif b_char in BRAILLE_TO_LETTERS:
                    chars.append(BRAILLE_TO_LETTERS[b_char])
                elif b_char in BRAILLE_TO_PUNCTUATION:
                    chars.append(BRAILLE_TO_PUNCTUATION[b_char])
                else:
                    chars.append(b_char)
            word_out = "".join(chars)

    # Apply capitalization
    if is_all_caps:
        word_out = word_out.upper()
    elif is_capital:
        word_out = word_out.capitalize()

    return "".join(leading_punct) + word_out + "".join(trailing_punct)
