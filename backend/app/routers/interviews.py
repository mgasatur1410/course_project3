import json
import os
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.interview import Interview, InterviewStatus, InterviewType
from app.schemas.interview import InterviewRead, InterviewStatusRead
from app.services.chunk_processor import build_full_transcript

router = APIRouter(prefix="/projects/{project_id}/interviews", tags=["interviews"])

ALLOWED_EXTENSIONS = {".mp3", ".mp4", ".wav", ".m4a", ".ogg", ".webm", ".flac", ".mkv", ".avi"}
ALLOWED_TRANSCRIPT_EXTENSIONS = {".txt", ".docx"}


def _save_upload(file: UploadFile, upload_dir: str) -> str:
    upload_path = Path(upload_dir)
    upload_path.mkdir(parents=True, exist_ok=True)

    ext = Path(file.filename or "").suffix.lower()
    unique_name = f"{uuid.uuid4()}{ext}"
    dest = upload_path / unique_name

    with open(dest, "wb") as f:
        content = file.file.read()
        f.write(content)

    return str(dest)


@router.post("/", response_model=InterviewRead, status_code=status.HTTP_201_CREATED)
async def upload_interview(
    project_id: int,
    interview_type: InterviewType = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}",
        )

    settings = get_settings()
    file_path = _save_upload(file, settings.upload_dir)

    interview = Interview(
        project_id=project_id,
        interview_type=interview_type,
        file_path=file_path,
        original_filename=file.filename or "unknown",
        status=InterviewStatus.UPLOADED,
    )
    db.add(interview)
    db.commit()
    db.refresh(interview)

    from app.tasks.transcription import run_transcription
    task = run_transcription.delay(interview.id)
    interview.celery_task_id = task.id
    interview.status = InterviewStatus.TRANSCRIBING
    db.commit()
    db.refresh(interview)

    return interview


@router.post(
    "/upload-transcript",
    response_model=InterviewRead,
    status_code=status.HTTP_201_CREATED,
    summary="Загрузить готовый транскрипт (без аудиофайла)",
)
async def upload_transcript(
    project_id: int,
    interview_type: InterviewType = Form(...),
    transcript_text: str = Form(...),
    segments: Optional[str] = Form(
        None,
        description=(
            "JSON-массив реплик: "
            '[{"speaker":"interviewer","text":"...","start":0.0,"end":5.2}]'
        ),
    ),
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    parsed_segments = None
    if segments:
        try:
            parsed_segments = json.loads(segments)
        except json.JSONDecodeError:
            raise HTTPException(
                status_code=422,
                detail="segments должен быть корректным JSON-массивом",
            )
    else:
        parsed_segments = []
        for line in transcript_text.splitlines():
            line = line.strip()
            if not line:
                continue
            if line.startswith("[") and "]:" in line:
                bracket_end = line.index("]:")
                raw_speaker = line[1:bracket_end].strip()
                text = line[bracket_end + 2:].strip()
                speaker = _normalize_speaker(raw_speaker)
            else:
                speaker = "interviewer"
                text = line
            parsed_segments.append({"speaker": speaker, "text": text, "start": 0.0, "end": 0.0})

    normalized_text = build_full_transcript(parsed_segments)

    interview = Interview(
        project_id=project_id,
        interview_type=interview_type,
        file_path="",
        original_filename="transcript_upload",
        status=InterviewStatus.TRANSCRIBED,
        transcript_text=normalized_text,
        transcript_segments=parsed_segments,
    )
    db.add(interview)
    db.commit()
    db.refresh(interview)
    return interview


@router.post(
    "/upload-transcript-file",
    response_model=InterviewRead,
    status_code=status.HTTP_201_CREATED,
    summary="Загрузить транскрипт из файла (DOCX или TXT)",
)
async def upload_transcript_file(
    project_id: int,
    interview_type: InterviewType = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_TRANSCRIPT_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Allowed: {sorted(ALLOWED_TRANSCRIPT_EXTENSIONS)}",
        )

    content = await file.read()

    if ext == ".txt":
        try:
            transcript_text = content.decode("utf-8")
        except UnicodeDecodeError:
            transcript_text = content.decode("cp1251", errors="replace")
    else:
        import io
        from docx import Document
        doc = Document(io.BytesIO(content))
        transcript_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())

    if not transcript_text.strip():
        raise HTTPException(status_code=422, detail="Файл не содержит текста")

    parsed_segments = []
    for line in transcript_text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("[") and "]:" in line:
            bracket_end = line.index("]:")
            raw_speaker = line[1:bracket_end].strip()
            text = line[bracket_end + 2:].strip()
            speaker = _normalize_speaker(raw_speaker)
        else:
            speaker = "interviewer"
            text = line
        parsed_segments.append({"speaker": speaker, "text": text, "start": 0.0, "end": 0.0})

    normalized_text = build_full_transcript(parsed_segments)

    interview = Interview(
        project_id=project_id,
        interview_type=interview_type,
        file_path="",
        original_filename=file.filename or "transcript_file",
        status=InterviewStatus.TRANSCRIBED,
        transcript_text=normalized_text,
        transcript_segments=parsed_segments,
    )
    db.add(interview)
    db.commit()
    db.refresh(interview)
    return interview


@router.get("/", response_model=List[InterviewRead])
def list_interviews(project_id: int, db: Session = Depends(get_db)):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    return db.query(Interview).filter(Interview.project_id == project_id).all()


@router.get("/{interview_id}", response_model=InterviewRead)
def get_interview(project_id: int, interview_id: int, db: Session = Depends(get_db)):
    interview = db.get(Interview, interview_id)
    if interview is None or interview.project_id != project_id:
        raise HTTPException(status_code=404, detail="Interview not found")
    return interview


@router.get("/{interview_id}/status", response_model=InterviewStatusRead)
def get_interview_status(project_id: int, interview_id: int, db: Session = Depends(get_db)):
    interview = db.get(Interview, interview_id)
    if interview is None or interview.project_id != project_id:
        raise HTTPException(status_code=404, detail="Interview not found")
    return interview


@router.delete("/{interview_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_interview(project_id: int, interview_id: int, db: Session = Depends(get_db)):
    interview = db.get(Interview, interview_id)
    if interview is None or interview.project_id != project_id:
        raise HTTPException(status_code=404, detail="Interview not found")

    try:
        os.remove(interview.file_path)
    except OSError:
        pass

    db.delete(interview)
    db.commit()


_SPEAKER_MAP = {
    "speaker_00": "interviewer",
    "speaker_01": "respondent",
    "speaker_0":  "interviewer",
    "speaker_1":  "respondent",
    "интервьюер": "interviewer",
    "респондент": "respondent",
    "interviewer": "interviewer",
    "respondent":  "respondent",
}


def _normalize_speaker(raw: str) -> str:
    key = raw.strip().lower()
    return _SPEAKER_MAP.get(key, "respondent")
