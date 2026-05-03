from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings


async def generate_text(
    prompt: str,
    *,
    system_prompt: Optional[str] = None,
    temperature: float = 0.2,
    max_tokens: int = 4096,
) -> str:
    settings = get_settings()
    if not settings.yandex_gpt_folder_id:
        raise RuntimeError("YANDEX_GPT_FOLDER_ID is not configured")
    if not settings.yandex_gpt_api_key:
        raise RuntimeError("YANDEX_GPT_API_KEY is not configured in .env")

    base = (settings.yandex_gpt_base_url or "").rstrip("/")
    completion_url = (
        "%s/completion" % base
        if base
        else "https://llm.api.cloud.yandex.net/foundationModels/v1/completion"
    )

    headers = {
        "Authorization": "Api-Key %s" % settings.yandex_gpt_api_key,
        "Content-Type": "application/json",
        "x-folder-id": settings.yandex_gpt_folder_id,
    }

    messages: List[Dict[str, str]] = []
    if system_prompt:
        messages.append({"role": "system", "text": system_prompt})
    messages.append({"role": "user", "text": prompt})

    body: Dict[str, Any] = {
        "modelUri": settings.yandex_gpt_model,
        "completionOptions": {
            "stream": False,
            "temperature": temperature,
            "maxTokens": max_tokens,
        },
        "messages": messages,
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(completion_url, headers=headers, json=body)
        if resp.status_code >= 400:
            try:
                err_body = resp.json()
            except Exception:
                err_body = resp.text
            raise RuntimeError(
                "YandexGPT API error %s: %s" % (resp.status_code, err_body)
            )
        data = resp.json()

    alternatives = data.get("result", {}).get("alternatives", [])
    if not alternatives:
        return ""
    message = alternatives[0].get("message", {})
    return message.get("text", "")
