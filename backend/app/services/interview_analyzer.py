import asyncio
import json
import logging
from typing import Any, Dict, List

from app.services.yandex_gpt import generate_text

logger = logging.getLogger(__name__)

_SYSTEM_THEMATIC = """Ты — эксперт по анализу образовательных программ.
Тебе даны суммаризации фрагментов интервью об образовательной программе.
Проведи тематическое кодирование: выдели основные темы и для каждой приведи 1-3 цитаты или примера из текста.
Ответь строго в формате JSON-массива:
[
  {
    "theme": "Название темы",
    "description": "Краткое описание темы (1-2 предложения)",
    "quotes": ["пример или цитата 1", "пример или цитата 2"]
  }
]
Не добавляй ничего вне JSON."""

_SYSTEM_SENTIMENT = """Ты — эксперт по анализу образовательных программ.
Тебе даны суммаризации фрагментов интервью.
Оцени тональность высказываний по ролям участников: ИНТЕРВЬЮЕР и РЕСПОНДЕНТ.
Ответь строго в формате JSON:
{
  "ИНТЕРВЬЮЕР": {
    "sentiment": "positive|neutral|negative",
    "score": 0.0,
    "positive_aspects": ["..."],
    "negative_aspects": ["..."]
  },
  "РЕСПОНДЕНТ": {
    "sentiment": "positive|neutral|negative",
    "score": 0.0,
    "positive_aspects": ["..."],
    "negative_aspects": ["..."]
  }
}
Не добавляй ничего вне JSON."""

_SYSTEM_SUMMARY = """Ты — эксперт по анализу образовательных программ.
Тебе даны суммаризации фрагментов интервью. Сформируй итоговое резюме интервью (5-8 предложений).
Выдели: кто участвует, основные темы, ключевые выводы.
Ответь только текстом резюме, без форматирования."""

_SYSTEM_ISSUES = """Ты — эксперт по анализу образовательных программ.
На основе суммаризаций фрагментов интервью выдели:
1. Ключевые проблемы, упомянутые участниками
2. Конкретные рекомендации по улучшению образовательной программы
Ответь строго в формате JSON:
{
  "problems": ["проблема 1", "проблема 2"],
  "recommendations": ["рекомендация 1", "рекомендация 2"]
}
Не добавляй ничего вне JSON."""


def _safe_json(text: str) -> Any:
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        text = "\n".join(lines[1:-1]) if len(lines) > 2 else text
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Could not parse JSON from model response: %s", text[:200])
        return None


async def analyze_interview(summary_text: str) -> Dict[str, Any]:
    if not summary_text or len(summary_text.strip()) < 50:
        logger.warning("analyze_interview: summary_text слишком короткий, пропускаем")
        return {
            "thematic_codes": [],
            "sentiment": {},
            "summary": summary_text or "",
            "issues_and_recommendations": {"problems": [], "recommendations": []},
        }

    tasks = [
        generate_text(
            f"{_SYSTEM_THEMATIC}\n\nСуммаризации фрагментов интервью:\n{summary_text}",
            temperature=0.1,
        ),
        generate_text(
            f"{_SYSTEM_SENTIMENT}\n\nСуммаризации фрагментов интервью:\n{summary_text}",
            temperature=0.1,
        ),
        generate_text(
            f"{_SYSTEM_SUMMARY}\n\nСуммаризации фрагментов интервью:\n{summary_text}",
            temperature=0.3,
        ),
        generate_text(
            f"{_SYSTEM_ISSUES}\n\nСуммаризации фрагментов интервью:\n{summary_text}",
            temperature=0.1,
        ),
    ]

    raw_thematic, raw_sentiment, raw_summary, raw_issues = await asyncio.gather(*tasks)

    return {
        "thematic_codes":             _safe_json(raw_thematic),
        "sentiment":                  _safe_json(raw_sentiment),
        "summary":                    raw_summary.strip(),
        "issues_and_recommendations": _safe_json(raw_issues),
    }


async def analyze_conclusion(stage_summaries: List[Dict[str, Any]]) -> str:
    blocks = []
    for s in stage_summaries:
        blocks.append(
            f"Этап «{s.get('stage', '?')}»:\n"
            f"Резюме: {s.get('summary', '')}\n"
            f"Проблемы: {', '.join(s.get('problems', []))}"
        )
    combined = "\n\n".join(blocks)

    prompt = (
        "Ты — эксперт по оценке образовательных программ.\n"
        "На основе результатов всех этапов экспертизы (анализ документов, "
        "интервью с преподавателями, интервью со студентами) сформируй "
        "итоговое экспертное заключение об образовательной программе.\n\n"
        "Заключение должно содержать:\n"
        "1. Общую оценку соответствия программы требованиям\n"
        "2. Сводку ключевых проблем\n"
        "3. Конкретные рекомендации\n"
        "4. Итоговый вывод\n\n"
        f"Материалы этапов:\n{combined}"
    )

    return await generate_text(prompt, temperature=0.2)
