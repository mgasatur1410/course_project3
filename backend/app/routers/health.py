from fastapi import APIRouter


router = APIRouter(tags=["service"])


@router.get("/health")
async def healthcheck() -> dict:
    return {"status": "ok"}


@router.get("/tasks/{task_id}/status")
async def task_status(task_id: str) -> dict:
    from app.tasks.celery_app import celery_app

    result = celery_app.AsyncResult(task_id)
    response: dict = {"task_id": task_id, "state": result.state}

    if result.state == "PROGRESS" and isinstance(result.info, dict):
        response["step"] = result.info.get("step", "")
        response["detail"] = result.info.get("detail", "")
    elif result.state == "SUCCESS":
        response["step"] = "done"
        response["detail"] = "Готово"

    return response

