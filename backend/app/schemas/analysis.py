from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel

from app.models.analysis import AnalysisStage


class AnalysisResultRead(BaseModel):
    id: int
    project_id: int
    stage: AnalysisStage
    interview_id: Optional[int]
    document_id: Optional[int]
    celery_task_id: Optional[str]
    result_json: Optional[Dict[str, Any]]
    conclusion_text: Optional[str]
    source_result_ids: Optional[List[int]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AnalysisTrigger(BaseModel):
    stage: AnalysisStage
    interview_id: Optional[int] = None
    document_id: Optional[int] = None
    # Для stage=CONCLUSION: явный выбор результатов-источников по их ID.
    # Если не задан — используются все доступные результаты проекта.
    source_result_ids: Optional[List[int]] = None
