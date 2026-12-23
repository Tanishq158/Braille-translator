"""
Pydantic schemas for the Braille Translator API.
"""

from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field


class TranslationRequest(BaseModel):
    text: str = Field(..., description="English text to translate into Braille")
    grade: int = Field(default=1, ge=1, le=2, description="Braille grade (1 for uncontracted, 2 for contracted)")


class ReverseTranslationRequest(BaseModel):
    braille: str = Field(..., description="Braille Unicode characters to translate into English text")
    grade: int = Field(default=1, ge=1, le=2, description="Braille grade (1 for uncontracted, 2 for contracted)")


class DotsToBrailleRequest(BaseModel):
    dots: List[int] = Field(..., description="List of raised dot numbers (1 to 6)")


class CellDetail(BaseModel):
    char: str
    unicode: str
    dots: List[int]
    dot_mask: int
    description: str
    is_space: bool


class TranslationResponse(BaseModel):
    original: str
    translated: str
    grade: int
    cells: List[CellDetail]
    cell_count: int
    dot_count: int


class ReverseTranslationResponse(BaseModel):
    original: str
    translated: str
    grade: int
    cells: List[CellDetail]
    cell_count: int = 0
    dot_count: int = 0


class DotsToBrailleResponse(BaseModel):
    braille: str
    dots: List[int]
    unicode: str
    description: str


class QuizQuestion(BaseModel):
    id: int
    type: str  # 'braille_to_char', 'char_to_dots', 'contraction'
    prompt: str
    braille: Optional[str] = None
    dots: Optional[List[int]] = None
    options: List[str]
    correct_answer: str
    explanation: str


class FileTranslationResponse(BaseModel):

    filename: str
    file_size_bytes: int
    line_count: int
    char_count: int
    detected_direction: str
    grade: int
    original_preview: str
    translated_content: str
    cell_count: int
    dot_count: int

