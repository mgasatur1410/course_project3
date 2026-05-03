import logging

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def update_project_status(db: Session, project_id: int) -> None:
    from app.models.project import ExpertiseProject, ProjectStatus
    from app.models.analysis import AnalysisResult, AnalysisStage

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        return

    has_conclusion = (
        db.query(AnalysisResult)
        .filter(
            AnalysisResult.project_id == project_id,
            AnalysisResult.stage == AnalysisStage.CONCLUSION,
            AnalysisResult.conclusion_text.isnot(None),
        )
        .first()
        is not None
    )

    old_status = project.status

    if has_conclusion:
        project.status = ProjectStatus.DONE
    elif project.status == ProjectStatus.DONE:
        project.status = ProjectStatus.IN_PROGRESS
    elif project.status == ProjectStatus.NEW:
        project.status = ProjectStatus.IN_PROGRESS

    if project.status != old_status:
        logger.info(
            "Project %d status: %s → %s",
            project_id, old_status.value, project.status.value,
        )

    db.commit()
