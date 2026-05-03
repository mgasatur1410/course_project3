import logging

from app.tasks.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, name="documents.parse")
def run_document_parsing(self, document_id: int) -> dict:
    from app.core.database import SessionLocal
    from app.models.document import Document, DocumentStatus
    from app.services.document_parser import parse_document

    db = SessionLocal()
    try:
        doc = db.get(Document, document_id)
        if doc is None:
            logger.error("Document %s not found", document_id)
            return {"status": "error", "message": "not found"}

        doc.status = DocumentStatus.PARSING
        db.commit()

        logger.info("Parsing document %s: %s", document_id, doc.file_path)
        text = parse_document(doc.file_path)

        doc.extracted_text = text
        doc.status = DocumentStatus.PARSED
        db.commit()

        from app.services.project_status import update_project_status
        update_project_status(db, doc.project_id)

        logger.info("Document %s parsed, %d chars", document_id, len(text))
        return {"status": "ok", "document_id": document_id, "chars": len(text)}

    except Exception as exc:
        logger.exception("Parsing failed for document %s", document_id)
        try:
            doc = db.get(Document, document_id)
            if doc:
                doc.status = DocumentStatus.ERROR
                doc.error_message = str(exc)
                db.commit()
        except Exception:
            pass
        raise

    finally:
        db.close()
