"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar } from "recharts";
import { ArrowLeft, Minus, TrendingDown, TrendingUp } from "lucide-react";

import { useLanguage } from "@/components/language-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { InlineSpinner } from "@/components/ui/inline-spinner";
import { clearAdminSession, loadAdminAccessToken } from "@/lib/admin-auth";
import { getManagerDisplayName } from "@/lib/manager-display";
import { formatUsdInM, formatUsdInMTick } from "@/lib/number-format";
import {
  getChanges,
  getFilings,
  getJob,
  getManagerSummary,
  getPortfolio,
  getSignals,
  syncManager,
  type Changes,
  type Portfolio
} from "@/lib/api";

const TABS = ["portfolio", "changes", "signals", "filings"] as const;
const COLORS = ["#1d4ed8", "#2563eb", "#3b82f6", "#60a5fa", "#93c5fd"];
const GRID_COLOR = "#d5ddea";
const AXIS_COLOR = "#64748b";
const MAIN_SERIES_COLOR = "#2563eb";
const CONCENTRATION_ETC_THRESHOLD = 0.7;

type TabValue = (typeof TABS)[number];

function toPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${value.toFixed(2)}%`;
}

function DeltaValue({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return (
      <span className="numeric inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground">
        <Minus className="size-3" />-
      </span>
    );
  }
  if (value >= 0) {
    return (
      <span className="numeric inline-flex items-center gap-1 text-sm font-semibold text-signal-up">
        <TrendingUp className="size-3.5" />+{value.toFixed(2)}%
      </span>
    );
  }
  return (
    <span className="numeric inline-flex items-center gap-1 text-sm font-semibold text-signal-down">
      <TrendingDown className="size-3.5" />
      {value.toFixed(2)}%
    </span>
  );
}

function holdingKey(item: Portfolio["holdings"][number]) {
  return item.cusip || `${item.issuer}:${item.title_of_class ?? ""}`;
}

function ChangesTable({ changes }: { changes: Changes }) {
  const { text } = useLanguage();
  const t = text.managerDetail.changes;
  const typeLabels = t.changeType as Record<string, string>;

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-table-head text-muted-foreground">
            <th className="px-3 py-2 text-left">{t.columns.issuer}</th>
            <th className="px-3 py-2 text-left">{t.columns.cusip}</th>
            <th className="px-3 py-2 text-left">{t.columns.type}</th>
            <th className="px-3 py-2 text-right">{t.columns.prev}</th>
            <th className="px-3 py-2 text-right">{t.columns.current}</th>
            <th className="px-3 py-2 text-right">{t.columns.delta}</th>
          </tr>
        </thead>
        <tbody>
          {changes.items.map((item) => (
            <tr key={item.key} className="border-b border-border/60 transition-colors hover:bg-row-hover">
              <td className="px-3 py-3">
                <span className="inline-flex items-center gap-2 font-semibold text-foreground">
                  <EntityLogo name={item.issuer} size={18} />
                  <span>{item.issuer}</span>
                </span>
              </td>
              <td className="px-3 py-3 text-foreground">{item.cusip ?? "-"}</td>
              <td className="px-3 py-3">
                <Badge value={item.change_type} label={typeLabels[item.change_type] ?? item.change_type} />
              </td>
              <td className="px-3 py-3 text-right text-foreground">{formatUsdInM(item.previous_value_usd)}</td>
              <td className="px-3 py-3 text-right text-foreground">{formatUsdInM(item.current_value_usd)}</td>
              <td className="px-3 py-3 text-right text-foreground">
                {formatUsdInM(item.delta_value_usd)} {item.delta_pct !== null ? `(${toPercent(item.delta_pct)})` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ManagerDashboardProps = {
  cik: string;
  backMode?: "managers" | "super-investors";
};

export function ManagerDashboard({ cik, backMode = "managers" }: ManagerDashboardProps) {
  const { text } = useLanguage();
  const t = text.managerDetail;
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabValue>("portfolio");
  const [jobId, setJobId] = useState<string | null>(null);
  const [adminAccessToken, setAdminAccessToken] = useState<string | null>(null);
  const [selectedReportPeriod, setSelectedReportPeriod] = useState<string | null>(null);
  const [expandedTable, setExpandedTable] = useState(false);

  const summaryQuery = useQuery({ queryKey: ["summary", cik], queryFn: () => getManagerSummary(cik) });

  const portfolioQuery = useQuery({
    queryKey: ["portfolio", cik, selectedReportPeriod, expandedTable],
    queryFn: () =>
      getPortfolio(cik, {
        reportPeriod: selectedReportPeriod ?? undefined,
        sort: "value_desc",
        limit: expandedTable ? 200 : 10,
        offset: 0
      }),
    enabled: !!summaryQuery.data
  });

  const changesQuery = useQuery({
    queryKey: ["changes", cik, selectedReportPeriod],
    queryFn: () => getChanges(cik, selectedReportPeriod ? { currentPeriod: selectedReportPeriod } : undefined),
    enabled: !!summaryQuery.data
  });

  const signalsQuery = useQuery({
    queryKey: ["signals", cik],
    queryFn: () => getSignals(cik),
    enabled: activeTab === "signals"
  });

  const filingsQuery = useQuery({
    queryKey: ["filings", cik],
    queryFn: () => getFilings(cik),
    enabled: activeTab === "filings"
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const token = adminAccessToken ?? loadAdminAccessToken();
      if (!token) {
        throw new Error("관리자 페이지(/admin)에서 먼저 로그인해 주세요.");
      }
      setAdminAccessToken(token);
      return syncManager(cik, { adminAccessToken: token });
    },
    onSuccess: (data) => {
      setJobId(data.job_id);
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("forbidden") || message.includes("403")) {
        clearAdminSession();
        setAdminAccessToken(null);
      }
    }
  });

  const jobQuery = useQuery({
    queryKey: ["job", jobId, adminAccessToken],
    queryFn: () => getJob(jobId as string, { adminAccessToken: adminAccessToken ?? undefined }),
    enabled: !!jobId && !!adminAccessToken,
    refetchInterval: (query) => {
      const status = query.state.data?.status?.toLowerCase();
      if (status === "success" || status === "failure" || status === "failed") {
        return false;
      }
      return 2000;
    }
  });

  const syncErrorMessage = syncMutation.error instanceof Error ? syncMutation.error.message : null;

  useEffect(() => {
    setSelectedReportPeriod(null);
    setExpandedTable(false);
  }, [cik]);

  useEffect(() => {
    setAdminAccessToken(loadAdminAccessToken());
  }, []);

  useEffect(() => {
    const status = jobQuery.data?.status?.toLowerCase();
    if (status === "success") {
      queryClient.invalidateQueries({ queryKey: ["summary", cik] });
      queryClient.invalidateQueries({ queryKey: ["portfolio", cik] });
      queryClient.invalidateQueries({ queryKey: ["changes", cik] });
      queryClient.invalidateQueries({ queryKey: ["signals", cik] });
      queryClient.invalidateQueries({ queryKey: ["filings", cik] });
      setJobId(null);
    }
  }, [cik, jobQuery.data?.status, queryClient]);

  useEffect(() => {
    if (!selectedReportPeriod && portfolioQuery.data?.report_period) {
      setSelectedReportPeriod(portfolioQuery.data.report_period);
    }
  }, [portfolioQuery.data?.report_period, selectedReportPeriod]);

  const availablePeriods = useMemo(
    () =>
      [...(portfolioQuery.data?.history ?? [])]
        .sort((a, b) => b.report_period.localeCompare(a.report_period))
        .map((point) => point.report_period),
    [portfolioQuery.data?.history]
  );

  const concentrationData = useMemo(() => {
    const topWeights = portfolioQuery.data?.top_weights ?? [];
    if (!topWeights.length) {
      return [];
    }
    const major = topWeights
      .filter((item) => item.pct >= CONCENTRATION_ETC_THRESHOLD)
      .map((item) => ({ issuer: item.issuer, pct: item.pct }));
    const top10Sum = topWeights.reduce((sum, item) => sum + item.pct, 0);
    const etc = Math.max(0, 100 - top10Sum);
    if (etc > 0.0001) {
      major.push({ issuer: t.charts.etcLabel, pct: etc });
    }
    return major;
  }, [portfolioQuery.data?.top_weights, t.charts.etcLabel]);

  const top10BarData = useMemo(() => {
    return (portfolioQuery.data?.top_weights ?? []).map((item) => ({
      issuer: item.issuer,
      pct: item.pct
    }));
  }, [portfolioQuery.data?.top_weights]);

  const changeMap = useMemo(() => {
    const map = new Map<string, Changes["items"][number]>();
    for (const item of changesQuery.data?.items ?? []) {
      map.set(item.key, item);
    }
    return map;
  }, [changesQuery.data?.items]);

  const changeSummary = useMemo(() => {
    const rows = changesQuery.data?.items ?? [];
    const increased = rows
      .filter((item) => item.change_type === "INCREASED")
      .sort((a, b) => b.delta_value_usd - a.delta_value_usd)
      .slice(0, 5);
    const reduced = rows
      .filter((item) => item.change_type === "REDUCED")
      .sort((a, b) => a.delta_value_usd - b.delta_value_usd)
      .slice(0, 5);
    return {
      newCount: rows.filter((item) => item.change_type === "NEW").length,
      closedCount: rows.filter((item) => item.change_type === "CLOSED").length,
      increased,
      reduced
    };
  }, [changesQuery.data?.items]);

  if (summaryQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">{t.loading}</p>;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <p className="text-sm text-signal-exit">
        {t.failed}: {(summaryQuery.error as Error).message}
      </p>
    );
  }

  const summary = summaryQuery.data;
  const displayName = getManagerDisplayName(summary.name, summary.cik);
  const backHref = backMode === "super-investors" ? "/super-investors" : "/managers";
  const backLabel = backMode === "super-investors" ? t.backToSuperInvestors : t.backToManagers;
  const sourceHref = `https://www.sec.gov/edgar/browse/?CIK=${summary.cik}`;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6 space-y-3 md:grid md:grid-cols-[auto_1fr_auto] md:items-center md:gap-4 md:space-y-0">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-base font-semibold text-foreground transition hover:border-brand-accent/25 hover:text-primary md:justify-self-start"
        >
          <ArrowLeft className="size-5" />
          <span>{backLabel}</span>
        </Link>
        <div className="mx-auto flex max-w-full flex-col items-center text-center md:mx-0">
          <div className="inline-flex max-w-full items-center justify-center gap-3">
            <EntityLogo name={displayName} managerCik={summary.cik} size={36} />
            <h1 className="max-w-[72vw] truncate text-3xl font-semibold leading-tight text-foreground md:max-w-[42rem] md:text-4xl">{displayName}</h1>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t.cik}: <span className="numeric">{summary.cik}</span>
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 md:items-end">
          <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending || !!jobId}>
            {syncMutation.isPending ? (
              <span className="inline-flex items-center gap-2">
                <InlineSpinner />
                {t.queueing}
              </span>
            ) : (
              t.sync
            )}
          </Button>
          {jobId ? (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {t.jobPrefix} {jobId}: {jobQuery.data?.status ?? t.queued}
            </p>
          ) : null}
          {syncErrorMessage ? (
            <p className="text-xs text-signal-exit">
              {syncErrorMessage.includes("/admin") ? (
                <>
                  관리자 페이지에서 토큰을 저장해 주세요:{" "}
                  <Link href="/admin" className="underline">
                    /admin
                  </Link>
                </>
              ) : (
                syncErrorMessage
              )}
            </p>
          ) : null}
        </div>
      </div>

      <section className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.total13fValue}</p>
          <p className="numeric mt-1 text-2xl font-semibold text-primary">{formatUsdInM(summary.total_value_usd)}</p>
        </Card>
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.holdings}</p>
          <p className="numeric mt-1 text-2xl font-semibold text-primary">{summary.holdings_count.toLocaleString()}</p>
        </Card>
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.top5Weight}</p>
          <p className="numeric mt-1 text-2xl font-semibold text-primary">{toPercent(summary.top5_weight_pct)}</p>
        </Card>
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.qoqDelta}</p>
          <p className="mt-1"><DeltaValue value={summary.qoq_delta_pct} /></p>
        </Card>
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.form4Signals}</p>
          <p className="numeric mt-1 text-2xl font-semibold text-primary">{summary.recent_form4_count}</p>
        </Card>
        <Card className="border-border bg-card">
          <p className="text-xs uppercase text-muted-foreground">{t.summary.thirteenDGSignals}</p>
          <p className="numeric mt-1 text-2xl font-semibold text-primary">{summary.recent_13dg_count}</p>
        </Card>
      </section>

      <section className="mt-4">
        <Card className="border-dashed border-border bg-card">
          <p className="text-sm text-muted-foreground">{summary.holdings_count > 0 ? t.notices.disclosedHoldings : t.notices.no13f}</p>
        </Card>
      </section>

      <section className="mt-6">
        <div className="mb-4 flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <Button key={tab} variant={activeTab === tab ? "default" : "secondary"} onClick={() => setActiveTab(tab)}>
              {t.tabs[tab]}
            </Button>
          ))}
        </div>

        {activeTab === "portfolio" ? (
          <div className="space-y-4">
            <Card className="border-border bg-card">
              {portfolioQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">{t.portfolio.loading}</p>
              ) : portfolioQuery.data ? (
                <>
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="text-2xl text-foreground">
                        {t.portfolio.title} ({portfolioQuery.data.report_period ?? "-"})
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {portfolioQuery.data.holdings_count.toLocaleString()} {t.portfolio.holdingsAndValueSuffix} •{" "}
                        {formatUsdInM(portfolioQuery.data.total_value_usd)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span>{t.portfolio.periodLabel}</span>
                        <select
                          className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                          value={selectedReportPeriod ?? portfolioQuery.data.report_period ?? ""}
                          onChange={(event) => {
                            setExpandedTable(false);
                            setSelectedReportPeriod(event.target.value || null);
                          }}
                        >
                          {availablePeriods.map((period) => (
                            <option key={period} value={period}>
                              {period}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button variant="secondary" onClick={() => setExpandedTable((prev) => !prev)}>
                        {expandedTable ? t.portfolio.showTop10 : t.portfolio.showExpanded}
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="h-72 rounded-xl border border-border bg-background/70 p-4">
                      <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t.charts.top10Concentration}</h3>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={concentrationData} dataKey="pct" nameKey="issuer" outerRadius={100}>
                            {concentrationData.map((entry, index) => (
                              <Cell
                                key={`${entry.issuer}-${index}`}
                                fill={entry.issuer === t.charts.etcLabel ? "#cbd5e1" : COLORS[index % COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: number) => `${value.toFixed(2)}%`}
                            contentStyle={{ backgroundColor: "#ffffff", borderColor: "#dbe3ed", color: "#0f172a" }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="h-72 rounded-xl border border-border bg-background/70 p-4">
                      <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t.charts.top10WeightsBar}</h3>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={top10BarData}>
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />
                          <XAxis dataKey="issuer" hide />
                          <YAxis tickFormatter={(value) => `${Number(value).toFixed(0)}%`} tick={{ fill: AXIS_COLOR, fontSize: 11 }} />
                          <Tooltip
                            formatter={(value: number) => `${value.toFixed(2)}%`}
                            contentStyle={{ backgroundColor: "#ffffff", borderColor: "#dbe3ed", color: "#0f172a" }}
                          />
                          <Bar dataKey="pct" fill={MAIN_SERIES_COLOR} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-border bg-background/60 p-4">
                    <h3 className="text-lg text-foreground">{t.changeSummary.title}</h3>
                    <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg bg-background/70 p-3">
                        <p className="text-xs text-muted-foreground">{t.changeSummary.newCount}</p>
                        <p className="numeric mt-1 text-2xl font-semibold text-signal-new">{changeSummary.newCount}</p>
                      </div>
                      <div className="rounded-lg bg-background/70 p-3">
                        <p className="text-xs text-muted-foreground">{t.changeSummary.closedCount}</p>
                        <p className="numeric mt-1 text-2xl font-semibold text-signal-exit">{changeSummary.closedCount}</p>
                      </div>
                      <div className="rounded-lg bg-background/70 p-3">
                        <p className="text-xs text-muted-foreground">{t.changeSummary.topIncreased}</p>
                        <p className="mt-1 text-xs text-foreground">{changeSummary.increased.map((item) => item.issuer).join(", ") || "-"}</p>
                      </div>
                      <div className="rounded-lg bg-background/70 p-3">
                        <p className="text-xs text-muted-foreground">{t.changeSummary.topReduced}</p>
                        <p className="mt-1 text-xs text-foreground">{changeSummary.reduced.map((item) => item.issuer).join(", ") || "-"}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-table-head text-muted-foreground">
                          <th className="px-3 py-2 text-left">{t.holdingsTable.issuer}</th>
                          <th className="px-3 py-2 text-left">{t.holdingsTable.ticker}</th>
                          <th className="px-3 py-2 text-right">{t.holdingsTable.valueUsd}</th>
                          <th className="px-3 py-2 text-right">{t.holdingsTable.pctOfPortfolio}</th>
                          <th className="px-3 py-2 text-right">{t.holdingsTable.delta}</th>
                          <th className="px-3 py-2 text-left">{t.holdingsTable.status}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {portfolioQuery.data.holdings.map((item) => {
                          const change = changeMap.get(holdingKey(item));
                          return (
                            <tr key={`${holdingKey(item)}-${item.value_usd}`} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                              <td className="px-3 py-3">
                                <span className="inline-flex items-center gap-2 text-foreground">
                                  <EntityLogo name={item.issuer} ticker={item.ticker} size={18} />
                                  <span>{item.issuer}</span>
                                </span>
                              </td>
                              <td className="px-3 py-3 text-foreground">{item.ticker ?? item.cusip ?? "-"}</td>
                              <td className="px-3 py-3 text-right text-foreground">{formatUsdInM(item.value_usd)}</td>
                              <td className="px-3 py-3 text-right text-foreground">{toPercent(item.pct_of_portfolio)}</td>
                              <td className="px-3 py-3 text-right text-foreground">{change ? formatUsdInM(change.delta_value_usd) : "-"}</td>
                              <td className="px-3 py-3">
                                {change ? (
                                  <Badge
                                    value={change.change_type}
                                    label={(t.changes.changeType as Record<string, string>)[change.change_type] ?? change.change_type}
                                  />
                                ) : (
                                  <Badge value="UNCHANGED" label={(t.changes.changeType as Record<string, string>).UNCHANGED} />
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 h-72 rounded-xl border border-border bg-background/70 p-4">
                    <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t.charts.quarterlyTotalValue}</h3>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={portfolioQuery.data.history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />
                        <XAxis dataKey="report_period" tick={{ fill: AXIS_COLOR, fontSize: 11 }} />
                        <YAxis tickFormatter={(value) => formatUsdInMTick(Number(value))} tick={{ fill: AXIS_COLOR, fontSize: 11 }} />
                        <Tooltip
                          formatter={(value: number) => formatUsdInM(value)}
                          contentStyle={{ backgroundColor: "#ffffff", borderColor: "#dbe3ed", color: "#0f172a" }}
                        />
                        <Line type="monotone" dataKey="total_value_usd" stroke={MAIN_SERIES_COLOR} strokeWidth={2.5} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              ) : (
                <EmptyState
                  title={text.common.noDataTitle}
                  description={`${t.portfolio.empty} ${t.portfolio.emptyHint}`}
                  actionLabel={text.common.viewSource}
                  actionHref={sourceHref}
                />
              )}
            </Card>
          </div>
        ) : null}

        {activeTab === "changes" ? (
          <Card className="border-border bg-card">
            <h2 className="mb-3 text-2xl text-foreground">{t.changes.title}</h2>
            {changesQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{t.changes.loading}</p>
            ) : changesQuery.data ? (
              changesQuery.data.items.length ? (
                <>
                  <p className="mb-3 text-sm text-muted-foreground">
                    {changesQuery.data.previous_period ?? "-"} → {changesQuery.data.current_period ?? "-"}
                  </p>
                  <ChangesTable changes={changesQuery.data} />
                </>
              ) : (
                <EmptyState
                  title={text.common.noDataTitle}
                  description={t.changes.empty}
                  actionLabel={text.common.viewSource}
                  actionHref={sourceHref}
                />
              )
            ) : null}
          </Card>
        ) : null}

        {activeTab === "signals" ? (
          <Card className="border-border bg-card">
            <h2 className="mb-3 text-2xl text-foreground">{t.signals.title}</h2>
            {signalsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{t.signals.loading}</p>
            ) : signalsQuery.data ? (
              signalsQuery.data.items.length ? (
                <div className="space-y-3">
                  {signalsQuery.data.items.map((signal, index) => (
                    <div key={`${signal.form_type}-${index}`} className="rounded-xl border border-border bg-background/70 p-3">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-sm font-semibold text-foreground">
                          {signal.signal_type} • {signal.form_type}
                        </p>
                        <p className="text-xs text-muted-foreground">{signal.event_date ?? "-"}</p>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {signal.issuer ?? text.common.notAvailable} {signal.actor ? `• ${signal.actor}` : ""}
                      </p>
                      <p className="mt-1 text-sm text-foreground">{signal.description ?? "-"}</p>
                      <a className="mt-2 inline-block text-xs font-semibold text-primary hover:underline" href={signal.edgar_url} target="_blank" rel="noreferrer">
                        {t.signals.openSecFiling}
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={text.common.noDataTitle}
                  description={t.signals.empty}
                  actionLabel={text.common.viewSource}
                  actionHref={sourceHref}
                />
              )
            ) : null}
          </Card>
        ) : null}

        {activeTab === "filings" ? (
          <Card className="border-border bg-card">
            <h2 className="mb-3 text-2xl text-foreground">{t.filings.title}</h2>
            {filingsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{t.filings.loading}</p>
            ) : filingsQuery.data ? (
              filingsQuery.data.items.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-table-head text-muted-foreground">
                        <th className="px-3 py-2 text-left">{t.filings.columns.form}</th>
                        <th className="px-3 py-2 text-left">{t.filings.columns.filingDate}</th>
                        <th className="px-3 py-2 text-left">{t.filings.columns.accession}</th>
                        <th className="px-3 py-2 text-left">{t.filings.columns.secUrl}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filingsQuery.data.items.map((filing) => (
                        <tr key={filing.accession_number} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                          <td className="px-3 py-3 text-foreground">{filing.form_type}</td>
                          <td className="px-3 py-3 text-foreground">{filing.filing_date}</td>
                          <td className="px-3 py-3 text-foreground">{filing.accession_number}</td>
                          <td className="px-3 py-3">
                            <a className="text-primary hover:underline" href={filing.edgar_url} target="_blank" rel="noreferrer">
                              {text.common.open}
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title={text.common.noDataTitle}
                  description={t.filings.empty}
                  actionLabel={text.common.viewSource}
                  actionHref={sourceHref}
                />
              )
            ) : null}
          </Card>
        ) : null}
      </section>
    </main>
  );
}
