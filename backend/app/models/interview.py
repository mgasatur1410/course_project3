import enum
from datetime import datetime
from typing import Any, List, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class InterviewType(str, enum.Enum):
    TEACHER = "teacher"
    STUDENT = "student"


class InterviewStatus(str, enum.Enum):
    UPLOADED = "uploaded"
    TRANSCRIBING = "transcribing"
    TRANSCRIBED = "transcribed"
    ANALYZING = "analyzing"
    DONE = "done"
    ERROR = "error"


class Interview(Base):
    __tablename__ = "interviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("expertise_projects.id"), nullable=False)
    interview_type: Mapped[InterviewType] = mapped_column(
        Enum(InterviewType, values_callable=lambda x: [e.value for e in x]), nullable=False
    )
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)

    status: Mapped[InterviewStatus] = mapped_column(
        Enum(InterviewStatus, values_callable=lambda x: [e.value for e in x]),
        default=InterviewStatus.UPLOADED,
        nullable=False,
    )
    celery_task_id: Mapped[Optional[str]] = mapped_column(String(255))
    error_message: Mapped[Optional[str]] = mapped_column(Text)

    transcript_text: Mapped[Optional[str]] = mapped_column(Text)
    transcript_segments: Mapped[Optional[List[Any]]] = mapped_column(JSON)
    transcript_summary: Mapped[Optional[str]] = mapped_column(Text)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    project: Mapped["ExpertiseProject"] = relationship(back_populates="interviews")  # noqa: F821
    analysis_results: Mapped[List["AnalysisResult"]] = relationship(  # noqa: F821
        back_populates="interview", cascade="all, delete-orphan"
    )
