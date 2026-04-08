# SEC Data Sources

## Endpoints
- Submissions: `https://data.sec.gov/submissions/CIK{cik}.json`
- Filing index: `https://www.sec.gov/Archives/edgar/data/{cik}/{accessionNoDash}/index.json`
- Filing document XML: `.../{filename}`

## Forms
- Portfolio: `13F-HR`, `13F-HR/A`
- Insider: `4`, `4/A`
- Beneficial ownership: `SC 13D`, `SC 13D/A`, `SC 13G`, `SC 13G/A`

## Data Quality Rules
- CIK 10자리 zero-pad 저장
- accession 원본(with dash) + no-dash 모두 저장
- 13F 값 단위:
  - `value_raw`: 원문 숫자
  - `value_usd`: 2023-01-03 이전 filing은 *1000 적용

## Rate Limit Guidance
- SEC 권고를 준수해 10 req/s 이하
- 본 구현 기본값: 2 req/s
