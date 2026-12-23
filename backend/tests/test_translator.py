"""
Unit and integration tests for Braille translation engine.
"""

import pytest
from backend.core.braille_constants import dots_to_braille, braille_to_dots
from backend.core.translator import BrailleTranslator


def test_dots_to_braille():
    assert dots_to_braille([1]) == '⠁'  # 'a'
    assert dots_to_braille([1, 2]) == '⠃'  # 'b'
    assert dots_to_braille([1, 2, 3, 4, 5, 6]) == '⠿'  # full cell
    assert dots_to_braille([]) == '⠀'  # blank


def test_braille_to_dots():
    assert braille_to_dots('⠁') == [1]
    assert braille_to_dots('⠃') == [1, 2]
    assert braille_to_dots('⠿') == [1, 2, 3, 4, 5, 6]
    assert braille_to_dots('⠀') == []


def test_grade1_text_to_braille():
    # Basic word
    assert BrailleTranslator.translate_to_braille("hello", grade=1) == "⠓⠑⠇⠇⠕"
    # Capitalized word
    assert BrailleTranslator.translate_to_braille("Hello", grade=1) == "⠠⠓⠑⠇⠇⠕"
    # All caps word
    assert BrailleTranslator.translate_to_braille("HELLO", grade=1) == "⠠⠠⠓⠑⠇⠇⠕"
    # Numbers
    assert BrailleTranslator.translate_to_braille("123", grade=1) == "⠼⠁⠃⠉"
    # Sentence with punctuation
    result = BrailleTranslator.translate_to_braille("Hello, world!", grade=1)
    assert result == "⠠⠓⠑⠇⠇⠕⠂ ⠺⠕⠗⠇⠙⠖"


def test_grade1_braille_to_text():
    assert BrailleTranslator.translate_to_text("⠓⠑⠇⠇⠕", grade=1) == "hello"
    assert BrailleTranslator.translate_to_text("⠠⠓⠑⠇⠇⠕", grade=1) == "Hello"
    assert BrailleTranslator.translate_to_text("⠠⠠⠓⠑⠇⠇⠕", grade=1) == "HELLO"
    assert BrailleTranslator.translate_to_text("⠼⠁⠃⠉", grade=1) == "123"
    assert BrailleTranslator.translate_to_text("⠠⠓⠑⠇⠇⠕⠂ ⠺⠕⠗⠇⠙⠖", grade=1) == "Hello, world!"


def test_grade2_contractions():
    # Strong wordsigns
    assert BrailleTranslator.translate_to_braille("the", grade=2) == "⠮"
    assert BrailleTranslator.translate_to_braille("and", grade=2) == "⠯"
    assert BrailleTranslator.translate_to_braille("The", grade=2) == "⠠⠮"

    # Reverse strong wordsigns
    assert BrailleTranslator.translate_to_text("⠮", grade=2) == "the"
    assert BrailleTranslator.translate_to_text("⠠⠮", grade=2) == "The"
    assert BrailleTranslator.translate_to_text("⠯", grade=2) == "and"

    # Alphabetic wordsigns
    assert BrailleTranslator.translate_to_braille("you", grade=2) == "⠽"
    assert BrailleTranslator.translate_to_text("⠽", grade=2) == "you"
    assert BrailleTranslator.translate_to_text("⠠⠽", grade=2) == "You"

    # Shortforms
    assert BrailleTranslator.translate_to_braille("braille", grade=2) == "⠃⠗⠇"
    assert BrailleTranslator.translate_to_text("⠃⠗⠇", grade=2) == "braille"


def test_inspect_braille():
    inspection = BrailleTranslator.inspect_braille("⠓⠑")
    assert len(inspection) == 2
    assert inspection[0]["char"] == "⠓"
    assert inspection[0]["dots"] == [1, 2, 5]
    assert inspection[1]["char"] == "⠑"
    assert inspection[1]["dots"] == [1, 5]


def test_reference_chart():
    chart = BrailleTranslator.get_reference_chart()
    assert "alphabet" in chart
    assert len(chart["alphabet"]) == 26
    assert "numbers" in chart
    assert len(chart["numbers"]) == 10
    assert "strong_words" in chart


def test_ascii_braille_conversion():
    from backend.core.braille_constants import ascii_braille_to_unicode, unicode_to_ascii_braille
    # In Braille ASCII, comma ',' is dot 6 (capital indicator)
    assert ascii_braille_to_unicode(",hello") == "⠠⠓⠑⠇⠇⠕"
    assert unicode_to_ascii_braille("⠠⠓⠑⠇⠇⠕") == ",HELLO"



def test_auto_detect_direction():
    assert BrailleTranslator.auto_detect_direction("⠠⠓⠑⠇⠇⠕") == "braille-to-text"
    assert BrailleTranslator.auto_detect_direction("Hello world") == "text-to-braille"
    assert BrailleTranslator.auto_detect_direction("anything", filename="book.brf") == "braille-to-text"

