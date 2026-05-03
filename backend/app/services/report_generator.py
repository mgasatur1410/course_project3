import io
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple



def _get_summary(result_json: Optional[Dict[str, Any]]) -> str:
    if not result_json:
        return "Нет данных"
    return result_json.get("summary") or "Нет данных"


def _get_problems(result_json: Optional[Dict[str, Any]]) -> List[str]:
    if not result_json:
        return []
    issues = result_json.get("issues_and_recommendations") or {}
    if isinstance(issues, dict):
        return issues.get("problems") or []
    return []


def _get_recommendations(result_json: Optional[Dict[str, Any]]) -> List[str]:
    if not result_json:
        return []
    issues = result_json.get("issues_and_recommendations") or {}
    if isinstance(issues, dict):
        return issues.get("recommendations") or []
    return []


def _get_themes(result_json: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    if not result_json:
        return []
    return result_json.get("thematic_codes") or []


def _get_sentiment(result_json: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not result_json:
        return {}
    s = result_json.get("sentiment")
    if isinstance(s, dict):
        return s
    return {}


def _get_declaration_metrics(result_json: Optional[Dict[str, Any]]) -> Dict[str, List[str]]:
    if not result_json:
        return {}
    out: Dict[str, List[str]] = {}
    for key in ("goals", "competencies", "compliance_issues", "recommendations"):
        val = result_json.get(key)
        if isinstance(val, list):
            out[key] = val
    return out


_ROLE_LABELS = {
    "ИНТЕРВЬЮЕР": "Интервьюер",
    "РЕСПОНДЕНТ": "Респондент",
    "interviewer": "Интервьюер",
    "respondent": "Респондент",
}

_SENTIMENT_LABELS = {
    "positive": "Позитивный",
    "negative": "Негативный",
    "neutral": "Нейтральный",
}


def _stage_result(results, stage_value: str) -> Optional[Any]:
    for r in results:
        if r.stage.value == stage_value:
            return r
    return None



def _docx_sentiment_section(doc, heading2_fn, sentiment: Dict[str, Any]):
    from docx.shared import Pt

    entries = [
        (role, data)
        for role, data in sentiment.items()
        if isinstance(data, dict) and "sentiment" in data
        and (data.get("positive_aspects") or data.get("negative_aspects"))
    ]
    if not entries:
        return

    heading2_fn("Анализ тональности")

    for role, data in entries:
        label = _ROLE_LABELS.get(role, role)
        sent_label = _SENTIMENT_LABELS.get(data.get("sentiment", ""), data.get("sentiment", ""))
        pos = data.get("positive_aspects") or []
        neg = data.get("negative_aspects") or []

        p = doc.add_paragraph()
        run = p.add_run(f"{label} — {sent_label}.")
        run.bold = True
        run.font.name = "Times New Roman"
        run.font.size = Pt(11)

        if pos:
            pp = doc.add_paragraph()
            r = pp.add_run("Положительные аспекты: ")
            r.bold = True
            r.font.name = "Times New Roman"
            r.font.size = Pt(11)
            r2 = pp.add_run("; ".join(pos) + ".")
            r2.font.name = "Times New Roman"
            r2.font.size = Pt(11)

        if neg:
            pp = doc.add_paragraph()
            r = pp.add_run("Отрицательные аспекты: ")
            r.bold = True
            r.font.name = "Times New Roman"
            r.font.size = Pt(11)
            r2 = pp.add_run("; ".join(neg) + ".")
            r2.font.name = "Times New Roman"
            r2.font.size = Pt(11)

    doc.add_paragraph()


def _docx_declaration_metrics(doc, heading2_fn, rj: Dict[str, Any]):
    metrics = _get_declaration_metrics(rj)
    if not metrics:
        return

    from docx.shared import Pt
    from docx.enum.table import WD_TABLE_ALIGNMENT

    heading2_fn("Сводка по документу")

    table = doc.add_table(rows=1, cols=2)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(["Категория", "Количество"]):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            for run in p.runs:
                run.bold = True
                run.font.size = Pt(10)
                run.font.name = "Times New Roman"

    labels = {
        "goals": "Цели программы",
        "competencies": "Компетенции",
        "compliance_issues": "Несоответствия",
        "recommendations": "Рекомендации",
    }
    for key, label in labels.items():
        items = metrics.get(key, [])
        if not items:
            continue
        row = table.add_row()
        row.cells[0].text = label
        row.cells[1].text = str(len(items))
        for cell in row.cells:
            for p in cell.paragraphs:
                for run in p.runs:
                    run.font.size = Pt(10)
                    run.font.name = "Times New Roman"

    doc.add_paragraph()


def _docx_themes_with_quotes(doc, heading2_fn, themes: List[Dict[str, Any]]):
    if not themes:
        return

    from docx.shared import Pt, Inches, RGBColor

    heading2_fn("Тематическое кодирование")

    for t in themes:
        name = t.get("theme", "")
        desc = t.get("description", "")
        quotes = t.get("quotes") or []

        theme_par = doc.add_paragraph()
        theme_run = theme_par.add_run(f"{name}")
        theme_run.bold = True
        theme_run.font.name = "Times New Roman"

        count_run = theme_par.add_run(f" ({len(quotes)} цит.)")
        count_run.font.name = "Times New Roman"
        count_run.font.size = Pt(10)
        count_run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

        if desc:
            sep = theme_par.add_run(f" — {desc}")
            sep.font.name = "Times New Roman"

        for quote in quotes:
            q_par = doc.add_paragraph()
            q_par.paragraph_format.left_indent = Inches(0.4)
            q_run = q_par.add_run(f"\u00ab{quote}\u00bb")
            q_run.italic = True
            q_run.font.name = "Times New Roman"
            q_run.font.color.rgb = RGBColor(0x4B, 0x55, 0x63)



def _docx_render_stage(doc, heading1_fn, heading2_fn, para_fn, bullet_fn, rj, stage_value):
    para_fn(_get_summary(rj))

    sentiment = _get_sentiment(rj)
    if sentiment:
        _docx_sentiment_section(doc, heading2_fn, sentiment)

    themes = _get_themes(rj)
    if themes:
        _docx_themes_with_quotes(doc, heading2_fn, themes)

    if stage_value == "declaration":
        _docx_declaration_metrics(doc, heading2_fn, rj)

    problems = _get_problems(rj)
    if problems:
        heading2_fn("Выявленные проблемы")
        for p in problems:
            bullet_fn(p)
    recs = _get_recommendations(rj)
    if recs:
        heading2_fn("Рекомендации")
        for r in recs:
            bullet_fn(r)

    if stage_value == "declaration":
        goals = rj.get("goals") or []
        if goals:
            heading2_fn("Цели программы")
            for g in goals:
                bullet_fn(g)
        competencies = rj.get("competencies") or []
        if competencies:
            heading2_fn("Компетенции")
            for c in competencies:
                bullet_fn(c)
        compliance = rj.get("compliance_issues") or []
        if compliance:
            heading2_fn("Несоответствия")
            for c in compliance:
                bullet_fn(c)



def _docx_add_markdown_text(doc, text: str):
    import re
    from docx.shared import Pt

    def _capitalize(s: str) -> str:
        s = s.rstrip(":")
        m = re.match(r'^(\d+\.\s*)([а-яёa-z])', s)
        if m:
            return s[:m.start(2)] + s[m.start(2)].upper() + s[m.end(2):]
        if s and s[0].islower():
            return s[0].upper() + s[1:]
        return s

    def _add_run(para, txt: str, bold: bool = False):
        r = para.add_run(txt)
        r.bold = bold
        r.font.name = "Times New Roman"
        r.font.size = Pt(12)

    def _add_inline(para, line: str):
        parts = re.split(r'(\*\*[^*]+\*\*)', line)
        for part in parts:
            bold_m = re.match(r'^\*\*(.+)\*\*$', part)
            if bold_m:
                _add_run(para, bold_m.group(1), bold=True)
            else:
                _add_run(para, part)

    paragraphs = re.split(r'\n{2,}', text.strip())
    for block in paragraphs:
        block = block.strip()
        if not block:
            continue
        lines = [l for l in block.split("\n") if l.strip()]

        if len(lines) == 1:
            bold_m = re.match(r'^\*\*(.+?)\*\*:?$', lines[0].strip())
            if bold_m:
                content = _capitalize(bold_m.group(1))
                p = doc.add_paragraph()
                r = p.add_run(content)
                r.bold = True
                r.font.name = "Times New Roman"
                r.font.size = Pt(12)
                continue

        if all(re.match(r'^[*\-] ', l.strip()) for l in lines):
            for l in lines:
                item = re.sub(r'^[*\-] ', '', l.strip())
                item = re.sub(r'\*\*(.+?)\*\*', r'\1', item)
                p = doc.add_paragraph(style="List Bullet")
                _add_run(p, item)
            continue

        p = doc.add_paragraph()
        _add_inline(p, block.replace("\n", " "))



def build_docx(project: Any, analysis_results: List[Any]) -> bytes:
    try:
        from docx import Document
        from docx.shared import Pt, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
    except ImportError as exc:
        raise RuntimeError("python-docx не установлен: pip install python-docx") from exc

    doc = Document()

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Times New Roman"
    normal_style.font.size = Pt(12)

    def heading1(text: str):
        p = doc.add_heading(text, level=1)
        if p.runs:
            p.runs[0].font.name = "Times New Roman"

    def heading2(text: str):
        p = doc.add_heading(text, level=2)
        if p.runs:
            p.runs[0].font.name = "Times New Roman"

    def para(text: str, bold: bool = False):
        p = doc.add_paragraph(text or " ")
        if p.runs:
            p.runs[0].bold = bold
            p.runs[0].font.name = "Times New Roman"
        return p

    def bullet(text: str):
        doc.add_paragraph(text, style="List Bullet")

    title_par = doc.add_paragraph()
    title_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title_par.add_run("Отчёт об экспертизе образовательной программы")
    run.bold = True
    run.font.size = Pt(16)
    run.font.name = "Times New Roman"

    doc.add_paragraph()
    name_par = doc.add_paragraph()
    name_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = name_par.add_run(project.name)
    r.bold = True
    r.font.size = Pt(14)
    r.font.name = "Times New Roman"

    date_par = doc.add_paragraph()
    date_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    date_par.add_run(f"Дата формирования: {datetime.now().strftime('%d.%m.%Y')}")

    doc.add_page_break()

    heading1("Этап 1. Декларация — Анализ документов образовательной программы")
    decl = _stage_result(analysis_results, "declaration")
    if decl and decl.result_json:
        _docx_render_stage(doc, heading1, heading2, para, bullet, decl.result_json, "declaration")
    else:
        para("Анализ документов ещё не проведён.")

    doc.add_page_break()

    heading1("Этап 2. Взгляд — Интервью с преподавателями")
    view = _stage_result(analysis_results, "view")
    if view and view.result_json:
        _docx_render_stage(doc, heading1, heading2, para, bullet, view.result_json, "view")
    else:
        para("Анализ интервью с преподавателями ещё не проведён.")

    doc.add_page_break()

    heading1("Этап 3. Реальность — Интервью со студентами")
    reality = _stage_result(analysis_results, "reality")
    if reality and reality.result_json:
        _docx_render_stage(doc, heading1, heading2, para, bullet, reality.result_json, "reality")
    else:
        para("Анализ интервью со студентами ещё не проведён.")

    doc.add_page_break()

    heading1("Итоговое экспертное заключение")
    conclusion = _stage_result(analysis_results, "conclusion")
    if conclusion and conclusion.conclusion_text:
        _docx_add_markdown_text(doc, conclusion.conclusion_text)
    else:
        para("Итоговое заключение ещё не сформировано.")

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()



_STAGE_LABELS = {
    "declaration": "Декларация — Анализ документов образовательной программы",
    "view":        "Взгляд — Интервью с преподавателями",
    "reality":     "Реальность — Интервью со студентами",
    "conclusion":  "Итоговое экспертное заключение",
}


def build_stage_docx(project: Any, result: Any) -> bytes:
    try:
        from docx import Document
        from docx.shared import Pt, Inches, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
    except ImportError as exc:
        raise RuntimeError("python-docx не установлен: pip install python-docx") from exc

    doc = Document()
    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Times New Roman"
    normal_style.font.size = Pt(12)

    def heading1(text: str):
        p = doc.add_heading(text, level=1)
        if p.runs:
            p.runs[0].font.name = "Times New Roman"

    def heading2(text: str):
        p = doc.add_heading(text, level=2)
        if p.runs:
            p.runs[0].font.name = "Times New Roman"

    def para(text: str, bold: bool = False, italic: bool = False):
        p = doc.add_paragraph(text or " ")
        if p.runs:
            run = p.runs[0]
            run.bold = bold
            run.italic = italic
            run.font.name = "Times New Roman"
        return p

    def bullet(text: str):
        doc.add_paragraph(text, style="List Bullet")

    stage_value = result.stage.value if hasattr(result.stage, "value") else str(result.stage)
    stage_label = _STAGE_LABELS.get(stage_value, stage_value)

    title_par = doc.add_paragraph()
    title_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title_par.add_run(f"Отчёт по этапу «{stage_label}»")
    run.bold = True
    run.font.size = Pt(16)
    run.font.name = "Times New Roman"

    name_par = doc.add_paragraph()
    name_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = name_par.add_run(project.name)
    r.bold = True
    r.font.size = Pt(13)
    r.font.name = "Times New Roman"

    date_par = doc.add_paragraph()
    date_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    date_par.add_run(f"Дата формирования: {datetime.now().strftime('%d.%m.%Y')}")

    doc.add_paragraph()

    rj = result.result_json or {}

    if stage_value == "conclusion":
        heading1("Итоговое экспертное заключение")
        if result.conclusion_text:
            _docx_add_markdown_text(doc, result.conclusion_text)
        else:
            para("Итоговое заключение ещё не сформировано.")
    else:
        heading1(stage_label)

        summary = rj.get("summary") or result.conclusion_text or ""
        if summary:
            heading2("Резюме")
            para(summary)

        sentiment = _get_sentiment(rj)
        if sentiment:
            _docx_sentiment_section(doc, heading2, sentiment)

        themes = rj.get("thematic_codes") or []
        if themes:
            _docx_themes_with_quotes(doc, heading2, themes)

        if stage_value == "declaration":
            _docx_declaration_metrics(doc, heading2, rj)

        issues = rj.get("issues_and_recommendations") or {}
        problems = issues.get("problems") or [] if isinstance(issues, dict) else []
        recs = issues.get("recommendations") or [] if isinstance(issues, dict) else []

        if problems:
            heading2("Выявленные проблемы")
            for p in problems:
                bullet(p)

        if recs:
            heading2("Рекомендации")
            for r in recs:
                bullet(r)

        if stage_value == "declaration":
            goals = rj.get("goals") or []
            if goals:
                heading2("Цели программы")
                for g in goals:
                    bullet(g)

            competencies = rj.get("competencies") or []
            if competencies:
                heading2("Компетенции")
                for c in competencies:
                    bullet(c)

            compliance = rj.get("compliance_issues") or []
            if compliance:
                heading2("Несоответствия")
                for c in compliance:
                    bullet(c)

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()



def _pdf_sentiment_section(pdf, _font, add_h2, add_para, add_bullet, sentiment: Dict[str, Any]):
    entries = []
    for role, data in sentiment.items():
        if not isinstance(data, dict) or "sentiment" not in data:
            continue
        entries.append((role, data))
    if not entries:
        return

    add_h2("Анализ тональности")

    col_widths = [35, 30, 20, 40, 40]  # mm
    headers = ["Роль", "Тональность", "Оценка", "Позит.", "Негат."]
    pdf.set_font(_font, style="B", size=10)
    for i, h in enumerate(headers):
        pdf.cell(col_widths[i], 8, h, border=1, align="C")
    pdf.ln()

    pdf.set_font(_font, size=10)
    for role, data in entries:
        label = _ROLE_LABELS.get(role, role)
        sent_label = _SENTIMENT_LABELS.get(data.get("sentiment", ""), data.get("sentiment", ""))
        score = data.get("score", 0)
        pos_count = str(len(data.get("positive_aspects") or []))
        neg_count = str(len(data.get("negative_aspects") or []))
        score_str = f"{score:+.1f}" if score else "0"
        values = [label, sent_label, score_str, pos_count, neg_count]
        for i, v in enumerate(values):
            pdf.cell(col_widths[i], 7, v, border=1, align="C")
        pdf.ln()

    pdf.ln(3)

    for role, data in entries:
        label = _ROLE_LABELS.get(role, role)
        pos = data.get("positive_aspects") or []
        neg = data.get("negative_aspects") or []
        if not pos and not neg:
            continue
        pdf.set_font(_font, style="B", size=11)
        pdf.multi_cell(0, 7, f"{label}:")
        if pos:
            pdf.set_font(_font, style="B", size=10)
            pdf.multi_cell(0, 6, "  Положительные аспекты:")
            for item in pos:
                add_bullet(f"    + {item}")
        if neg:
            pdf.set_font(_font, style="B", size=10)
            pdf.multi_cell(0, 6, "  Отрицательные аспекты:")
            for item in neg:
                add_bullet(f"    - {item}")
    pdf.ln(2)


def _pdf_declaration_metrics(pdf, _font, add_h2, rj: Dict[str, Any]):
    metrics = _get_declaration_metrics(rj)
    if not metrics:
        return

    add_h2("Сводка по документу")

    labels = {
        "goals": "Цели программы",
        "competencies": "Компетенции",
        "compliance_issues": "Несоответствия",
        "recommendations": "Рекомендации",
    }

    pdf.set_font(_font, style="B", size=10)
    pdf.cell(100, 8, "Категория", border=1, align="C")
    pdf.cell(40, 8, "Количество", border=1, align="C")
    pdf.ln()

    pdf.set_font(_font, size=10)
    for key, label in labels.items():
        items = metrics.get(key, [])
        if not items:
            continue
        pdf.cell(100, 7, label, border=1)
        pdf.cell(40, 7, str(len(items)), border=1, align="C")
        pdf.ln()

    pdf.ln(3)


def _pdf_themes_with_quotes(pdf, _font, add_h2, themes: List[Dict[str, Any]]):
    if not themes:
        return

    add_h2("Тематическое кодирование")

    for t in themes:
        name = t.get("theme", "")
        desc = t.get("description", "")
        quotes = t.get("quotes") or []

        pdf.set_font(_font, style="B", size=11)
        line = f"{name} ({len(quotes)} цит.)"
        if desc:
            line += f" — {desc}"
        pdf.multi_cell(0, 7, line)

        if quotes:
            pdf.set_font(_font, size=10)
            for quote in quotes:
                pdf.multi_cell(0, 6, f"      \u00ab{quote}\u00bb")
        pdf.ln(1)
    pdf.ln(2)


def _pdf_render_stage(pdf, _font, add_h2, add_para, add_bullet, rj, stage_value):
    add_para(_get_summary(rj))

    sentiment = _get_sentiment(rj)
    if sentiment:
        _pdf_sentiment_section(pdf, _font, add_h2, add_para, add_bullet, sentiment)

    themes = _get_themes(rj)
    if themes:
        _pdf_themes_with_quotes(pdf, _font, add_h2, themes)

    if stage_value == "declaration":
        _pdf_declaration_metrics(pdf, _font, add_h2, rj)

    problems = _get_problems(rj)
    if problems:
        add_h2("Выявленные проблемы")
        for p in problems:
            add_bullet(p)
    recs = _get_recommendations(rj)
    if recs:
        add_h2("Рекомендации")
        for r in recs:
            add_bullet(r)



def build_pdf(project: Any, analysis_results: List[Any]) -> bytes:
    try:
        from fpdf import FPDF
    except ImportError as exc:
        raise RuntimeError("fpdf2 не установлен: pip install fpdf2") from exc

    from pathlib import Path as _Path

    _BUNDLED_FONTS = _Path(__file__).parent.parent / "fonts"

    class ReportPDF(FPDF):
        _font_name: str = "DejaVu"

        def header(self):
            pass

        def footer(self):
            self.set_y(-15)
            self.set_font(self.__class__._font_name, size=9)
            self.cell(0, 10, f"Стр. {self.page_no()}", align="C")

    pdf = ReportPDF(orientation="P", unit="mm", format="A4")

    if (_BUNDLED_FONTS / "DejaVuSans.ttf").exists():
        _sans_path = str(_BUNDLED_FONTS / "DejaVuSans.ttf")
        _bold_path = str(_BUNDLED_FONTS / "DejaVuSans-Bold.ttf")
    else:
        try:
            import fpdf as _fpdf_module
            _fpdf_fonts = _Path(_fpdf_module.__file__).parent / "fonts"
            _sans_path = str(_fpdf_fonts / "DejaVuSans.ttf")
            _bold_path = str(_fpdf_fonts / "DejaVuSans-Bold.ttf")
        except Exception as exc:
            raise RuntimeError(
                f"DejaVu шрифты не найдены ни в backend/app/fonts/, ни в fpdf2: {exc}"
            )

    try:
        pdf.add_font("DejaVu", fname=_sans_path)
        pdf.add_font("DejaVu", style="B", fname=_bold_path)
        _font = "DejaVu"
        ReportPDF._font_name = "DejaVu"
    except Exception as exc:
        raise RuntimeError(f"Не удалось загрузить DejaVu-шрифт из {_sans_path}: {exc}")

    pdf.set_auto_page_break(auto=True, margin=20)
    pdf.set_margins(left=20, top=20, right=15)

    def add_title(text: str, size: int = 16):
        pdf.set_font(_font, style="B", size=size)
        pdf.multi_cell(0, 10, text, align="C")
        pdf.ln(4)

    def add_h1(text: str):
        pdf.add_page()
        pdf.set_font(_font, style="B", size=14)
        pdf.multi_cell(0, 8, text)
        pdf.ln(3)
        pdf.set_font(_font, size=12)

    def add_h2(text: str):
        pdf.ln(2)
        pdf.set_font(_font, style="B", size=12)
        pdf.multi_cell(0, 7, text)
        pdf.ln(1)
        pdf.set_font(_font, size=12)

    def add_para(text: str):
        pdf.set_font(_font, size=12)
        pdf.multi_cell(0, 7, text)
        pdf.ln(2)

    def add_bullet(text: str):
        pdf.set_font(_font, size=12)
        pdf.multi_cell(0, 7, f"  \u2022 {text}")

    pdf.add_page()
    pdf.ln(40)
    add_title("Отчёт об экспертизе образовательной программы", size=16)
    pdf.ln(6)
    add_title(project.name, size=14)
    pdf.ln(6)
    pdf.set_font(_font, size=12)
    pdf.cell(0, 10, f"Дата формирования: {datetime.now().strftime('%d.%m.%Y')}", align="C")

    add_h1("Этап 1. Декларация — Анализ документов образовательной программы")
    decl = _stage_result(analysis_results, "declaration")
    if decl and decl.result_json:
        _pdf_render_stage(pdf, _font, add_h2, add_para, add_bullet, decl.result_json, "declaration")
    else:
        add_para("Анализ документов ещё не проведён.")

    add_h1("Этап 2. Взгляд — Интервью с преподавателями")
    view = _stage_result(analysis_results, "view")
    if view and view.result_json:
        _pdf_render_stage(pdf, _font, add_h2, add_para, add_bullet, view.result_json, "view")
    else:
        add_para("Анализ интервью с преподавателями ещё не проведён.")

    add_h1("Этап 3. Реальность — Интервью со студентами")
    reality = _stage_result(analysis_results, "reality")
    if reality and reality.result_json:
        _pdf_render_stage(pdf, _font, add_h2, add_para, add_bullet, reality.result_json, "reality")
    else:
        add_para("Анализ интервью со студентами ещё не проведён.")

    add_h1("Итоговое экспертное заключение")
    conclusion = _stage_result(analysis_results, "conclusion")
    if conclusion and conclusion.conclusion_text:
        for block in conclusion.conclusion_text.split("\n\n"):
            block = block.strip()
            if block:
                add_para(block)
    else:
        add_para("Итоговое заключение ещё не сформировано.")

    return bytes(pdf.output())
