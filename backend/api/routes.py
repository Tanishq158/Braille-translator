"""
API router for Braille Translation and Educational services.
"""

import random
from typing import Optional
from fastapi import APIRouter, HTTPException, File, UploadFile, Form
from backend.core.translator import BrailleTranslator
from backend.core.braille_constants import (
    dots_to_braille,
    braille_to_dots,
    LETTERS_TO_BRAILLE,
    BRAILLE_TO_LETTERS,
    STRONG_WORDSIGNS,
    GROUP_SIGNS,
    SHORTFORMS,
)
from backend.api.schemas import (
    TranslationRequest,
    TranslationResponse,
    ReverseTranslationRequest,
    ReverseTranslationResponse,
    DotsToBrailleRequest,
    DotsToBrailleResponse,
    CellDetail,
    QuizQuestion,
    FileTranslationResponse,
)

router = APIRouter(prefix="/api", tags=["Braille Services"])



@router.get("/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "app": "Braille Educational & Accessibility Suite", "version": "1.0.0"}


@router.post("/translate", response_model=TranslationResponse)
async def translate_text(req: TranslationRequest):
    """
    Translate English text into Braille (Grade 1 or Grade 2).
    Includes dot inspections and statistics.
    """
    try:
        translated = BrailleTranslator.translate_to_braille(req.text, grade=req.grade)
        cells_raw = BrailleTranslator.inspect_braille(translated)

        cell_details = [
            CellDetail(
                char=c["char"],
                unicode=c["unicode"],
                dots=c["dots"],
                dot_mask=c["dot_mask"],
                description=c["description"],
                is_space=c["is_space"],
            )
            for c in cells_raw
        ]

        total_dots = sum(len(c.dots) for c in cell_details)
        non_space_cells = sum(1 for c in cell_details if not c.is_space)

        return TranslationResponse(
            original=req.text,
            translated=translated,
            grade=req.grade,
            cells=cell_details,
            cell_count=non_space_cells,
            dot_count=total_dots,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Translation error: {str(e)}")


@router.post("/reverse", response_model=ReverseTranslationResponse)
async def reverse_translate(req: ReverseTranslationRequest):
    """
    Translate Braille characters back into plain English text.
    """
    try:
        translated = BrailleTranslator.translate_to_text(req.braille, grade=req.grade)
        cells_raw = BrailleTranslator.inspect_braille(req.braille)

        cell_details = [
            CellDetail(
                char=c["char"],
                unicode=c["unicode"],
                dots=c["dots"],
                dot_mask=c["dot_mask"],
                description=c["description"],
                is_space=c["is_space"],
            )
            for c in cells_raw
        ]

        total_dots = sum(len(c.dots) for c in cell_details)
        non_space_cells = sum(1 for c in cell_details if not c.is_space)

        return ReverseTranslationResponse(
            original=req.braille,
            translated=translated,
            grade=req.grade,
            cells=cell_details,
            cell_count=non_space_cells,
            dot_count=total_dots,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reverse translation error: {str(e)}")


@router.post("/upload-file", response_model=FileTranslationResponse)
async def upload_and_translate_file(
    file: UploadFile = File(...),
    grade: int = Form(1),
    direction: Optional[str] = Form(None),
):
    """
    Upload a text or Braille document (.txt, .brf, .md), auto-detect format and language,
    translate in either direction (Braille <-> English), and return full translation & metrics.
    """
    try:
        raw_bytes = await file.read()
        file_size = len(raw_bytes)
        if file_size > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="File too large (limit 5MB).")

        # Decode content with encoding fallback
        content = ""
        for encoding in ["utf-8", "utf-8-sig", "latin-1", "cp1252"]:
            try:
                content = raw_bytes.decode(encoding)
                break
            except UnicodeDecodeError:
                continue

        if not content and raw_bytes:
            content = raw_bytes.decode("utf-8", errors="replace")

        # Determine translation direction
        if direction in ["braille-to-text", "text-to-braille"]:
            detected_dir = direction
        else:
            detected_dir = BrailleTranslator.auto_detect_direction(content, file.filename or "")

        # Perform translation
        if detected_dir == "braille-to-text":
            translated = BrailleTranslator.translate_to_text(content, grade=grade)
            cells = BrailleTranslator.inspect_braille(content)
        else:
            translated = BrailleTranslator.translate_to_braille(content, grade=grade)
            cells = BrailleTranslator.inspect_braille(translated)

        total_dots = sum(len(c["dots"]) for c in cells)
        cell_count = sum(1 for c in cells if not c["is_space"])
        lines = content.splitlines()

        preview_limit = 1200
        preview = content if len(content) <= preview_limit else content[:preview_limit] + f"\n... [Truncated preview, full file length: {len(content)} chars]"

        return FileTranslationResponse(
            filename=file.filename or "uploaded_document.txt",
            file_size_bytes=file_size,
            line_count=len(lines),
            char_count=len(content),
            detected_direction=detected_dir,
            grade=grade,
            original_preview=preview,
            translated_content=translated,
            cell_count=cell_count,
            dot_count=total_dots,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"File processing error: {str(e)}")



@router.post("/dots-to-braille", response_model=DotsToBrailleResponse)
async def convert_dots(req: DotsToBrailleRequest):
    """
    Convert a list of active dot indices (1-6) into a Braille character.
    Used by the virtual Perkins Brailler.
    """
    try:
        char = dots_to_braille(req.dots)
        code = ord(char)
        inspection = BrailleTranslator.inspect_braille(char)
        desc = inspection[0]["description"] if inspection else "Custom Braille Cell"

        return DotsToBrailleResponse(
            braille=char,
            dots=req.dots,
            unicode=f"U+{code:04X}",
            description=desc,
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid dots: {str(e)}")


@router.get("/chart")
async def get_reference_chart():
    """
    Fetch the complete interactive educational Braille reference chart.
    """
    return BrailleTranslator.get_reference_chart()


@router.get("/quiz", response_model=list[QuizQuestion])
async def get_quiz(count: int = 8):
    """
    Generate randomized quiz / flashcard questions for Braille learning.
    """
    questions = []
    alphabet = list("abcdefghijklmnopqrstuvwxyz")
    qid = 1

    # 1. Braille to English letter questions
    sample_letters = random.sample(alphabet, min(3, count))
    for letter in sample_letters:
        b_char = LETTERS_TO_BRAILLE[letter]
        dots = braille_to_dots(b_char)
        # 3 wrong distractors
        wrong = random.sample([c for c in alphabet if c != letter], 3)
        options = [letter.upper()] + [w.upper() for w in wrong]
        random.shuffle(options)

        questions.append(QuizQuestion(
            id=qid,
            type="braille_to_char",
            prompt=f"Which English letter does this Braille cell represent?",
            braille=b_char,
            dots=dots,
            options=options,
            correct_answer=letter.upper(),
            explanation=f"The cell '{b_char}' has dots {','.join(map(str, dots))}, representing the letter '{letter.upper()}'.",
        ))
        qid += 1

    # 2. English letter to Braille dots questions
    sample_letters2 = random.sample([c for c in alphabet if c not in sample_letters], min(3, count))
    for letter in sample_letters2:
        b_char = LETTERS_TO_BRAILLE[letter]
        correct_dots_str = f"Dots {', '.join(map(str, braille_to_dots(b_char)))}"

        # Distractor dot configurations
        distractors = []
        for _ in range(3):
            random_count = random.randint(1, 4)
            d_dots = sorted(random.sample([1, 2, 3, 4, 5, 6], random_count))
            d_str = f"Dots {', '.join(map(str, d_dots))}"
            if d_str != correct_dots_str and d_str not in distractors:
                distractors.append(d_str)

        while len(distractors) < 3:
            distractors.append(f"Dots {random.randint(1, 6)}")

        options = [correct_dots_str] + distractors[:3]
        random.shuffle(options)

        questions.append(QuizQuestion(
            id=qid,
            type="char_to_dots",
            prompt=f"Which raised dots form the letter '{letter.upper()}'?",
            braille=b_char,
            dots=braille_to_dots(b_char),
            options=options,
            correct_answer=correct_dots_str,
            explanation=f"The letter '{letter.upper()}' in standard Braille uses {correct_dots_str}.",
        ))
        qid += 1

    # 3. Contraction / Wordsign questions
    words = list(STRONG_WORDSIGNS.keys()) + ["you", "can", "people", "knowledge", "braille"]
    sample_words = random.sample(words, min(2, count))
    for word in sample_words:
        b_char = BrailleTranslator.translate_to_braille(word, grade=2)
        wrong_words = random.sample([w for w in words if w != word], 3)
        options = [word] + wrong_words
        random.shuffle(options)

        questions.append(QuizQuestion(
            id=qid,
            type="contraction",
            prompt=f"Which word does this Grade 2 UEB contraction represent?",
            braille=b_char,
            dots=braille_to_dots(b_char[-1]) if b_char else [],
            options=options,
            correct_answer=word,
            explanation=f"In Grade 2 contracted Braille, '{b_char}' is the contraction for the word '{word}'.",
        ))
        qid += 1

    random.shuffle(questions)
    return questions[:count]
