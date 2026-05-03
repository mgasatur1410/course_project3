from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.analysis import AnalysisResult
from app.schemas.analysis import AnalysisResultRead, AnalysisTrigger

router = APIRouter(prefix="/projects/{project_id}/analysis", tags=["analysis"])


@router.post("/", response_model=AnalysisResultRead, status_code=status.HTTP_201_CREATED)
def trigger_analysis(
    project_id: int,
    data: AnalysisTrigger,
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    result = AnalysisResult(
        project_id=project_id,
        stage=data.stage,
        interview_id=data.interview_id,
        document_id=data.document_id,
        source_result_ids=data.source_result_ids,
    )
    db.add(result)
    db.commit()
    db.refresh(result)

    if data.interview_id:
        from app.models.interview import Interview, InterviewStatus
        interview = db.get(Interview, data.interview_id)
        if interview and interview.status not in (InterviewStatus.ANALYZING, InterviewStatus.DONE):
            interview.status = InterviewStatus.ANALYZING
    if data.document_id:
        from app.models.document import Document, DocumentStatus
        doc = db.get(Document, data.document_id)
        if doc and doc.status not in (DocumentStatus.ANALYZING, DocumentStatus.DONE):
            doc.status = DocumentStatus.ANALYZING

    from app.tasks.analysis import run_analysis
    task = run_analysis.delay(result.id)
    result.celery_task_id = task.id
    db.commit()
    db.refresh(result)

    return result


@router.get("/", response_model=List[AnalysisResultRead])
def list_analysis(project_id: int, db: Session = Depends(get_db)):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    return (
        db.query(AnalysisResult)
        .filter(AnalysisResult.project_id == project_id)
        .order_by(AnalysisResult.created_at.desc())
        .all()
    )


@router.get("/available-sources", response_model=List[AnalysisResultRead])
def list_available_sources(project_id: int, db: Session = Depends(get_db)):
    from app.models.analysis import AnalysisStage
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    return (
        db.query(AnalysisResult)
        .filter(
            AnalysisResult.project_id == project_id,
            AnalysisResult.stage != AnalysisStage.CONCLUSION,
            AnalysisResult.conclusion_text.isnot(None),
        )
        .order_by(AnalysisResult.created_at.asc())
        .all()
    )


@router.get("/{result_id}", response_model=AnalysisResultRead)
def get_analysis_result(project_id: int, result_id: int, db: Session = Depends(get_db)):
    result = db.get(AnalysisResult, result_id)
    if result is None or result.project_id != project_id:
        raise HTTPException(status_code=404, detail="Analysis result not found")
    return result


@router.delete("/{result_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_analysis_result(project_id: int, result_id: int, db: Session = Depends(get_db)):
    result = db.get(AnalysisResult, result_id)
    if result is None or result.project_id != project_id:
        raise HTTPException(status_code=404, detail="Analysis result not found")
    db.delete(result)
    db.commit()

    from app.services.project_status import update_project_status
    update_project_status(db, project_id)
