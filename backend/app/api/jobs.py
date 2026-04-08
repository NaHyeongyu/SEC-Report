from celery.result import AsyncResult
from fastapi import APIRouter, Depends

from app.api.deps import require_sync_admin
from app.schemas.manager import JobStatusResponse
from app.workers.celery_app import celery_app

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("/{job_id}", response_model=JobStatusResponse)
def get_job_status(job_id: str, _: None = Depends(require_sync_admin)) -> JobStatusResponse:
    result = AsyncResult(job_id, app=celery_app)
    status_value = result.status.lower()

    if result.failed():
        return JobStatusResponse(job_id=job_id, status=status_value, error=str(result.result))
    if result.successful():
        payload = result.result if isinstance(result.result, dict) else {"value": result.result}
        return JobStatusResponse(job_id=job_id, status=status_value, result=payload)
    return JobStatusResponse(job_id=job_id, status=status_value)
