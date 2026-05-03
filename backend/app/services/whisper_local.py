import warnings
warnings.filterwarnings("ignore", message=".*triton.*")
warnings.filterwarnings("ignore", message=".*Triton.*")

import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

import torch

from app.core.config import get_settings

logger = logging.getLogger(__name__)

BATCH_SIZE = 24

_MODEL_CACHE: Optional[Any] = None


def _get_model() -> Any:
    global _MODEL_CACHE
    if _MODEL_CACHE is not None:
        return _MODEL_CACHE

    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper не установлен. Выполните: pip install faster-whisper>=1.1.0"
        ) from exc

    settings = get_settings()
    model_name = settings.whisper_model
    device = "cuda" if torch.cuda.is_available() else "cpu"
    compute_type = "float16" if device == "cuda" else "int8"

    logger.info("Загружаем faster-whisper %s на %s (%s)", model_name, device, compute_type)
    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    _MODEL_CACHE = model
    return model


def get_segments(path: "str | Path") -> List[Dict[str, Any]]:
    try:
        from faster_whisper import BatchedInferencePipeline
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper не установлен. Выполните: pip install faster-whisper>=1.1.0"
        ) from exc

    model = _get_model()
    pipeline = BatchedInferencePipeline(model=model)

    logger.info("Транскрибируем %s (batch_size=%d)", path, BATCH_SIZE)
    segments_iter, info = pipeline.transcribe(
        str(path),
        language="ru",
        batch_size=BATCH_SIZE,
        without_timestamps=False,
        word_timestamps=False,
    )

    segments = []
    for seg in segments_iter:
        text = seg.text.strip()
        if text:
            segments.append({
                "start": round(seg.start, 2),
                "end":   round(seg.end,   2),
                "text":  text,
            })

    logger.info(
        "Транскрипция завершена: %d сегментов, %.1f сек аудио",
        len(segments),
        info.duration,
    )
    return segments
