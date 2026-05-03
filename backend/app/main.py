from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.routers import health, projects, interviews, documents, analysis, reports


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="AI Expert for Educational Programs",
        version="0.2.0",
        description="ИИ-эксперт образовательных программ. Транскрипция (Whisper large-v3 + pyannote) и анализ (YandexGPT).",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router, prefix="/api")
    app.include_router(projects.router, prefix="/api")
    app.include_router(interviews.router, prefix="/api")
    app.include_router(documents.router, prefix="/api")
    app.include_router(analysis.router, prefix="/api")
    app.include_router(reports.router, prefix="/api")

    @app.get("/")
    async def root() -> dict:
        return {"status": "ok", "env": settings.app_env, "version": "0.2.0"}

    return app


app = create_app()
