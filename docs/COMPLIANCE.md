# Compliance

## SEC Access Rules
- 모든 요청에 `User-Agent` 포함
- 과도한 호출 금지 (기본 2 req/s)
- 429/5xx는 backoff 후 재시도
- 필요 문서만 다운로드 + 캐싱 사용

## Data & UX Disclaimers
- 공시 지연/정정/누락 가능성 존재
- 13F는 롱 포지션 중심이며 전체 익스포저를 대표하지 않을 수 있음
- 본 서비스는 투자 조언이 아님

## Security/Operations
- CIK 서버 검증 및 normalize
- CORS 제한 (개발환경 예외)
- 요청/잡 실패 로그 기록
