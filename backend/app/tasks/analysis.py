import asyncio
import json
import logging

from app.tasks.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, name="analysis.run")
def run_analysis(self, analysis_result_id: int) -> dict:
    from app.core.database import SessionLocal
    from app.models.analysis import AnalysisResult, AnalysisStage

    db = SessionLocal()
    try:
        result = db.get(AnalysisResult, analysis_result_id)
        if result is None:
            logger.error("AnalysisResult %s not found", analysis_result_id)
            return {"status": "error", "message": "not found"}

        stage = result.stage

        if stage in (AnalysisStage.VIEW, AnalysisStage.REALITY):
            _analyze_interview(db, result)
        elif stage == AnalysisStage.DECLARATION:
            _analyze_document(db, result)
        elif stage == AnalysisStage.CONCLUSION:
            _analyze_conclusion(db, result)
        else:
            raise ValueError(f"Unknown stage: {stage}")

        _mark_source_done(db, result)
        from app.services.project_status import update_project_status
        update_project_status(db, result.project_id)
        return {"status": "ok", "result_id": analysis_result_id}

    except Exception as exc:
        logger.exception("Analysis failed for result %s", analysis_result_id)
        try:
            result = db.get(AnalysisResult, analysis_result_id)
            if result:
                result.result_json = {"error": str(exc)}
                _revert_source_status(db, result)
                db.commit()
        except Exception:
            pass
        raise

    finally:
        db.close()


def _mark_source_done(db, result) -> None:
    if result.interview_id:
        from app.models.interview import Interview, InterviewStatus
        interview = db.get(Interview, result.interview_id)
        if interview:
            interview.status = InterviewStatus.DONE
            db.commit()

    if result.document_id:
        from app.models.document import Document, DocumentStatus
        doc = db.get(Document, result.document_id)
        if doc:
            doc.status = DocumentStatus.DONE
            db.commit()


def _revert_source_status(db, result) -> None:
    if result.interview_id:
        from app.models.interview import Interview, InterviewStatus
        interview = db.get(Interview, result.interview_id)
        if interview and interview.status == InterviewStatus.ANALYZING:
            interview.status = InterviewStatus.TRANSCRIBED

    if result.document_id:
        from app.models.document import Document, DocumentStatus
        doc = db.get(Document, result.document_id)
        if doc and doc.status == DocumentStatus.ANALYZING:
            doc.status = DocumentStatus.PARSED


def _analyze_interview(db, result) -> None:
    from app.models.interview import Interview
    from app.services.interview_analyzer import analyze_interview

    interview = db.get(Interview, result.interview_id)
    if interview is None:
        raise ValueError("Interview not found")

    source_text = interview.transcript_summary or interview.transcript_text
    if not source_text:
        raise ValueError("Interview transcript not available")

    analysis = asyncio.run(analyze_interview(source_text))

    result.result_json = analysis
    result.conclusion_text = analysis.get("summary", "")
    db.commit()


def _analyze_document(db, result) -> None:
    from app.models.document import Document
    from app.services.yandex_gpt import generate_text

    doc = db.get(Document, result.document_id)
    if doc is None or not doc.extracted_text:
        raise ValueError("Document text not available")

    prompt = (
        "Ты — эксперт по оценке образовательных программ.\n"
        "Проведи анализ следующего документа образовательной программы.\n"
        "Выдели: цели программы, компетенции, структуру, соответствие требованиям, проблемы.\n"
        "Ответь в формате JSON:\n"
        '{\n'
        '  "goals": ["цель 1"],\n'
        '  "competencies": ["компетенция 1"],\n'
        '  "structure_summary": "описание структуры",\n'
        '  "compliance_issues": ["проблема 1"],\n'
        '  "recommendations": ["рекомендация 1"],\n'
        '  "summary": "общее резюме"\n'
        "}\n\n"
        f"Документ:\n{doc.extracted_text}"
    )

    raw = asyncio.run(generate_text(prompt, temperature=0.1, max_tokens=4096))

    try:
        text = raw.strip()
        if text.startswith("```"):
            lines = text.splitlines()
            text = "\n".join(lines[1:-1]) if len(lines) > 2 else text
        parsed = json.loads(text)
    except json.JSONDecodeError:
        parsed = {"raw_response": raw}

    result.result_json = parsed
    result.conclusion_text = parsed.get("summary", raw[:500])
    db.commit()


def _analyze_conclusion(db, result) -> None:
    from app.models.analysis import AnalysisResult, AnalysisStage
    from app.services.interview_analyzer import analyze_conclusion

    if result.source_result_ids:
        stage_results = (
            db.query(AnalysisResult)
            .filter(AnalysisResult.id.in_(result.source_result_ids))
            .all()
        )
        logger.info(
            "Conclusion for result %s: using %d selected sources: %s",
            result.id,
            len(stage_results),
            result.source_result_ids,
        )
    else:
        stage_results = (
            db.query(AnalysisResult)
            .filter(
                AnalysisResult.project_id == result.project_id,
                AnalysisResult.stage != AnalysisStage.CONCLUSION,
                AnalysisResult.conclusion_text.isnot(None),
            )
            .all()
        )
        logger.info(
            "Conclusion for result %s: using all %d project sources (no selection)",
            result.id,
            len(stage_results),
        )

    stage_summaries = []
    for r in stage_results:
        entry = {"stage": r.stage.value, "summary": r.conclusion_text or ""}
        if r.result_json and isinstance(r.result_json, dict):
            issues = r.result_json.get("issues_and_recommendations") or {}
            if isinstance(issues, dict):
                entry["problems"] = issues.get("problems", [])
        stage_summaries.append(entry)

    conclusion_text = asyncio.run(analyze_conclusion(stage_summaries))
    result.conclusion_text = conclusion_text
    result.result_json = {"stage_count": len(stage_summaries)}
    db.commit()
