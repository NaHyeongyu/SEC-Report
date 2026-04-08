"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft } from "lucide-react";

import {
  getMarketPeriods,
  getStockEvents,
  getStockHolders,
  getStockSummary,
  getStockTrend
} from "@/lib/api";
import { useLanguage } from "@/components/language-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { getManagerDisplayName } from "@/lib/manager-display";
import { formatUsdInM } from "@/lib/number-format";

const GRID_COLOR = "#d5ddea";
const AXIS_COLOR = "#64748b";
const SERIES_COLOR = "#2563eb";
const SEC_SEARCH_URL = "https://www.sec.gov/edgar/search/";

function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${value.toFixed(2)}%`;
}

export function StockDashboard({ stockKey }: { stockKey: string }) {
  const { text } = useLanguage();
  const t = text.stockDetail;
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);

  const periodsQuery = useQuery({
    queryKey: ["market-periods"],
    queryFn: () => getMarketPeriods({ limit: 8 })
  });

  useEffect(() => {
    if (!selectedPeriod && periodsQuery.data?.periods?.length) {
      setSelectedPeriod(periodsQuery.data.periods[0]);
    }
  }, [periodsQuery.data?.periods, selectedPeriod]);

  const summaryQuery = useQuery({
    queryKey: ["stock-summary", stockKey, selectedPeriod],
    queryFn: () => getStockSummary(stockKey, selectedPeriod ? { reportPeriod: selectedPeriod } : undefined),
    enabled: !!selectedPeriod
  });

  const holdersQuery = useQuery({
    queryKey: ["stock-holders", stockKey, selectedPeriod],
    queryFn: () =>
      getStockHolders(stockKey, {
        reportPeriod: selectedPeriod ?? undefined,
        sort: "weight_desc",
        limit: 100
      }),
    enabled: !!selectedPeriod
  });

  const eventsQuery = useQuery({
    queryKey: ["stock-events", stockKey, selectedPeriod],
    queryFn: () => getStockEvents(stockKey, { reportPeriod: selectedPeriod ?? undefined, limit: 10 }),
    enabled: !!selectedPeriod
  });

  const trendQuery = useQuery({
    queryKey: ["stock-trend", stockKey],
    queryFn: () => getStockTrend(stockKey)
  });

  if (summaryQuery.isLoading) {
    return <p className="px-4 py-8 text-sm text-muted-foreground">{t.loading}</p>;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
        <EmptyState title={text.common.noDataTitle} description={t.failed} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
      </main>
    );
  }

  const summary = summaryQuery.data;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border border-border bg-card p-6 shadow-[0_8px_24px_rgba(16,24,40,0.06)]">
        <div className="space-y-3 md:grid md:grid-cols-[auto_1fr_auto] md:items-center md:gap-4 md:space-y-0">
          <Link
            href="/managers"
            className="inline-flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-base font-semibold text-foreground transition hover:border-brand-accent/25 hover:text-primary md:justify-self-start"
          >
            <ArrowLeft className="size-5" />
            <span>{t.back}</span>
          </Link>
          <div className="mx-auto flex max-w-full flex-col items-center text-center md:mx-0">
            <div className="inline-flex max-w-full items-center justify-center gap-3">
              <EntityLogo name={summary.issuer} ticker={summary.ticker} size={36} />
              <h1 className="max-w-[72vw] truncate text-3xl font-semibold leading-tight text-foreground md:max-w-[42rem] md:text-4xl">
                {summary.issuer}
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.summary.holders} <span className="numeric">{summary.holder_count}</span> • {t.summary.avgWeight}{" "}
              <span className="numeric">{formatPercent(summary.avg_weight_pct)}</span>
            </p>
          </div>
          <select
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground md:justify-self-end"
            value={selectedPeriod ?? ""}
            onChange={(event) => setSelectedPeriod(event.target.value || null)}
          >
            {(periodsQuery.data?.periods ?? []).map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-border bg-background/70 p-3">
            <p className="text-xs text-muted-foreground">{t.summary.holders}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{summary.holder_count}</p>
          </div>
          <div className="rounded-xl border border-border bg-background/70 p-3">
            <p className="text-xs text-muted-foreground">{t.summary.totalValue}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{formatUsdInM(summary.total_value_usd)}</p>
          </div>
          <div className="rounded-xl border border-border bg-background/70 p-3">
            <p className="text-xs text-muted-foreground">{t.summary.newEntries}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-signal-new">{summary.new_entries_count}</p>
          </div>
          <div className="rounded-xl border border-border bg-background/70 p-3">
            <p className="text-xs text-muted-foreground">{t.summary.closed}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-signal-exit">{summary.closed_count}</p>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-lg text-foreground">{t.sections.holders}</h2>
          {holdersQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t.loading}</p>
          ) : holdersQuery.data?.items.length ? (
            <div className="max-h-80 overflow-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-2 py-2 text-left">{t.table.manager}</th>
                    <th className="px-2 py-2 text-right">{t.table.weight}</th>
                    <th className="px-2 py-2 text-right">{t.table.value}</th>
                  </tr>
                </thead>
                <tbody>
                  {holdersQuery.data.items.map((holder) => (
                    <tr key={holder.manager_cik} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                      <td className="px-2 py-2">
                        <Link href={`/managers/${holder.manager_cik}`} className="inline-flex items-center gap-2 font-semibold text-foreground hover:text-primary">
                          <EntityLogo name={holder.manager_name} managerCik={holder.manager_cik} size={16} />
                          <span>{getManagerDisplayName(holder.manager_name, holder.manager_cik)}</span>
                        </Link>
                        {holder.is_new ? (
                          <span className="ml-2 rounded border border-signal-new/25 bg-signal-new/10 px-1.5 py-0.5 text-[11px] font-semibold text-signal-new">
                            {text.common.newTag}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 text-right text-foreground">{formatPercent(holder.weight_pct)}</td>
                      <td className="px-2 py-2 text-right text-foreground">{formatUsdInM(holder.value_usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={text.common.noDataTitle} description={t.empty.holders} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-lg text-foreground">{t.sections.trend}</h2>
          {trendQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t.loading}</p>
          ) : trendQuery.data?.points.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendQuery.data.points}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} />
                  <XAxis dataKey="report_period" tick={{ fill: AXIS_COLOR, fontSize: 11 }} />
                  <YAxis tick={{ fill: AXIS_COLOR, fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#ffffff", borderColor: "#dbe3ed", color: "#0f172a" }} />
                  <Line type="monotone" dataKey="holder_count" stroke={SERIES_COLOR} strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title={text.common.noDataTitle} description={t.empty.trend} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
          )}
        </div>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-lg text-foreground">{t.sections.newEntries}</h2>
          {eventsQuery.data?.new_entries.length ? (
            <ul className="space-y-2 text-sm">
              {eventsQuery.data.new_entries.map((item) => (
                <li key={`new-${item.manager_cik}`} className="rounded-lg border border-signal-new/25 bg-signal-new/10 p-2 text-signal-new">
                  <Link href={`/managers/${item.manager_cik}`} className="inline-flex items-center gap-2 font-semibold hover:underline">
                    <EntityLogo name={item.manager_name} managerCik={item.manager_cik} size={16} />
                    <span>{getManagerDisplayName(item.manager_name, item.manager_cik)}</span>
                  </Link>{" "}
                  • {formatPercent(item.weight_pct)} • {formatUsdInM(item.value_usd)}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={text.common.noDataTitle} description={t.empty.newEntries} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-lg text-foreground">{t.sections.closed}</h2>
          {eventsQuery.data?.closed.length ? (
            <ul className="space-y-2 text-sm">
              {eventsQuery.data.closed.map((item) => (
                <li key={`closed-${item.manager_cik}`} className="rounded-lg border border-signal-exit/25 bg-signal-exit/10 p-2 text-signal-exit">
                  <Link href={`/managers/${item.manager_cik}`} className="inline-flex items-center gap-2 font-semibold hover:underline">
                    <EntityLogo name={item.manager_name} managerCik={item.manager_cik} size={16} />
                    <span>{getManagerDisplayName(item.manager_name, item.manager_cik)}</span>
                  </Link>{" "}
                  • {formatPercent(item.weight_pct)} • {formatUsdInM(item.value_usd)}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={text.common.noDataTitle} description={t.empty.closed} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
          )}
        </div>
      </section>
    </main>
  );
}
