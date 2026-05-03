import os
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.document import Document, DocumentStatus, DocumentType
from app.schemas.document import DocumentRead, DocumentStatusRead

router = APIRouter(prefix="/projects/{project_id}/documents", tags=["documents"])

_EXT_TO_TYPE = {
    ".docx": DocumentType.WORD,
    ".doc": DocumentType.WORD,
    ".pdf": DocumentType.PDF,
    ".pptx": DocumentType.PPTX,
    ".ppt": DocumentType.PPTX,
    ".xlsx": DocumentType.EXCEL,
    ".xls": DocumentType.EXCEL,
}


def _save_upload(file: UploadFile, upload_dir: str) -> str:
    upload_path = Path(upload_dir)
    upload_path.mkdir(parents=True, exist_ok=True)
    ext = Path(file.filename or "").suffix.lower()
    dest = upload_path / f"{uuid.uuid4()}{ext}"
    with open(dest, "wb") as f:
        f.write(file.file.read())
    return str(dest)


@router.post("/", response_model=DocumentRead, status_code=status.HTTP_201_CREATED)
async def upload_document(
    project_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    ext = Path(file.filename or "").suffix.lower()
    doc_type = _EXT_TO_TYPE.get(ext, DocumentType.OTHER)

    settings = get_settings()
    file_path = _save_upload(file, settings.upload_dir)

    doc = Document(
        project_id=project_id,
        document_type=doc_type,
        file_path=file_path,
        original_filename=file.filename or "unknown",
        status=DocumentStatus.UPLOADED,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    from app.tasks.documents import run_document_parsing
    task = run_document_parsing.delay(doc.id)
    doc.celery_task_id = task.id
    doc.status = DocumentStatus.PARSING
    db.commit()
    db.refresh(doc)

    return doc


@router.get("/", response_model=List[DocumentRead])
def list_documents(project_id: int, db: Session = Depends(get_db)):
    from app.models.project import ExpertiseProject

    project = db.get(ExpertiseProject, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    return db.query(Document).filter(Document.project_id == project_id).all()


@router.get("/{document_id}", response_model=DocumentRead)
def get_document(project_id: int, document_id: int, db: Session = Depends(get_db)):
    doc = db.get(Document, document_id)
    if doc is None or doc.project_id != project_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.get("/{document_id}/status", response_model=DocumentStatusRead)
def get_document_status(project_id: int, document_id: int, db: Session = Depends(get_db)):
    doc = db.get(Document, document_id)
    if doc is None or doc.project_id != project_id:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(project_id: int, document_id: int, db: Session = Depends(get_db)):
    doc = db.get(Document, document_id)
    if doc is None or doc.project_id != project_id:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        os.remove(doc.file_path)
    except OSError:
        pass

    db.delete(doc)
    db.commit()
