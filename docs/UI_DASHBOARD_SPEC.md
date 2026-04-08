# UI Dashboard Spec

## Routes
- `/managers`
  - 검색(이름/CIK), 마지막 동기화 시각, 마지막 13F 분기
- `/managers/[cik]`
  - 요약 카드: last 13F, holdings count, total value, top1 weight, signal counts
  - 탭: Portfolio / Changes / Signals / Filings

## Portfolio Tab
- Top holdings 테이블
- Top 10 집중도 Pie chart
- 분기별 총가치 Line chart

## Changes Tab
- 이전 분기 대비 NEW / INCREASED / REDUCED / CLOSED

## Signals Tab
- Form 4 + 13D/G 이벤트 리스트

## Filings Tab
- formType, filingDate, accessionNumber, edgarUrl

## Sync UX
- Sync 버튼 클릭 시 작업 enqueue
- `/api/jobs/{job_id}` 폴링으로 queued/running/success/failure 표시
