import os
from functools import lru_cache
from typing import Optional

from pydantic import BaseModel
from dotenv import load_dotenv


load_dotenv()


class Settings(BaseModel):
    app_env: str = os.getenv("APP_ENV", "dev")
    app_host: str = os.getenv("APP_HOST", "0.0.0.0")
    app_port: int = int(os.getenv("APP_PORT", "8000"))

    db_url: str = os.getenv("DB_URL", "sqlite:///./ai_edu_expert.db")

    yandex_gpt_base_url: str = os.getenv(
        "YANDEX_GPT_BASE_URL",
        "https://llm.api.cloud.yandex.net/foundationModels/v1"
    )
    yandex_gpt_api_key: Optional[str] = os.getenv("YANDEX_GPT_API_KEY")
    yandex_gpt_folder_id: Optional[str] = os.getenv("YANDEX_GPT_FOLDER_ID")
    yandex_gpt_model: str = os.getenv("YANDEX_GPT_MODEL", "")

    whisper_model: str = os.getenv("WHISPER_MODEL", "large-v3")

    celery_broker_url: str = os.getenv(
        "CELERY_BROKER_URL", "amqp://guest:guest@localhost:5672//"
    )
    celery_result_backend: str = os.getenv(
        "CELERY_RESULT_BACKEND", "redis://localhost:6379/0"
    )

    upload_dir: str = os.getenv("UPLOAD_DIR", "./uploads")


@lru_cache
def get_settings() -> Settings:
    return Settings()
