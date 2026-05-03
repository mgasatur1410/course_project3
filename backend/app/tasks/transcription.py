import asyncio
import logging

from app.tasks.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, name="transcription.run")
def run_transcription(self, interview_id: int) -> dict:
    from app.core.database import SessionLocal
    from app.models.interview import Interview, InterviewStatus
    from app.services.whisper_local import get_segments
    from app.services.chunk_processor import process_chunks_parallel

    db = SessionLocal()
    try:
        interview = db.get(Interview, interview_id)
        if interview is None:
            logger.error("Interview %s not found", interview_id)
            return {"status": "error", "message": "not found"}

        if interview.status in (
            InterviewStatus.TRANSCRIBED,
            InterviewStatus.ANALYZING,
            InterviewStatus.DONE,
        ):
            logger.info(
                "Interview %s already transcribed (status=%s), skipping",
                interview_id,
                interview.status,
            )
            return {"status": "skipped", "interview_id": interview_id}

        interview.status = InterviewStatus.TRANSCRIBING
        db.commit()

        audio_path = interview.file_path

        self.update_state(state="PROGRESS", meta={"step": "whisper", "detail": "Распознавание речи (Whisper)..."})
        logger.info("Транскрибируем %s (faster-whisper, batch_size=24)", audio_path)
        segments = get_segments(audio_path)

        if not segments:
            raise ValueError("Whisper не вернул ни одного сегмента — возможно аудио пустое или нечитаемое")

        logger.info("Получено %d сегментов, запускаем GPT-обработку чанков", len(segments))

        self.update_state(state="PROGRESS", meta={"step": "gpt", "detail": f"GPT обработка ({len(segments)} сегментов)..."})
        result = asyncio.run(process_chunks_parallel(segments))

        logger.info(
            "Обработано %d чанков, %d реплик",
            result["chunk_count"],
            len(result["turns"]),
        )

        self.update_state(state="PROGRESS", meta={"step": "saving", "detail": "Сохранение результатов..."})
        interview.transcript_segments = result["turns"]
        interview.transcript_text = result["full_text"]
        interview.transcript_summary = result["summary"]
        interview.status = InterviewStatus.TRANSCRIBED
        db.commit()

        from app.services.project_status import update_project_status
        update_project_status(db, interview.project_id)
        logger.info("Транскрипция завершена для interview %s", interview_id)
        return {
            "status": "ok",
            "interview_id": interview_id,
            "turns": len(result["turns"]),
            "chunks": result["chunk_count"],
        }

    except Exception as exc:
        logger.exception("Transcription failed for interview %s", interview_id)
        try:
            interview = db.get(Interview, interview_id)
            if interview:
                from app.models.interview import InterviewStatus
                interview.status = InterviewStatus.ERROR
                interview.error_message = str(exc)
                db.commit()
        except Exception:
            pass
        raise

    finally:
        db.close()
