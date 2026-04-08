# Dev Runbook

## Prerequisites
- Docker + Docker Compose
- Node.js 20+
- Python 3.11+

## Quick Start
1. `cp .env.example .env`
2. `.env`의 `SEC_USER_AGENT`를 실제 연락처 정보로 수정
3. `make up`
4. Frontend: `http://localhost:3000`
5. Backend API: `http://localhost:8000/api`

## Manual Sync
- 상세 페이지에서 Sync 버튼 클릭
- Job 상태는 자동 폴링

## Tests
- `make test`

## Shutdown
- `make down`
