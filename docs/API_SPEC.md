# API Specification

Base URL: `/api`

## Health
- `GET /healthz`

## Managers
- `GET /managers?q=&limit=&offset=`
- `GET /managers/{cik}`
- `GET /managers/{cik}/portfolio`
- `GET /managers/{cik}/changes`
- `GET /managers/{cik}/signals`
- `GET /managers/{cik}/filings`
- `POST /managers/{cik}/sync`

## Jobs
- `GET /jobs/{job_id}`

## Validation
- CIK 입력은 숫자 1~10자리만 허용, 서버에서 10자리 normalize

## Sync Job Response
```json
{
  "job_id": "<celery-task-id>",
  "status": "queued"
}
```
