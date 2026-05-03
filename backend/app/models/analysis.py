import enum
from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class AnalysisStage(str, enum.Enum):
    DECLARATION = "declaration"
    VIEW = "view"
    REALITY = "reality"
    CONCLUSION = "conclusion"


class AnalysisResult(Base):
    __tablename__ = "analysis_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("expertise_projects.id"), nullable=False)
    stage: Mapped[AnalysisStage] = mapped_column(
        Enum(AnalysisStage, values_callable=lambda x: [e.value for e in x]), nullable=False
    )

    interview_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("interviews.id"), nullable=True
    )
    document_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("documents.id"), nullable=True
    )

    celery_task_id: Mapped[Optional[str]] = mapped_column(String(255))

    result_json: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)
    conclusion_text: Mapped[Optional[str]] = mapped_column(Text)
    source_result_ids: Mapped[Optional[List[int]]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    project: Mapped["ExpertiseProject"] = relationship(back_populates="analysis_results")  # noqa: F821
    interview: Mapped[Optional["Interview"]] = relationship(back_populates="analysis_results")  # noqa: F821
    document: Mapped[Optional["Document"]] = relationship(back_populates="analysis_results")  # noqa: F821
