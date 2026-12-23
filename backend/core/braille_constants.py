"""
Braille Constants and Unicode Mapping Tables.
Supports standard 6-dot Unified English Braille (UEB).
"""

# Helper to compute Unicode Braille character from 1-indexed dot numbers
def dots_to_braille(dots: list[int]) -> str:
    """Convert a list of dot numbers (1 to 6) to a Unicode Braille character."""
    mask = 0
    for dot in dots:
        if 1 <= dot <= 6:
            mask |= (1 << (dot - 1))
    return chr(0x2800 + mask)

def braille_to_dots(char: str) -> list[int]:
    """Convert a Unicode Braille character to a list of raised dot numbers (1 to 6)."""
    code = ord(char)
    if not (0x2800 <= code <= 0x28FF):
        return []
    mask = code - 0x2800
    return [i + 1 for i in range(6) if (mask & (1 << i))]

# Special Braille Indicators
BRAILLE_BLANK = chr(0x2800)  # '⠀'
CAPITAL_INDICATOR = dots_to_braille([6])  # '⠠' (dot 6)
CAPITAL_WORD_INDICATOR = CAPITAL_INDICATOR + CAPITAL_INDICATOR  # '⠠⠠'
NUMBER_INDICATOR = dots_to_braille([3, 4, 5, 6])  # '⠼'
LETTER_INDICATOR = dots_to_braille([5, 6])  # '⠰'

# Basic Alphabet (Letters a-z)
LETTERS_TO_BRAILLE = {
    'a': dots_to_braille([1]),
    'b': dots_to_braille([1, 2]),
    'c': dots_to_braille([1, 4]),
    'd': dots_to_braille([1, 4, 5]),
    'e': dots_to_braille([1, 5]),
    'f': dots_to_braille([1, 2, 4]),
    'g': dots_to_braille([1, 2, 4, 5]),
    'h': dots_to_braille([1, 2, 5]),
    'i': dots_to_braille([2, 4]),
    'j': dots_to_braille([2, 4, 5]),
    'k': dots_to_braille([1, 3]),
    'l': dots_to_braille([1, 2, 3]),
    'm': dots_to_braille([1, 3, 4]),
    'n': dots_to_braille([1, 3, 4, 5]),
    'o': dots_to_braille([1, 3, 5]),
    'p': dots_to_braille([1, 2, 3, 4]),
    'q': dots_to_braille([1, 2, 3, 4, 5]),
    'r': dots_to_braille([1, 2, 3, 5]),
    's': dots_to_braille([2, 3, 4]),
    't': dots_to_braille([2, 3, 4, 5]),
    'u': dots_to_braille([1, 3, 6]),
    'v': dots_to_braille([1, 2, 3, 6]),
    'w': dots_to_braille([2, 4, 5, 6]),
    'x': dots_to_braille([1, 3, 4, 6]),
    'y': dots_to_braille([1, 3, 4, 5, 6]),
    'z': dots_to_braille([1, 3, 5, 6]),
}

BRAILLE_TO_LETTERS = {v: k for k, v in LETTERS_TO_BRAILLE.items()}

# Number mappings (Digits 1-9, 0 correspond to a-j)
DIGIT_LETTER_MAP = {
    '1': 'a', '2': 'b', '3': 'c', '4': 'd', '5': 'e',
    '6': 'f', '7': 'g', '8': 'h', '9': 'i', '0': 'j'
}
LETTER_DIGIT_MAP = {v: k for k, v in DIGIT_LETTER_MAP.items()}

# Punctuation marks (Grade 1 / UEB)
PUNCTUATION_TO_BRAILLE = {
    '.': dots_to_braille([2, 5, 6]),   # '⠲'
    ',': dots_to_braille([2]),         # '⠂'
    ';': dots_to_braille([2, 3]),      # '⠆'
    ':': dots_to_braille([2, 5]),      # '⠒'
    '!': dots_to_braille([2, 3, 5]),   # '⠖'
    '?': dots_to_braille([2, 3, 6]),   # '⠦'
    '\'': dots_to_braille([3]),        # '⠄'
    '-': dots_to_braille([3, 6]),      # '⠤'
    '"': dots_to_braille([2, 3, 5, 6]),# '⠶'
    '“': dots_to_braille([2, 3, 6]),   # '⠦' (open quote)
    '”': dots_to_braille([3, 5, 6]),   # '⠴' (close quote)
    '(': dots_to_braille([2, 3, 5, 6]),# '⠶'
    ')': dots_to_braille([2, 3, 5, 6]),# '⠶'
    '/': dots_to_braille([3, 4]),      # '⠌'
    '@': dots_to_braille([4]),         # '⠈'
    '&': dots_to_braille([1, 2, 3, 4, 6]), # '⠯'
    '*': dots_to_braille([3, 5]),      # '⠔'
    '#': dots_to_braille([3, 4, 5, 6]),# '⠼'
}

BRAILLE_TO_PUNCTUATION = {
    dots_to_braille([2, 5, 6]): '.',
    dots_to_braille([2]): ',',
    dots_to_braille([2, 3]): ';',
    dots_to_braille([2, 5]): ':',
    dots_to_braille([2, 3, 5]): '!',
    dots_to_braille([2, 3, 6]): '?',
    dots_to_braille([3]): '\'',
    dots_to_braille([3, 6]): '-',
    dots_to_braille([3, 4]): '/',
    dots_to_braille([4]): '@',
}

# Grade 2: Alphabetic Wordsigns (Whole words standing alone)
ALPHABETIC_WORDSIGNS = {
    'but': 'b',
    'can': 'c',
    'do': 'd',
    'every': 'e',
    'from': 'f',
    'go': 'g',
    'have': 'h',
    'just': 'j',
    'knowledge': 'k',
    'like': 'l',
    'more': 'm',
    'not': 'n',
    'people': 'p',
    'quite': 'q',
    'rather': 'r',
    'so': 's',
    'that': 't',
    'us': 'u',
    'very': 'v',
    'will': 'w',
    'it': 'x',
    'you': 'y',
    'as': 'z',
}
WORDSIGNS_REVERSE = {v: k for k, v in ALPHABETIC_WORDSIGNS.items()}

# Grade 2: Strong Wordsigns (Whole words or standalone)
STRONG_WORDSIGNS = {
    'and': dots_to_braille([1, 2, 3, 4, 6]),  # '⠯'
    'for': dots_to_braille([1, 2, 3, 4, 5, 6]),# '⠿'
    'of': dots_to_braille([1, 2, 3, 5, 6]),   # '⠷'
    'the': dots_to_braille([2, 3, 4, 6]),      # '⠮'
    'with': dots_to_braille([2, 3, 4, 5, 6]),  # '⠾'
}
STRONG_WORDSIGNS_REVERSE = {v: k for k, v in STRONG_WORDSIGNS.items()}

# Grade 2: Strong Group Signs (Substrings within words)
GROUP_SIGNS = {
    'ch': dots_to_braille([1, 6]),          # '⠡'
    'gh': dots_to_braille([1, 2, 6]),       # '⠣'
    'sh': dots_to_braille([1, 4, 6]),       # '⠩'
    'th': dots_to_braille([1, 4, 5, 6]),    # '⠹'
    'wh': dots_to_braille([1, 5, 6]),       # '⠱'
    'ed': dots_to_braille([1, 2, 4, 6]),    # '⠫'
    'er': dots_to_braille([1, 2, 4, 5, 6]), # '⠻'
    'ou': dots_to_braille([1, 2, 5, 6]),    # '⠳'
    'ow': dots_to_braille([2, 4, 6]),       # '⠪'
    'st': dots_to_braille([3, 4]),          # '⠌'
    'ar': dots_to_braille([3, 4, 5]),       # '⠜'
    'ing': dots_to_braille([3, 4, 6]),      # '⠬'
    'in': dots_to_braille([3, 5]),          # '⠔'
    'en': dots_to_braille([2, 6]),          # '⠢'
}
GROUP_SIGNS_REVERSE = {v: k for k, v in GROUP_SIGNS.items()}

# Common Shortforms in UEB
SHORTFORMS = {
    'about': 'ab',
    'above': 'abv',
    'according': 'ac',
    'across': 'acr',
    'after': 'af',
    'afternoon': 'afn',
    'afterward': 'afw',
    'again': 'agn',
    'against': 'agst',
    'almost': 'alm',
    'already': 'alr',
    'altogether': 'alt',
    'always': 'alw',
    'blind': 'bl',
    'braille': 'brl',
    'could': 'cd',
    'declare': 'dcl',
    'declaring': 'dclg',
    'deceive': 'dcv',
    'deceiving': 'dcvg',
    'either': 'ei',
    'friend': 'fr',
    'good': 'gd',
    'great': 'grt',
    'him': 'hm',
    'himself': 'hmf',
    'immediate': 'imm',
    'letter': 'lr',
    'little': 'll',
    'myself': 'myf',
    'necessary': 'nec',
    'neither': 'necb',
    'paid': 'pd',
    'perhaps': 'perh',
    'quick': 'qk',
    'receive': 'rcv',
    'receiving': 'rcvg',
    'rejoice': 'rjc',
    'said': 'sd',
    'should': 'shd',
    'today': 'td',
    'tomorrow': 'tm',
    'tonight': 'tn',
    'would': 'wd',
    'your': 'yr',
    'yourself': 'yrf',
}
SHORTFORMS_REVERSE = {v: k for k, v in SHORTFORMS.items()}

# North American Braille ASCII Table (maps ASCII 0x20..0x5F to Unicode 0x2800..0x283F)
BRAILLE_ASCII_TABLE = [
    0x2800, 0x282E, 0x2810, 0x283C, 0x282B, 0x2829, 0x282F, 0x2804,
    0x2837, 0x283E, 0x2821, 0x282C, 0x2820, 0x2824, 0x2828, 0x280C,
    0x2834, 0x2802, 0x2806, 0x2812, 0x2832, 0x2822, 0x2816, 0x2826,
    0x2836, 0x2814, 0x2831, 0x2830, 0x2823, 0x283F, 0x281C, 0x2839,
    0x2808, 0x2801, 0x2803, 0x2809, 0x2819, 0x2811, 0x280B, 0x281B,
    0x2813, 0x280A, 0x281A, 0x2805, 0x2807, 0x280D, 0x281D, 0x2815,
    0x280F, 0x281F, 0x2817, 0x280E, 0x281E, 0x2825, 0x2827, 0x283A,
    0x282D, 0x283D, 0x2835, 0x282A, 0x2833, 0x283B, 0x2818, 0x2838,
]

ASCII_TO_UNICODE_MAP = {chr(0x20 + i): chr(code) for i, code in enumerate(BRAILLE_ASCII_TABLE)}
# Map lowercase letters to same braille cells
for i in range(26):
    ASCII_TO_UNICODE_MAP[chr(ord('a') + i)] = chr(BRAILLE_ASCII_TABLE[ord('A') - 0x20 + i])

UNICODE_TO_ASCII_MAP = {chr(code): chr(0x20 + i) for i, code in enumerate(BRAILLE_ASCII_TABLE)}


def ascii_braille_to_unicode(text: str) -> str:
    """Convert North American ASCII Braille (e.g. from .brf files) to Unicode Braille characters."""
    result = []
    for ch in text:
        if ch in ASCII_TO_UNICODE_MAP:
            result.append(ASCII_TO_UNICODE_MAP[ch])
        else:
            result.append(ch)
    return "".join(result)


def unicode_to_ascii_braille(braille: str) -> str:
    """Convert Unicode Braille characters to North American ASCII Braille (for .brf file export)."""
    result = []
    for ch in braille:
        if ch in UNICODE_TO_ASCII_MAP:
            result.append(UNICODE_TO_ASCII_MAP[ch])
        elif ch.isspace() or ch == BRAILLE_BLANK:
            result.append(' ' if ch == BRAILLE_BLANK else ch)
        else:
            result.append(ch)
    return "".join(result)

