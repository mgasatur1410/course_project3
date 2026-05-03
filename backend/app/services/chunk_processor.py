import asyncio
import json
import logging
from typing import Any, Dict, List

from app.services.yandex_gpt import generate_text

logger = logging.getLogger(__name__)

CHUNK_DURATION_SEC = 180

_SYSTEM_CHUNK = """\
Ты — ассистент по обработке транскриптов интервью об образовательных программах.

Тебе дан фрагмент автоматической транскрипции (Whisper) в виде временных меток и текста.
Транскрипция может содержать ошибки распознавания речи.

Твои задачи:
1. Определи роли участников: кто ИНТЕРВЬЮЕР (задаёт вопросы) и кто РЕСПОНДЕНТ (отвечает).
   Интервьюер обычно задаёт короткие вопросы, респондент даёт развёрнутые ответы.
2. Исправь очевидные ошибки транскрипции (опечатки, неверно распознанные слова, пропущенные знаки препинания).
3. Объедини подряд идущие сегменты одного спикера в одну реплику.
4. Составь краткое резюме этого фрагмента (2-4 предложения), отражающее суть разговора.

Ответь СТРОГО в формате JSON (ничего вне JSON):
{
  "turns": [
    {"speaker": "interviewer", "start": 0.0, "end": 5.2, "text": "исправленный текст реплики"},
    {"speaker": "respondent",  "start": 5.5, "end": 45.0, "text": "исправленный текст реплики"}
  ],
  "summary": "краткое резюме фрагмента"
}

Значения speaker: только "interviewer" или "respondent".\
"""


def group_segments_into_chunks(
    segments: List[Dict[str, Any]],
    chunk_duration: float = CHUNK_DURATION_SEC,
) -> List[List[Dict[str, Any]]]:
    if not segments:
        return []

    chunks: List[List[Dict[str, Any]]] = []
    current: List[Dict[str, Any]] = []
    chunk_start = segments[0]["start"]

    for seg in segments:
        current.append(seg)
        if seg["end"] - chunk_start >= chunk_duration:
            chunks.append(current)
            current = []
            chunk_start = seg["end"]

    if current:
        chunks.append(current)

    return chunks


def _format_chunk_for_prompt(segments: List[Dict[str, Any]]) -> str:
    lines = []
    for seg in segments:
        lines.append(f"[{seg['start']:.2f}-{seg['end']:.2f}] {seg['text']}")
    return "\n".join(lines)


def _safe_parse_chunk(raw: str, chunk_idx: int) -> Dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        text = "\n".join(lines[1:-1]) if len(lines) > 2 else text
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Chunk %d: не удалось распарсить JSON: %s", chunk_idx, text[:300])
        return {"turns": [], "summary": raw[:500]}


async def _process_single_chunk(
    segments: List[Dict[str, Any]],
    chunk_idx: int,
    total_chunks: int,
) -> Dict[str, Any]:
    logger.info("Обработка чанка %d/%d (сегментов: %d)", chunk_idx + 1, total_chunks, len(segments))

    formatted = _format_chunk_for_prompt(segments)
    prompt = f"{_SYSTEM_CHUNK}\n\nФрагменты транскрипции:\n{formatted}"

    raw = await generate_text(prompt, temperature=0.1, max_tokens=4096)
    result = _safe_parse_chunk(raw, chunk_idx)

    result.setdefault("turns", [])
    result.setdefault("summary", "")
    return result


_GPT_SEMAPHORE = asyncio.Semaphore(8)


async def _process_single_chunk_limited(
    semaphore: asyncio.Semaphore,
    segments: List[Dict[str, Any]],
    chunk_idx: int,
    total_chunks: int,
) -> Dict[str, Any]:
    async with semaphore:
        return await _process_single_chunk(segments, chunk_idx, total_chunks)


async def process_chunks_parallel(
    segments: List[Dict[str, Any]],
) -> Dict[str, Any]:
    chunks = group_segments_into_chunks(segments)
    total = len(chunks)
    logger.info("Запускаем %d GPT-запросов (макс. 8 параллельно) для обработки чанков", total)

    semaphore = asyncio.Semaphore(8)
    tasks = [
        _process_single_chunk_limited(semaphore, chunk, idx, total)
        for idx, chunk in enumerate(chunks)
    ]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    all_turns: List[Dict[str, Any]] = []
    chunk_summaries: List[str] = []

    for idx, res in enumerate(results):
        if isinstance(res, Exception):
            logger.error("Чанк %d завершился с ошибкой: %s", idx, res)
            continue
        all_turns.extend(res.get("turns", []))
        summary = res.get("summary", "").strip()
        if summary:
            chunk_summaries.append(f"[Фрагмент {idx + 1}] {summary}")

    lines = []
    for turn in all_turns:
        role = "ИНТЕРВЬЮЕР" if turn.get("speaker") == "interviewer" else "РЕСПОНДЕНТ"
        lines.append(f"[{role}]: {turn.get('text', '')}")
    full_text = "\n".join(lines)

    merged_summary = "\n\n".join(chunk_summaries)

    return {
        "turns":       all_turns,
        "full_text":   full_text,
        "summary":     merged_summary,
        "chunk_count": total,
    }


def build_full_transcript(turns: List[Dict[str, Any]]) -> str:
    lines = []
    for turn in turns:
        role = "ИНТЕРВЬЮЕР" if turn.get("speaker") == "interviewer" else "РЕСПОНДЕНТ"
        lines.append(f"[{role}]: {turn.get('text', '')}")
    return "\n".join(lines)
