# 금융 SaaS 밝은 테마 디자인 시스템 (Light-First Refactor)

## 1. 목표 및 방향
- 무드: Clean / Professional / Airy / Data-first / Institutional Modern
- 핵심 원칙:
  - 완전 흰색 배경 대신 밝은 블루그레이 베이스 사용
  - 과도한 그라데이션/형광 색상 제거
  - 데이터 가독성(텍스트/테이블/차트) 우선
  - 브랜드 컬러로 시각 계층 통일

## 2. Before / After 색상 구조

### Before (문제)
- 다크 중심 배경과 강한 그림자 사용
- 상태/강조 색상이 분산되어 일관성 부족
- 테이블/차트 대비가 낮아 숫자 스캔 속도 저하

### After (개선)
- Light-first 토큰 기반 시스템으로 전환
- `요약(KPI) → 시각화 → 상세 테이블 → 원문 링크` 흐름에서 일관된 계층
- 카드/테이블/모달 hover/active 스타일 표준화
- 상태 표시는 `색 + 아이콘` 병행 (접근성 강화)

## 3. 컬러 토큰 목록

### Base
- `--bg-primary: #F5F7FA`
- `--bg-secondary: #EEF2F7`

### Surface
- `--card-bg: #FFFFFF`
- `--card-border: #E5EAF0`
- `--card-hover: #F9FBFD`
- Shadow: `0 4px 16px rgba(16,24,40,0.05)`

### Brand
- `--brand-primary: #2563EB`
- `--brand-accent: #3B82F6`

### Signal
- `--signal-new: #16A34A`
- `--signal-up: #22C55E`
- `--signal-down: #F59E0B`
- `--signal-exit: #DC2626`

### Text
- `--text-primary: #0F172A`
- `--text-secondary: #334155`
- `--text-muted: #64748B`

### Table
- `--table-head: #F8FAFC`
- `--row-hover: #F1F5F9`

## 4. Tailwind 매핑 원칙
- CSS 변수 기반 `rgb(var(--token-rgb) / <alpha-value>)`로 매핑
- 주요 semantic color:
  - `background`, `foreground`, `card`, `border`
  - `primary`, `brand-accent`
  - `muted`, `muted-foreground`, `text-secondary`
  - `table-head`, `row-hover`
  - `signal-new/up/down/exit`
- 결과:
  - 컴포넌트에서 hex 하드코딩 최소화
  - 알파 조절/상태 표현 일관성 확보

## 5. 컴포넌트 적용 가이드

### KPI 카드
- 숫자: `text-primary`(brand primary)
- 배경: `bg-card`, 경계: `border-border`
- hover: `hover:border-brand-accent/10`, `hover:bg-card-hover`

### Crowded Trade 테이블
- 헤더: `bg-table-head`
- 행 hover: `hover:bg-row-hover`
- 보유 기관 수: `text-primary` 강조

### 기관 카드
- 상단 2px accent line (`bg-primary`)
- QoQ 증감은 signal color + 방향 아이콘(상승/하락/보합)

### 차트
- 도넛/바는 브랜드 블루 계열 5단계 팔레트 사용
- signal color는 차트 분포색으로 직접 사용하지 않음(의미 충돌 방지)

## 6. 접근성 규칙
- 본문 대비 최소 4.5:1 기준
- 상태표현은 색상 단독 사용 금지 (`icon + label + color`)
- 작은 텍스트 최소 13px (`.text-xs` 기준 상향)
- 빈 상태는 설명 + 원문 링크 CTA 제공

## 7. 빈 상태(Empty State) UX
- 공통 `EmptyState` 컴포넌트 사용
- 구성:
  - 중립 아이콘
  - 왜 비었는지 설명 텍스트 (`text-muted`)
  - 원문 공시 링크 버튼 (`brand-primary`)
- 적용 위치:
  - Home quick tables
  - Managers crowded/modal
  - Manager detail tabs (Portfolio/Changes/Signals/Filings)
  - Stock detail sections

## 8. 다크모드 확장 전략

### 전략
- Semantic token 구조 유지, 값만 theme scope에서 교체
- `:root`는 light 기본값, `[data-theme="dark"]` 또는 `.dark`에서 dark token override

### 적용 단계
1. 현재 token 이름을 그대로 유지하고 dark set만 추가
2. 차트 팔레트도 `--chart-1..n` 식 토큰화
3. 라이트/다크 모두 대비 자동 검증(시각 회귀 테스트 권장)
4. 사용자 설정 + 시스템 설정(`prefers-color-scheme`) 동시 지원

### 기대 효과
- 컴포넌트 재작성 없이 테마 전환 가능
- 금융 데이터 가독성/일관성 유지하며 브랜드 확장 가능
