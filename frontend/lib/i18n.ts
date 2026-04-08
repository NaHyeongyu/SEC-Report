export type AppLanguage = "ko" | "en";

export const APP_LANGUAGE_STORAGE_KEY = "investment.app.language";

export function parseLanguage(value: string | null | undefined): AppLanguage | null {
  if (value === "ko" || value === "en") {
    return value;
  }
  return null;
}

export function resolvePreferredLanguage(locale: string | undefined): AppLanguage {
  if ((locale ?? "").toLowerCase().startsWith("ko")) {
    return "ko";
  }
  return "en";
}

export const messages = {
  ko: {
    common: {
      language: "언어",
      ko: "한국어",
      en: "영어",
      total: "전체",
      notAvailable: "N/A",
      open: "열기",
      viewSource: "원문 보기",
      noDataTitle: "표시할 데이터가 없습니다.",
      newTag: "신규",
      notInvestmentAdvice: "본 서비스는 정보 제공 목적이며 투자 자문 또는 매매 추천이 아닙니다."
    },
    navigation: {
      home: "홈",
      managers: "운용사",
      superInvestors: "수퍼투자자",
      admin: "관리자",
      compare: "포트폴리오 비교",
      compareAction: "비교하기",
      brandTitle: "SEC데이터 기반 자산 운용사 포트폴리오",
      tagline: "공시 기반 포트폴리오 추적"
    },
    homePage: {
      badge: "SEC Disclosure Dashboard",
      title: "기관 자금 흐름을 한눈에 읽는 전략 대시보드",
      subtitle: "미국 13F 공시를 기준으로, 기관들의 공통 보유·신규 유입·집중도 패턴을 빠르게 파악할 수 있습니다.",
      ctaExplore: "운용사 탐색 시작",
      cta13fOnly: "13F 있는 운용사만 보기",
      reportPeriodLabel: "기준 분기",
      loading: "데이터 불러오는 중...",
      failed: "데이터 조회 실패",
      overview: {
        title: "Global Overview",
        subtitle: "시장 전체 기관 포지션의 현재 분기 요약",
        cards: {
          totalInstitutions: "총 기관 수",
          totalValue: "총 13F 자산 가치",
          avgHoldings: "평균 보유 종목 수",
          topCrowdedStock: "가장 많이 보유된 종목",
          newEntries: "이번 분기 신규 편입 수"
        }
      },
      crowded: {
        title: "Crowded Trade",
        subtitle: "기관들이 공통으로 보유한 종목",
        columns: {
          stock: "종목",
          holders: "보유 기관 수",
          avgWeight: "평균 비중",
          deltaHolders: "기관 수 증감"
        },
        empty: "선택 분기에 Crowded 데이터가 없습니다."
      },
      inflow: {
        title: "신규 편입 급증 종목",
        subtitle: "전분기 대비 신규 진입 기관이 많은 종목",
        columns: {
          stock: "종목",
          newInstitutions: "신규 기관 수",
          avgWeight: "평균 비중"
        },
        empty: "신규 편입 급증 데이터가 없습니다."
      },
      concentration: {
        title: "기관 집중도 랭킹",
        subtitle: "Top5 비중 기준으로 먼저 볼 기관을 선별",
        columns: {
          manager: "기관",
          style: "성향",
          top5: "Top5 집중도",
          holdings: "보유 종목 수",
          totalValue: "총 가치",
          action: "분석"
        },
        style: {
          focused: "집중형",
          balanced: "균형형",
          diversified: "분산형"
        }
      },
      analyze: "분석하기",
      emptyConcentration: "기관 집중도 데이터가 없습니다."
    },
    managersPage: {
      title: "운용사 탐색",
      subtitle: "이름 또는 CIK로 검색하고, 13F 유무/정렬 기준으로 빠르게 찾아보세요.",
      searchLabel: "이름 또는 CIK",
      searchPlaceholder: "예: Berkshire 또는 1067983",
      loading: "운용사 목록 불러오는 중...",
      failed: "운용사 목록 조회 실패",
      empty: "조건에 맞는 운용사가 없습니다.",
      stats: {
        total: "조회된 운용사",
        with13f: "13F 보유 운용사",
        currentFilter: "현재 필터"
      },
      filters: {
        only13f: "13F만",
        allManagers: "전체",
        sortLabel: "정렬",
        sortSync: "최근 동기화 순",
        sortPeriod: "최근 13F 분기 순",
        sortName: "이름순"
      },
      card: {
        has13f: "13F 있음",
        no13f: "13F 없음",
        last13f: "최근 13F 분기",
        lastSynced: "최근 동기화"
      }
    },
    superInvestorsPage: {
      title: "수퍼투자자 목록",
      subtitle: "운용사 전체 대시보드와 분리된 관심 투자자 목록입니다.",
      loading: "수퍼투자자 목록 불러오는 중...",
      failed: "수퍼투자자 목록 조회 실패",
      syncAll: "전체 Sync",
      syncOne: "Sync",
      enqueued: "큐 등록됨",
      searchPlaceholder: "이름 또는 CIK 검색",
      cards: {
        configured: "설정된 수퍼투자자",
        withData: "데이터 연결됨",
        noData: "아직 미동기화"
      },
      table: {
        manager: "운용사",
        cik: "CIK",
        last13f: "최근 13F",
        lastSynced: "최근 동기화",
        action: "동작",
        openDetail: "상세"
      }
    },
    adminPage: {
      title: "관리자 콘솔",
      subtitle: "관리자 아이디/비밀번호로 로그인 후 수동 동기화를 실행합니다.",
      auth: {
        title: "관리자 로그인",
        description: "환경변수에 설정한 ADMIN_USERNAME / ADMIN_PASSWORD로 로그인하세요.",
        idPlaceholder: "관리자 아이디",
        passwordPlaceholder: "비밀번호",
        login: "로그인",
        loggingIn: "로그인 중...",
        logout: "로그아웃",
        statusTitle: "로그인 상태",
        checkingSession: "세션 확인 중...",
        notLoggedIn: "로그인되지 않았습니다.",
        loggedInAs: "로그인 계정",
        missingCredentials: "아이디와 비밀번호를 입력하세요.",
        loginRequired: "관리자 로그인이 필요합니다. /admin에서 로그인해 주세요.",
        sessionExpired: "세션이 만료되었습니다. 다시 로그인해 주세요."
      },
      actions: {
        title: "동기화 실행",
        description: "전체 Sync 또는 특정 CIK Sync를 수동으로 실행할 수 있습니다.",
        syncAll: "전체 Sync 실행",
        syncOne: "개별 Sync 실행",
        syncing: "동기화 요청 중...",
        cikPlaceholder: "예: 0001067983",
        cikRequired: "CIK를 입력하세요.",
        configuredCount: "설정된 수퍼투자자 수"
      },
      jobs: {
        title: "작업 상태",
        description: "큐에 등록한 작업 상태를 자동으로 갱신합니다.",
        empty: "아직 등록된 작업이 없습니다.",
        columns: {
          jobId: "Job ID",
          cik: "CIK",
          status: "상태",
          updated: "갱신 시각",
          error: "오류"
        }
      }
    },
    comparePage: {
      title: "내 포트폴리오 유사도 비교",
      subtitle: "입력한 포트폴리오를 운용사/수퍼투자자와 비교해 유사도를 확인합니다.",
      input: {
        title: "내 포트폴리오",
        searchLabel: "종목 검색",
        searchPlaceholder: "예: Apple, Microsoft, 037833100",
        searchLoading: "검색 중...",
        searchEmpty: "검색 결과가 없습니다.",
        add: "추가",
        selectedTitle: "선택된 종목",
        selectedEmpty: "검색해서 종목을 추가해 주세요.",
        stockColumn: "종목",
        scopeLabel: "비교 범위",
        scopeAll: "전체 운용사",
        scopeSuper: "수퍼투자자만",
        periodLabel: "기준 분기",
        targetCikLabel: "특정 CIK (선택)",
        targetCikPlaceholder: "예: 0001067983,0001336528",
        limitLabel: "결과 개수",
        matchLimitLabel: "겹치는 종목 표시",
        weight: "비중(%)",
        remove: "삭제",
        actionColumn: "동작",
        weightSum: "입력 비중 합계",
        errorNeedHolding: "선택 종목의 비중을 1개 이상 입력해 주세요.",
        run: "비교 실행",
        running: "비교 중..."
      },
      result: {
        title: "비교 결과",
        loading: "결과 불러오는 중...",
        empty: "비교 가능한 결과가 없습니다.",
        unresolved: "매칭되지 않은 입력",
        summary: "입력 {input}개 중 {resolved}개를 매칭했습니다. 후보 {candidates}개 대상",
        columns: {
          rank: "순위",
          manager: "비교 대상",
          similarity: "유사도",
          overlap: "공통 비중",
          cosine: "코사인",
          jaccard: "자카드",
          matched: "겹친 종목",
          action: "상세"
        },
        openDetail: "열기",
        noOverlap: "겹치는 종목 없음"
      }
    },
    marketDashboard: {
      title: "기관 자금 흐름 대시보드",
      subtitle: "요약 → 시각화 → 상세 → 원문 링크",
      summary: {
        totalManagers: "총 기관 수",
        totalValue: "총 13F 가치",
        mostHeld: "가장 많이 보유된 종목",
        newEntries: "이번 분기 신규 편입"
      },
      controls: {
        valueDesc: "가치순",
        qoqDesc: "증감률순",
        concentrationDesc: "집중도순",
        name: "이름순"
      },
      crowded: {
        title: "Crowded Trade",
        openTopStock: "Top 종목 열기",
        loading: "Crowded 데이터 불러오는 중...",
        empty: "선택 분기에 Crowded 데이터가 없습니다.",
        stock: "종목",
        holders: "보유 기관 수",
        avgWeight: "평균 비중"
      },
      cards: {
        comparing: "비교중",
        compare: "비교",
        totalValue: "총 가치",
        top5: "Top5 집중도",
        qoq: "전분기 대비",
        topHoldings: "상위 보유 종목"
      },
      comparePanel: {
        title: "기관 비교",
        loading: "불러오는 중...",
        failed: "조회 실패",
        totalValue: "총 가치",
        holdings: "보유 종목 수",
        top5: "Top5 집중도",
        qoq: "전분기 대비"
      },
      stockModal: {
        title: "종목 집중도",
        loading: "보유 기관 불러오는 중...",
        failed: "보유 기관 조회 실패",
        empty: "이 분기 보유 기관 데이터가 없습니다.",
        holders: "보유 기관",
        weight: "비중",
        value: "가치",
        openDetail: "종목 상세 열기"
      },
      pagination: {
        prev: "이전",
        next: "다음"
      }
    },
    stockDetail: {
      back: "대시보드로 돌아가기",
      loading: "종목 데이터 불러오는 중...",
      failed: "종목 상세 조회 실패",
      summary: {
        holders: "보유 기관 수",
        totalValue: "총 가치",
        avgWeight: "평균 비중",
        newEntries: "신규 진입 기관",
        closed: "청산 기관"
      },
      sections: {
        holders: "기관별 보유 비중",
        trend: "보유 기관 수 추이",
        newEntries: "최근 신규 진입",
        closed: "최근 청산"
      },
      table: {
        manager: "기관",
        weight: "비중",
        value: "가치"
      },
      empty: {
        holders: "이 분기에 보유 기관 데이터가 없습니다.",
        trend: "추이 데이터가 없습니다.",
        newEntries: "이번 분기 신규 진입이 없습니다.",
        closed: "이번 분기 청산이 없습니다."
      }
    },
    managerDetail: {
      backToManagers: "운용사 목록",
      backToSuperInvestors: "수퍼투자자 목록",
      cik: "CIK",
      queueing: "큐에 등록 중...",
      sync: "동기화",
      jobPrefix: "작업",
      queued: "대기중",
      tabs: {
        portfolio: "포트폴리오",
        changes: "변동",
        signals: "시그널",
        filings: "공시"
      },
      summary: {
        last13f: "최근 13F",
        holdings: "보유 종목 수",
        total13fValue: "13F 총가치",
        top1Weight: "Top1 비중",
        top5Weight: "Top5 비중",
        qoqDelta: "전분기 대비",
        form4Signals: "Form 4 시그널",
        thirteenDGSignals: "13D/G 시그널"
      },
      notices: {
        disclosedHoldings: "표시되는 포트폴리오는 공시(13F) 기준 공개 보유 내역입니다.",
        no13f: "이 엔티티는 현재 표시 가능한 13F 보유 데이터가 없습니다. 공시 탭에서 원문을 확인하세요."
      },
      portfolio: {
        loading: "포트폴리오 불러오는 중...",
        empty: "포트폴리오 데이터가 없습니다.",
        emptyHint: "분기 선택을 바꾸거나 동기화를 다시 시도해 보세요.",
        title: "포트폴리오",
        holdingsAndValueSuffix: "종목",
        periodLabel: "기준 분기",
        showTop10: "Top10만 보기",
        showExpanded: "상세 확장"
      },
      charts: {
        top10Concentration: "전체 종목 집중도 (0.7% 미만 ETC)",
        etcLabel: "ETC",
        quarterlyTotalValue: "분기별 총가치",
        top10WeightsBar: "Top10 비중 바차트"
      },
      holdingsTable: {
        issuer: "종목",
        ticker: "티커/키",
        class: "종류",
        cusip: "CUSIP",
        shares: "주식 수",
        valueUsd: "가치 (USD, M)",
        pctOfPortfolio: "포트폴리오 비중",
        delta: "전분기 대비",
        status: "상태"
      },
      changeSummary: {
        title: "변화 요약",
        newCount: "신규 편입",
        closedCount: "완전 청산",
        topIncreased: "증가 상위 5",
        topReduced: "감소 상위 5"
      },
      changes: {
        title: "분기 변동",
        loading: "변동 데이터 불러오는 중...",
        empty: "선택한 분기의 변동 데이터가 없습니다.",
        columns: {
          issuer: "종목",
          cusip: "CUSIP",
          type: "유형",
          prev: "이전",
          current: "현재",
          delta: "증감"
        },
        changeType: {
          NEW: "신규",
          INCREASED: "증가",
          REDUCED: "감소",
          CLOSED: "청산",
          UNCHANGED: "변동없음"
        }
      },
      signals: {
        title: "최근 시그널",
        loading: "시그널 불러오는 중...",
        empty: "시그널 데이터가 없습니다.",
        openSecFiling: "SEC 공시 열기"
      },
      filings: {
        title: "공시 이력",
        loading: "공시 불러오는 중...",
        empty: "공시 이력이 없습니다.",
        columns: {
          form: "양식",
          filingDate: "공시일",
          accession: "접수번호",
          secUrl: "SEC 링크"
        }
      },
      loading: "운용사 정보 불러오는 중...",
      failed: "운용사 조회 실패",
      unavailable: "운용사 데이터가 없습니다."
    }
  },
  en: {
    common: {
      language: "Language",
      ko: "Korean",
      en: "English",
      total: "Total",
      notAvailable: "N/A",
      open: "Open",
      viewSource: "Open Source Filing",
      noDataTitle: "No data available.",
      newTag: "NEW",
      notInvestmentAdvice: "This service is for information purposes only and is not investment advice."
    },
    navigation: {
      home: "Home",
      managers: "Managers",
      superInvestors: "Super Investors",
      admin: "Admin",
      compare: "Portfolio Compare",
      compareAction: "Compare",
      brandTitle: "SEC-Based Asset Manager Portfolio",
      tagline: "Disclosure-based Portfolio Tracking"
    },
    homePage: {
      badge: "SEC Disclosure Dashboard",
      title: "Strategic Dashboard for Institutional Capital Flow",
      subtitle: "Track crowded positions, new inflows, and concentration behavior using 13F disclosures.",
      ctaExplore: "Explore Managers",
      cta13fOnly: "Show 13F Managers",
      reportPeriodLabel: "Reference Quarter",
      loading: "Loading data...",
      failed: "Failed to load data",
      overview: {
        title: "Global Overview",
        subtitle: "Current-quarter snapshot across all institutions",
        cards: {
          totalInstitutions: "Total Institutions",
          totalValue: "Total 13F Value",
          avgHoldings: "Avg Holdings per Manager",
          topCrowdedStock: "Most Held Stock",
          newEntries: "New Entries This Quarter"
        }
      },
      crowded: {
        title: "Crowded Trade",
        subtitle: "Stocks commonly held across institutions",
        columns: {
          stock: "Stock",
          holders: "Holders",
          avgWeight: "Avg Weight",
          deltaHolders: "Holder Delta"
        },
        empty: "No crowded-trade data for the selected quarter."
      },
      inflow: {
        title: "New Inflow Leaders",
        subtitle: "Stocks with the highest number of new institutional entrants",
        columns: {
          stock: "Stock",
          newInstitutions: "New Institutions",
          avgWeight: "Avg Weight"
        },
        empty: "No new-inflow surge data."
      },
      concentration: {
        title: "Manager Concentration Ranking",
        subtitle: "Prioritize managers by Top5 concentration",
        columns: {
          manager: "Manager",
          style: "Style",
          top5: "Top5 Concentration",
          holdings: "Holdings",
          totalValue: "Total Value",
          action: "Action"
        },
        style: {
          focused: "Focused",
          balanced: "Balanced",
          diversified: "Diversified"
        }
      },
      analyze: "Analyze",
      emptyConcentration: "No manager concentration data."
    },
    managersPage: {
      title: "Manager Explorer",
      subtitle: "Search by name/CIK and quickly filter or sort by 13F availability.",
      searchLabel: "Name or CIK",
      searchPlaceholder: "e.g. Berkshire or 1067983",
      loading: "Loading managers...",
      failed: "Failed to load managers",
      empty: "No managers match your filter.",
      stats: {
        total: "Managers Returned",
        with13f: "Managers with 13F",
        currentFilter: "Current Filter"
      },
      filters: {
        only13f: "13F only",
        allManagers: "All",
        sortLabel: "Sort",
        sortSync: "Latest sync",
        sortPeriod: "Latest 13F quarter",
        sortName: "Name"
      },
      card: {
        has13f: "13F available",
        no13f: "No 13F",
        last13f: "Last 13F quarter",
        lastSynced: "Last synced"
      }
    },
    superInvestorsPage: {
      title: "Super Investor List",
      subtitle: "A focused watchlist separated from the full manager dashboard.",
      loading: "Loading super investors...",
      failed: "Failed to load super investors",
      syncAll: "Sync All",
      syncOne: "Sync",
      enqueued: "Enqueued",
      searchPlaceholder: "Search by name or CIK",
      cards: {
        configured: "Configured",
        withData: "With Data",
        noData: "Not Synced Yet"
      },
      table: {
        manager: "Manager",
        cik: "CIK",
        last13f: "Last 13F",
        lastSynced: "Last Synced",
        action: "Action",
        openDetail: "Detail"
      }
    },
    adminPage: {
      title: "Admin Console",
      subtitle: "Sign in with admin ID/password and run manual sync operations.",
      auth: {
        title: "Admin Login",
        description: "Use ADMIN_USERNAME / ADMIN_PASSWORD configured in backend environment.",
        idPlaceholder: "Admin ID",
        passwordPlaceholder: "Password",
        login: "Log In",
        loggingIn: "Logging in...",
        logout: "Log Out",
        statusTitle: "Session Status",
        checkingSession: "Checking session...",
        notLoggedIn: "You are not logged in.",
        loggedInAs: "Logged in as",
        missingCredentials: "Please enter ID and password.",
        loginRequired: "Admin login is required. Please log in at /admin.",
        sessionExpired: "Your session expired. Please log in again."
      },
      actions: {
        title: "Run Sync",
        description: "Run full sync or a single CIK sync manually.",
        syncAll: "Run Sync All",
        syncOne: "Run Single Sync",
        syncing: "Submitting sync...",
        cikPlaceholder: "e.g. 0001067983",
        cikRequired: "Please enter a CIK.",
        configuredCount: "Configured super investors"
      },
      jobs: {
        title: "Job Status",
        description: "Queued jobs are polled and updated automatically.",
        empty: "No jobs queued yet.",
        columns: {
          jobId: "Job ID",
          cik: "CIK",
          status: "Status",
          updated: "Updated",
          error: "Error"
        }
      }
    },
    comparePage: {
      title: "Portfolio Similarity Compare",
      subtitle: "Compare your portfolio against managers or super investors using holdings overlap.",
      input: {
        title: "Your Portfolio",
        searchLabel: "Stock Search",
        searchPlaceholder: "e.g. Apple, Microsoft, 037833100",
        searchLoading: "Searching...",
        searchEmpty: "No stocks found.",
        add: "Add",
        selectedTitle: "Selected Holdings",
        selectedEmpty: "Search and add holdings.",
        stockColumn: "Stock",
        scopeLabel: "Scope",
        scopeAll: "All Managers",
        scopeSuper: "Super Investors Only",
        periodLabel: "Quarter",
        targetCikLabel: "Target CIKs (optional)",
        targetCikPlaceholder: "e.g. 0001067983,0001336528",
        limitLabel: "Result Limit",
        matchLimitLabel: "Overlap Rows",
        weight: "Weight(%)",
        remove: "Remove",
        actionColumn: "Action",
        weightSum: "Total Input Weight",
        errorNeedHolding: "Please add at least one holding with positive weight.",
        run: "Run Compare",
        running: "Comparing..."
      },
      result: {
        title: "Comparison Result",
        loading: "Loading results...",
        empty: "No comparable managers found.",
        unresolved: "Unmatched Inputs",
        summary: "Resolved {resolved} of {input} holdings across {candidates} candidates",
        columns: {
          rank: "Rank",
          manager: "Manager",
          similarity: "Similarity",
          overlap: "Overlap",
          cosine: "Cosine",
          jaccard: "Jaccard",
          matched: "Matched",
          action: "Detail"
        },
        openDetail: "Open",
        noOverlap: "No overlapping holdings"
      }
    },
    marketDashboard: {
      title: "Institution Flow Dashboard",
      subtitle: "Summary → Visualization → Detail → Filing Link",
      summary: {
        totalManagers: "Total Managers",
        totalValue: "Total 13F Value",
        mostHeld: "Most Held Stock",
        newEntries: "New Entries This Quarter"
      },
      controls: {
        valueDesc: "Value Desc",
        qoqDesc: "QoQ Desc",
        concentrationDesc: "Concentration Desc",
        name: "Name"
      },
      crowded: {
        title: "Crowded Trade",
        openTopStock: "Open Top Stock",
        loading: "Loading crowded trades...",
        empty: "No crowded trade data for selected quarter.",
        stock: "Stock",
        holders: "Holders",
        avgWeight: "Avg Weight"
      },
      cards: {
        comparing: "Comparing",
        compare: "Compare",
        totalValue: "Total Value",
        top5: "Top5 Concentration",
        qoq: "QoQ Delta",
        topHoldings: "Top Holdings"
      },
      comparePanel: {
        title: "Manager Compare",
        loading: "Loading...",
        failed: "Failed to load",
        totalValue: "Total Value",
        holdings: "Holdings",
        top5: "Top5",
        qoq: "QoQ"
      },
      stockModal: {
        title: "Stock Focus",
        loading: "Loading holders...",
        failed: "Failed to load holders.",
        empty: "No holder data available for this quarter.",
        holders: "Manager",
        weight: "Weight",
        value: "Value",
        openDetail: "Open Stock Detail"
      },
      pagination: {
        prev: "Prev",
        next: "Next"
      }
    },
    stockDetail: {
      back: "Back to Dashboard",
      loading: "Loading stock dashboard...",
      failed: "Failed to load stock detail.",
      summary: {
        holders: "Holder Count",
        totalValue: "Total Value",
        avgWeight: "Avg Weight",
        newEntries: "New Entrants",
        closed: "Closed"
      },
      sections: {
        holders: "Institution Holders",
        trend: "Holder Count Trend",
        newEntries: "Recent New Entrants",
        closed: "Recent Exits"
      },
      table: {
        manager: "Manager",
        weight: "Weight",
        value: "Value"
      },
      empty: {
        holders: "No holder data available for this quarter.",
        trend: "No trend points.",
        newEntries: "No new entrants for this quarter.",
        closed: "No full exits for this quarter."
      }
    },
    managerDetail: {
      backToManagers: "Managers",
      backToSuperInvestors: "Super Investors",
      cik: "CIK",
      queueing: "Queueing...",
      sync: "Sync",
      jobPrefix: "Job",
      queued: "queued",
      tabs: {
        portfolio: "Portfolio",
        changes: "Changes",
        signals: "Signals",
        filings: "Filings"
      },
      summary: {
        last13f: "Last 13F",
        holdings: "Holdings",
        total13fValue: "Total 13F Value",
        top1Weight: "Top1 Weight",
        top5Weight: "Top5 Weight",
        qoqDelta: "QoQ Delta",
        form4Signals: "Form 4 Signals",
        thirteenDGSignals: "13D/G Signals"
      },
      notices: {
        disclosedHoldings: "The portfolio shown here reflects publicly disclosed 13F holdings.",
        no13f: "No usable 13F holdings are currently available for this entity. Please check filings."
      },
      portfolio: {
        loading: "Loading portfolio...",
        empty: "No portfolio data.",
        emptyHint: "Try another quarter or run sync again.",
        title: "Portfolio",
        holdingsAndValueSuffix: "holdings",
        periodLabel: "Quarter",
        showTop10: "Top10 only",
        showExpanded: "Expand table"
      },
      charts: {
        top10Concentration: "All Holdings Concentration (ETC for <0.7%)",
        etcLabel: "ETC",
        quarterlyTotalValue: "Quarterly Total Value",
        top10WeightsBar: "Top10 Weight Bars"
      },
      holdingsTable: {
        issuer: "Issuer",
        ticker: "Ticker/Key",
        class: "Class",
        cusip: "CUSIP",
        shares: "Shares",
        valueUsd: "Value (USD, M)",
        pctOfPortfolio: "% of Portfolio",
        delta: "QoQ Delta",
        status: "Status"
      },
      changeSummary: {
        title: "Change Summary",
        newCount: "New Positions",
        closedCount: "Closed Positions",
        topIncreased: "Top 5 Increased",
        topReduced: "Top 5 Reduced"
      },
      changes: {
        title: "Quarterly Changes",
        loading: "Loading changes...",
        empty: "No change data for the selected quarter.",
        columns: {
          issuer: "Issuer",
          cusip: "CUSIP",
          type: "Type",
          prev: "Prev",
          current: "Current",
          delta: "Delta"
        },
        changeType: {
          NEW: "New",
          INCREASED: "Increased",
          REDUCED: "Reduced",
          CLOSED: "Closed",
          UNCHANGED: "Unchanged"
        }
      },
      signals: {
        title: "Recent Signals",
        loading: "Loading signals...",
        empty: "No signal data available.",
        openSecFiling: "Open SEC filing"
      },
      filings: {
        title: "Filing History",
        loading: "Loading filings...",
        empty: "No filing history available.",
        columns: {
          form: "Form",
          filingDate: "Filing Date",
          accession: "Accession",
          secUrl: "SEC URL"
        }
      },
      loading: "Loading manager...",
      failed: "Failed to load manager",
      unavailable: "Manager data is not available."
    }
  }
} as const;

export type AppMessages = (typeof messages)[AppLanguage];
