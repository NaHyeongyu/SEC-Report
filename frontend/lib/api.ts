import { z } from "zod";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api";

const ManagerListItemSchema = z.object({
  cik: z.string(),
  name: z.string(),
  last_synced_at: z.string().nullable(),
  last_13f_period: z.string().date().nullable()
});

const ManagerSummarySchema = z.object({
  cik: z.string(),
  name: z.string(),
  last_synced_at: z.string().nullable(),
  last_13f_period: z.string().date().nullable(),
  holdings_count: z.number(),
  total_value_usd: z.number(),
  top1_weight_pct: z.number(),
  top5_weight_pct: z.number(),
  qoq_delta_value_usd: z.number(),
  qoq_delta_pct: z.number().nullable(),
  recent_form4_count: z.number(),
  recent_13dg_count: z.number()
});

const PortfolioSchema = z.object({
  manager_cik: z.string(),
  report_period: z.string().date().nullable(),
  total_value_usd: z.number(),
  holdings_count: z.number(),
  holdings: z.array(
    z.object({
      issuer: z.string(),
      title_of_class: z.string().nullable(),
      cusip: z.string().nullable(),
      ticker: z.string().nullable(),
      shares: z.number().nullable(),
      value_usd: z.number(),
      value_raw: z.number(),
      pct_of_portfolio: z.number()
    })
  ),
  top_weights: z.array(
    z.object({
      issuer: z.string(),
      value_usd: z.number(),
      pct: z.number()
    })
  ),
  history: z.array(
    z.object({
      report_period: z.string().date(),
      total_value_usd: z.number()
    })
  )
});

const ChangesSchema = z.object({
  manager_cik: z.string(),
  current_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  items: z.array(
    z.object({
      key: z.string(),
      issuer: z.string(),
      cusip: z.string().nullable(),
      change_type: z.string(),
      previous_value_usd: z.number(),
      current_value_usd: z.number(),
      delta_value_usd: z.number(),
      delta_pct: z.number().nullable()
    })
  )
});

const SignalsSchema = z.object({
  manager_cik: z.string(),
  items: z.array(
    z.object({
      signal_type: z.string(),
      form_type: z.string(),
      event_date: z.string().date().nullable(),
      issuer: z.string().nullable(),
      actor: z.string().nullable(),
      description: z.string().nullable(),
      edgar_url: z.string().url()
    })
  )
});

const FilingsSchema = z.object({
  manager_cik: z.string(),
  items: z.array(
    z.object({
      form_type: z.string(),
      filing_date: z.string().date(),
      report_period: z.string().date().nullable(),
      accession_number: z.string(),
      edgar_url: z.string().url()
    })
  )
});

const MarketOverviewSchema = z.object({
  report_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  total_managers: z.number(),
  total_value_usd: z.number(),
  avg_holdings_count: z.number(),
  top_stock: z
    .object({
      stock_key: z.string(),
      ticker: z.string().nullable(),
      issuer: z.string(),
      holder_count: z.number(),
      avg_weight_pct: z.number()
    })
    .nullable(),
  new_entries_count: z.number()
});

const MarketPeriodsSchema = z.object({
  periods: z.array(z.string().date())
});

const CrowdedTradeItemSchema = z.object({
  stock_key: z.string(),
  ticker: z.string().nullable(),
  issuer: z.string(),
  holder_count: z.number(),
  avg_weight_pct: z.number(),
  total_value_usd: z.number(),
  holders_delta: z.number().nullable(),
  new_manager_count: z.number().nullable(),
  closed_manager_count: z.number().nullable()
});

const CrowdedTradesSchema = z.object({
  report_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  items: z.array(CrowdedTradeItemSchema),
  total: z.number()
});

const ManagerCardTopHoldingSchema = z.object({
  stock_key: z.string(),
  ticker: z.string().nullable(),
  issuer: z.string(),
  weight_pct: z.number()
});

const ManagerCardSchema = z.object({
  cik: z.string(),
  name: z.string(),
  last_synced_at: z.string().nullable(),
  report_period: z.string().date().nullable(),
  total_value_usd: z.number(),
  holdings_count: z.number(),
  top5_concentration_pct: z.number(),
  qoq_delta_value_usd: z.number(),
  qoq_delta_pct: z.number().nullable(),
  top_holdings: z.array(ManagerCardTopHoldingSchema)
});

const ManagerCardsSchema = z.object({
  report_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  items: z.array(ManagerCardSchema),
  total: z.number()
});

const PortfolioCompareMatchedHoldingSchema = z.object({
  stock_key: z.string(),
  issuer: z.string(),
  user_weight_pct: z.number(),
  manager_weight_pct: z.number(),
  overlap_weight_pct: z.number()
});

const PortfolioCompareItemSchema = z.object({
  cik: z.string(),
  name: z.string(),
  is_super_investor: z.boolean(),
  similarity_pct: z.number(),
  overlap_weight_pct: z.number(),
  cosine_similarity_pct: z.number(),
  jaccard_similarity_pct: z.number(),
  matched_holdings_count: z.number(),
  manager_holdings_count: z.number(),
  matched_holdings: z.array(PortfolioCompareMatchedHoldingSchema)
});

const PortfolioCompareResponseSchema = z.object({
  report_period: z.string().date().nullable(),
  scope: z.enum(["all", "super"]),
  total_candidates: z.number(),
  input_holdings_count: z.number(),
  resolved_holdings_count: z.number(),
  unresolved_inputs: z.array(z.string()),
  normalized_holdings: z.array(
    z.object({
      stock_key: z.string(),
      issuer: z.string(),
      weight_pct: z.number()
    })
  ),
  items: z.array(PortfolioCompareItemSchema)
});

const StockSearchItemSchema = z.object({
  stock_key: z.string(),
  ticker: z.string().nullable(),
  issuer: z.string(),
  holder_count: z.number(),
  total_value_usd: z.number()
});

const StockSearchSchema = z.object({
  report_period: z.string().date().nullable(),
  items: z.array(StockSearchItemSchema)
});

const StockSummarySchema = z.object({
  stock_key: z.string(),
  ticker: z.string().nullable(),
  issuer: z.string(),
  report_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  holder_count: z.number(),
  total_value_usd: z.number(),
  avg_weight_pct: z.number(),
  new_entries_count: z.number(),
  closed_count: z.number()
});

const StockHoldersSchema = z.object({
  stock_key: z.string(),
  report_period: z.string().date().nullable(),
  total: z.number(),
  items: z.array(
    z.object({
      manager_cik: z.string(),
      manager_name: z.string(),
      value_usd: z.number(),
      weight_pct: z.number(),
      is_new: z.boolean(),
      is_closed: z.boolean()
    })
  )
});

const StockEventsSchema = z.object({
  stock_key: z.string(),
  report_period: z.string().date().nullable(),
  previous_period: z.string().date().nullable(),
  new_entries: z.array(
    z.object({
      event_type: z.string(),
      manager_cik: z.string(),
      manager_name: z.string(),
      value_usd: z.number(),
      weight_pct: z.number()
    })
  ),
  closed: z.array(
    z.object({
      event_type: z.string(),
      manager_cik: z.string(),
      manager_name: z.string(),
      value_usd: z.number(),
      weight_pct: z.number()
    })
  )
});

const StockTrendSchema = z.object({
  stock_key: z.string(),
  ticker: z.string().nullable(),
  issuer: z.string(),
  points: z.array(
    z.object({
      report_period: z.string().date(),
      holder_count: z.number(),
      total_value_usd: z.number()
    })
  )
});

const JobSchema = z.object({
  job_id: z.string(),
  status: z.string(),
  result: z.record(z.any()).optional().nullable(),
  error: z.string().optional().nullable()
});

const SuperInvestorListSchema = z.object({
  configured_ciks: z.array(z.string()),
  items: z.array(ManagerListItemSchema)
});

const BulkSyncSchema = z.object({
  status: z.string(),
  requested_ciks: z.array(z.string()),
  enqueued: z.number(),
  job_ids: z.array(z.string())
});

const AdminLoginSchema = z.object({
  username: z.string(),
  access_token: z.string(),
  token_type: z.string(),
  expires_in_seconds: z.number()
});

const AdminMeSchema = z.object({
  username: z.string()
});

async function fetchJson<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `API error: ${response.status}`);
  }

  const data = await response.json();
  return schema.parse(data);
}

export async function getManagers(
  query: string,
  options?: {
    has13fOnly?: boolean;
    limit?: number;
    offset?: number;
  }
) {
  const params = new URLSearchParams();
  if (options?.has13fOnly ?? false) {
    params.set("has_13f", "true");
  }
  if (query) {
    params.set("q", query);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.offset !== undefined) {
    params.set("offset", String(options.offset));
  }
  return fetchJson(`/managers?${params.toString()}`, z.object({ items: z.array(ManagerListItemSchema), total: z.number() }));
}

export async function getManagerSummary(cik: string) {
  return fetchJson(`/managers/${cik}`, ManagerSummarySchema);
}

export async function getPortfolio(
  cik: string,
  options?: { reportPeriod?: string; sort?: string; limit?: number; offset?: number }
) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options?.sort) {
    params.set("sort", options.sort);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.offset !== undefined) {
    params.set("offset", String(options.offset));
  }
  const query = params.toString();
  return fetchJson(`/managers/${cik}/portfolio${query ? `?${query}` : ""}`, PortfolioSchema);
}

export async function getChanges(cik: string, options?: { currentPeriod?: string }) {
  const params = new URLSearchParams();
  if (options?.currentPeriod) {
    params.set("current_period", options.currentPeriod);
  }
  const query = params.toString();
  return fetchJson(`/managers/${cik}/changes${query ? `?${query}` : ""}`, ChangesSchema);
}

export async function getSignals(cik: string) {
  return fetchJson(`/managers/${cik}/signals`, SignalsSchema);
}

export async function getFilings(cik: string) {
  return fetchJson(`/managers/${cik}/filings`, FilingsSchema);
}

export async function getMarketOverview(options?: { reportPeriod?: string }) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  const query = params.toString();
  return fetchJson(`/market/overview${query ? `?${query}` : ""}`, MarketOverviewSchema);
}

export async function getMarketPeriods(options?: { limit?: number }) {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  const query = params.toString();
  return fetchJson(`/market/periods${query ? `?${query}` : ""}`, MarketPeriodsSchema);
}

export async function getCrowdedTrades(options?: {
  reportPeriod?: string;
  sort?: string;
  limit?: number;
  offset?: number;
  includeTotal?: boolean;
}) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options?.sort) {
    params.set("sort", options.sort);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.offset !== undefined) {
    params.set("offset", String(options.offset));
  }
  if (options?.includeTotal !== undefined) {
    params.set("include_total", String(options.includeTotal));
  }
  const query = params.toString();
  return fetchJson(`/market/crowded-trades${query ? `?${query}` : ""}`, CrowdedTradesSchema);
}

export async function getManagerCards(options?: {
  reportPeriod?: string;
  q?: string;
  sort?: string;
  limit?: number;
  offset?: number;
  includeTopHoldings?: boolean;
}) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options?.q) {
    params.set("q", options.q);
  }
  if (options?.sort) {
    params.set("sort", options.sort);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.offset !== undefined) {
    params.set("offset", String(options.offset));
  }
  if (options?.includeTopHoldings !== undefined) {
    params.set("include_top_holdings", String(options.includeTopHoldings));
  }
  const query = params.toString();
  return fetchJson(`/market/manager-cards${query ? `?${query}` : ""}`, ManagerCardsSchema);
}

export async function getStockSummary(stockKey: string, options?: { reportPeriod?: string }) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  const query = params.toString();
  return fetchJson(`/stocks/${encodeURIComponent(stockKey)}${query ? `?${query}` : ""}`, StockSummarySchema);
}

export async function getStockHolders(
  stockKey: string,
  options?: { reportPeriod?: string; sort?: string; limit?: number; offset?: number }
) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options?.sort) {
    params.set("sort", options.sort);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.offset !== undefined) {
    params.set("offset", String(options.offset));
  }
  const query = params.toString();
  return fetchJson(`/stocks/${encodeURIComponent(stockKey)}/holders${query ? `?${query}` : ""}`, StockHoldersSchema);
}

export async function getStockEvents(stockKey: string, options?: { reportPeriod?: string; limit?: number }) {
  const params = new URLSearchParams();
  if (options?.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  const query = params.toString();
  return fetchJson(`/stocks/${encodeURIComponent(stockKey)}/events${query ? `?${query}` : ""}`, StockEventsSchema);
}

export async function getStockTrend(stockKey: string) {
  return fetchJson(`/stocks/${encodeURIComponent(stockKey)}/trend`, StockTrendSchema);
}

export async function searchStocks(options: { q: string; reportPeriod?: string; limit?: number }) {
  const params = new URLSearchParams();
  params.set("q", options.q);
  if (options.reportPeriod) {
    params.set("report_period", options.reportPeriod);
  }
  if (options.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  return fetchJson(`/stocks/search?${params.toString()}`, StockSearchSchema);
}

export async function comparePortfolio(payload: {
  holdings: Array<{
    stock_key?: string;
    cusip?: string;
    issuer?: string;
    weight_pct?: number;
    value_usd?: number;
  }>;
  report_period?: string;
  scope?: "all" | "super";
  target_ciks?: string[];
  limit?: number;
  match_limit?: number;
}) {
  return fetchJson("/market/portfolio-compare", PortfolioCompareResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

function getAdminAuthHeaders(adminAccessToken?: string): HeadersInit {
  const token = adminAccessToken?.trim();
  if (!token) {
    return {};
  }
  return { Authorization: `Bearer ${token}` };
}

export async function syncManager(cik: string, options?: { adminAccessToken?: string }) {
  return fetchJson(
    `/managers/${cik}/sync`,
    z.object({
      job_id: z.string(),
      status: z.string()
    }),
    {
      method: "POST",
      headers: getAdminAuthHeaders(options?.adminAccessToken)
    }
  );
}

export async function getSuperInvestors() {
  return fetchJson("/managers/super-investors", SuperInvestorListSchema);
}

export async function syncSuperInvestors(options?: { ciks?: string[]; adminAccessToken?: string }) {
  const params = new URLSearchParams();
  if (options?.ciks?.length) {
    params.set("ciks", options.ciks.join(","));
  }
  const query = params.toString();
  return fetchJson(`/managers/super-investors/sync${query ? `?${query}` : ""}`, BulkSyncSchema, {
    method: "POST",
    headers: getAdminAuthHeaders(options?.adminAccessToken)
  });
}

export async function getJob(jobId: string, options?: { adminAccessToken?: string }) {
  return fetchJson(`/jobs/${jobId}`, JobSchema, { headers: getAdminAuthHeaders(options?.adminAccessToken) });
}

export async function loginAdmin(payload: { username: string; password: string }) {
  return fetchJson("/admin/login", AdminLoginSchema, {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function getAdminMe(options: { adminAccessToken: string }) {
  return fetchJson("/admin/me", AdminMeSchema, {
    headers: getAdminAuthHeaders(options.adminAccessToken)
  });
}

export type ManagerListItem = z.infer<typeof ManagerListItemSchema>;
export type ManagerSummary = z.infer<typeof ManagerSummarySchema>;
export type Portfolio = z.infer<typeof PortfolioSchema>;
export type Changes = z.infer<typeof ChangesSchema>;
export type Signals = z.infer<typeof SignalsSchema>;
export type Filings = z.infer<typeof FilingsSchema>;
export type MarketOverview = z.infer<typeof MarketOverviewSchema>;
export type MarketPeriods = z.infer<typeof MarketPeriodsSchema>;
export type CrowdedTradeItem = z.infer<typeof CrowdedTradeItemSchema>;
export type CrowdedTrades = z.infer<typeof CrowdedTradesSchema>;
export type ManagerCard = z.infer<typeof ManagerCardSchema>;
export type ManagerCards = z.infer<typeof ManagerCardsSchema>;
export type StockSummary = z.infer<typeof StockSummarySchema>;
export type StockHolders = z.infer<typeof StockHoldersSchema>;
export type StockEvents = z.infer<typeof StockEventsSchema>;
export type StockTrend = z.infer<typeof StockTrendSchema>;
export type StockSearch = z.infer<typeof StockSearchSchema>;
export type PortfolioCompareResponse = z.infer<typeof PortfolioCompareResponseSchema>;
export type JobStatus = z.infer<typeof JobSchema>;
export type SuperInvestorList = z.infer<typeof SuperInvestorListSchema>;
export type BulkSyncStatus = z.infer<typeof BulkSyncSchema>;
export type AdminLogin = z.infer<typeof AdminLoginSchema>;
export type AdminMe = z.infer<typeof AdminMeSchema>;
