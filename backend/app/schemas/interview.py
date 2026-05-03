from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel

from app.models.interview import InterviewStatus, InterviewType


class TranscriptSegment(BaseModel):
    speaker: str
    text: str
    start: float = 0.0
    end: float = 0.0


class InterviewRead(BaseModel):
    id: int
    project_id: int
    interview_type: InterviewType
    original_filename: str
    status: InterviewStatus
    celery_task_id: Optional[str]
    error_message: Optional[str]
    transcript_text: Optional[str]
    transcript_segments: Optional[List[Any]]
    transcript_summary: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class InterviewStatusRead(BaseModel):
    id: int
    status: InterviewStatus
    celery_task_id: Optional[str]
    error_message: Optional[str]

    model_config = {"from_attributes": True}
