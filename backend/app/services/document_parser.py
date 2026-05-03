import logging
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)


def parse_document(file_path: "str | Path") -> str:
    path = Path(file_path)
    ext = path.suffix.lower()

    parsers = {
        ".docx": _parse_docx,
        ".doc": _parse_docx,
        ".pdf": _parse_pdf,
        ".pptx": _parse_pptx,
        ".ppt": _parse_pptx,
        ".xlsx": _parse_excel,
        ".xls": _parse_excel,
    }

    parser = parsers.get(ext)
    if parser is None:
        raise ValueError(f"Unsupported file format: {ext}")

    return parser(path).strip()


def _parse_docx(path: Path) -> str:
    try:
        from docx import Document
    except ImportError as exc:
        raise RuntimeError("python-docx не установлен: pip install python-docx") from exc

    doc = Document(str(path))
    paragraphs = []
    for para in doc.paragraphs:
        if para.text.strip():
            paragraphs.append(para.text.strip())

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                paragraphs.append(" | ".join(cells))

    return "\n".join(paragraphs)


def _parse_pdf(path: Path) -> str:
    try:
        import pdfplumber
    except ImportError as exc:
        raise RuntimeError("pdfplumber не установлен: pip install pdfplumber") from exc

    pages = []
    with pdfplumber.open(str(path)) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                pages.append(text)

            for table in page.extract_tables() or []:
                for row in table:
                    cells = [str(c).strip() for c in row if c]
                    if cells:
                        pages.append(" | ".join(cells))

    return "\n\n".join(pages)


def _parse_pptx(path: Path) -> str:
    try:
        from pptx import Presentation
    except ImportError as exc:
        raise RuntimeError("python-pptx не установлен: pip install python-pptx") from exc

    prs = Presentation(str(path))
    slides_text = []
    for i, slide in enumerate(prs.slides, start=1):
        parts = [f"--- Слайд {i} ---"]
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                parts.append(shape.text.strip())
        if len(parts) > 1:
            slides_text.append("\n".join(parts))

    return "\n\n".join(slides_text)


def _parse_excel(path: Path) -> str:
    try:
        import openpyxl
    except ImportError as exc:
        raise RuntimeError("openpyxl не установлен: pip install openpyxl") from exc

    wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
    sheets_text = []
    for sheet in wb.worksheets:
        rows = [f"=== Лист: {sheet.title} ==="]
        for row in sheet.iter_rows(values_only=True):
            cells = [str(c).strip() for c in row if c is not None and str(c).strip()]
            if cells:
                rows.append(" | ".join(cells))
        if len(rows) > 1:
            sheets_text.append("\n".join(rows))

    wb.close()
    return "\n\n".join(sheets_text)
