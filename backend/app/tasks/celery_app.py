from celery import Celery

from app.core.config import get_settings


def make_celery() -> Celery:
    settings = get_settings()
    app = Celery(
        "ai_edu_expert",
        broker=settings.celery_broker_url,
        backend=settings.celery_result_backend,
        include=[
            "app.tasks.transcription",
            "app.tasks.analysis",
            "app.tasks.documents",
        ],
    )
    app.conf.update(
        task_serializer="json",
        result_serializer="json",
        accept_content=["json"],
        timezone="Europe/Moscow",
        enable_utc=True,
        task_track_started=True,
        # solo pool required on Windows (no fork); heartbeat=0 prevents RabbitMQ
        # from closing the connection during long-running tasks (transcription > 30 min)
        worker_pool="solo",
        broker_heartbeat=0,
        task_acks_late=False,
        task_reject_on_worker_lost=False,
        broker_connection_retry_on_startup=True,
        broker_transport_options={
            "confirm_publish": True,
        },
        task_routes={
            "transcription.run": {"queue": "transcription"},
            "analysis.run":      {"queue": "analysis"},
            "documents.parse":   {"queue": "analysis"},
        },
        task_default_queue="analysis",
    )
    return app


celery_app = make_celery()
