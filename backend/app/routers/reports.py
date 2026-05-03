from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter(prefix="/projects/{project_id}/report", tags=["reports"])


@router.get("", summary="Выгрузить итоговый отчёт")
def download_report(
    project_id: int,
    format: str = Query("docx", description="Формат отчёта: pdf или docx", pattern="^(pdf|docx)$"),
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject
    from app.models.analysis import AnalysisResult
    from app.services.report_generator import build_docx, build_pdf

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    analysis_results = (
        db.query(AnalysisResult)
        .filter(AnalysisResult.project_id == project_id)
        .order_by(AnalysisResult.created_at)
        .all()
    )

    filename = f"Отчёт_{project.name}.{format}"
    filename_ascii = f"report_{project_id}.{format}"

    if format == "docx":
        try:
            content = build_docx(project, analysis_results)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"DOCX generation error: {exc}")
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    else:
        try:
            content = build_pdf(project, analysis_results)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"PDF generation error: {exc}")
        media_type = "application/pdf"

    return StreamingResponse(
        iter([content]),
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{filename_ascii}"; '
                f"filename*=UTF-8''{quote(filename)}"
            ),
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


@router.get("/analysis/{result_id}/export", summary="Выгрузить отчёт по одному этапу анализа (DOCX)")
def export_stage_report(
    project_id: int,
    result_id: int,
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject
    from app.models.analysis import AnalysisResult
    from app.services.report_generator import build_stage_docx

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    result = db.get(AnalysisResult, result_id)
    if result is None or result.project_id != project_id:
        raise HTTPException(status_code=404, detail="Analysis result not found")

    stage_value = result.stage.value if hasattr(result.stage, "value") else str(result.stage)
    stage_ru = {"declaration": "Декларация", "view": "Взгляд", "reality": "Реальность", "conclusion": "Заключение"}
    filename = f"{stage_ru.get(stage_value, stage_value)}_{project.name}.docx"
    filename_ascii = f"stage_{stage_value}_{result_id}.docx"

    try:
        content = build_stage_docx(project, result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Stage DOCX generation error: {exc}")

    media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    return StreamingResponse(
        iter([content]),
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{filename_ascii}"; '
                f"filename*=UTF-8''{quote(filename)}"
            ),
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )
