from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from app.models.document import DocumentStatus, DocumentType


class DocumentRead(BaseModel):
    id: int
    project_id: int
    document_type: DocumentType
    original_filename: str
    status: DocumentStatus
    celery_task_id: Optional[str]
    error_message: Optional[str]
    extracted_text: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentStatusRead(BaseModel):
    id: int
    status: DocumentStatus
    celery_task_id: Optional[str]
    error_message: Optional[str]

    model_config = {"from_attributes": True}
