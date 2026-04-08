# Architecture

## Components
- Frontend: Next.js App Router, TanStack Query/Table, Recharts
- Backend API: FastAPI + SQLAlchemy
- DB: PostgreSQL
- Queue/Cache: Redis
- Worker/Scheduler: Celery + Celery Beat

## Data Flow
1. UI `POST /api/managers/{cik}/sync`
2. FastAPI가 Celery 작업 enqueue
3. Worker가 SEC submissions/filing 문서를 수집 및 파싱
4. PostgreSQL에 filings/holdings/signals 저장
5. UI는 `/api/jobs/{job_id}` 폴링 후 완료 시 데이터 재조회

## SEC Access Safeguards
- `SEC_USER_AGENT` 필수
- 내부 rate limiter 기본 2 req/s
- 429/5xx exponential backoff
- Redis 기반 응답 캐시 + ETag/Last-Modified 재검증
