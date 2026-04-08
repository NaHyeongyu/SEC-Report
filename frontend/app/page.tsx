"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { getCrowdedTrades, getManagerCards, getMarketOverview } from "@/lib/api";
import { useLanguage } from "@/components/language-provider";
import { getManagerDisplayName } from "@/lib/manager-display";
import { formatUsdInM } from "@/lib/number-format";
import { cn } from "@/lib/utils";

const ROW_LIMIT = 10;
const SEC_SEARCH_URL = "https://www.sec.gov/edgar/search/";

function toPercent(value: number | null | undefined, withSign = false) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  const prefix = withSign && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}%`;
}

function toSignedNumber(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  if (value > 0) {
    return `+${value}`;
  }
  return `${value}`;
}

function DeltaCell({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Minus className="size-3" />
        <span className="numeric">-</span>
      </span>
    );
  }
  if (value > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-signal-up">
        <TrendingUp className="size-3" />
        <span className="numeric">{toSignedNumber(value)}</span>
      </span>
    );
  }
  if (value < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-signal-down">
        <TrendingDown className="size-3" />
        <span className="numeric">{toSignedNumber(value)}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Minus className="size-3" />
      <span className="numeric">0</span>
    </span>
  );
}

type ConcentrationStyle = "focused" | "balanced" | "diversified";

function resolveConcentrationStyle(top5Concentration: number): ConcentrationStyle {
  if (top5Concentration > 40) {
    return "focused";
  }
  if (top5Concentration >= 25) {
    return "balanced";
  }
  return "diversified";
}

const concentrationClasses: Record<ConcentrationStyle, string> = {
  focused: "border-signal-down/25 bg-signal-down/10 text-signal-down",
  balanced: "border-primary/25 bg-primary/10 text-primary",
  diversified: "border-signal-up/25 bg-signal-up/10 text-signal-up"
};

export default function HomePage() {
  const { text } = useLanguage();
  const t = text.homePage;

  const overviewQuery = useQuery({
    queryKey: ["home-overview"],
    queryFn: () => getMarketOverview()
  });

  const crowdedQuery = useQuery({
    queryKey: ["home-crowded"],
    queryFn: () =>
      getCrowdedTrades({
        sort: "holders_desc",
        limit: ROW_LIMIT,
        includeTotal: false
      })
  });

  const inflowQuery = useQuery({
    queryKey: ["home-inflow"],
    queryFn: () =>
      getCrowdedTrades({
        sort: "new_entries_desc",
        limit: ROW_LIMIT * 2,
        includeTotal: false
      })
  });

  const concentrationQuery = useQuery({
    queryKey: ["home-concentration"],
    queryFn: () =>
      getManagerCards({
        sort: "concentration_desc",
        limit: ROW_LIMIT,
        includeTopHoldings: false
      })
  });

  const topStock = overviewQuery.data?.top_stock;
  const inflowItems = useMemo(() => {
    return (inflowQuery.data?.items ?? [])
      .map((item) => ({
        ...item,
        inflowCount: item.new_manager_count ?? Math.max(item.holders_delta ?? 0, 0)
      }))
      .filter((item) => item.inflowCount > 0)
      .sort((a, b) => b.inflowCount - a.inflowCount || b.holder_count - a.holder_count)
      .slice(0, ROW_LIMIT);
  }, [inflowQuery.data?.items]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <section>
        <Card className="p-5">
          <h2 className="text-2xl">{t.overview.title}</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{t.overview.cards.totalInstitutions}</p>
              <p className="numeric mt-1 text-2xl font-semibold text-primary">{overviewQuery.data?.total_managers.toLocaleString() ?? "-"}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{t.overview.cards.totalValue}</p>
              <p className="numeric mt-1 text-2xl font-semibold text-primary">{formatUsdInM(overviewQuery.data?.total_value_usd ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{t.overview.cards.avgHoldings}</p>
              <p className="numeric mt-1 text-2xl font-semibold text-primary">
                {overviewQuery.data?.avg_holdings_count !== undefined ? overviewQuery.data.avg_holdings_count.toFixed(1) : "-"}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{t.overview.cards.topCrowdedStock}</p>
              {topStock ? (
                <Link href={`/stocks/${topStock.stock_key}`} className="mt-1 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
                  <EntityLogo name={topStock.issuer} ticker={topStock.ticker} size={18} />
                  <span className="truncate">{topStock.issuer}</span>
                </Link>
              ) : (
                <p className="mt-1 text-sm">-</p>
              )}
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">{t.overview.cards.newEntries}</p>
              <p className="numeric mt-1 text-2xl font-semibold text-primary">{(overviewQuery.data?.new_entries_count ?? 0).toLocaleString()}</p>
            </Card>
          </div>
        </Card>
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-2xl">{t.crowded.title}</h2>
          {crowdedQuery.isLoading ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.loading}</p>
          ) : crowdedQuery.isError ? (
            <p className="mt-4 text-sm text-signal-exit">{t.failed}</p>
          ) : crowdedQuery.data?.items.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-2 py-2 text-left">{t.crowded.columns.stock}</th>
                    <th className="px-2 py-2 text-right">{t.crowded.columns.holders}</th>
                    <th className="px-2 py-2 text-right">{t.crowded.columns.avgWeight}</th>
                    <th className="px-2 py-2 text-right">{t.crowded.columns.deltaHolders}</th>
                  </tr>
                </thead>
                <tbody>
                  {crowdedQuery.data.items.map((item) => (
                    <tr key={item.stock_key} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                      <td className="px-2 py-2">
                        <Link href={`/stocks/${item.stock_key}`} className="inline-flex items-center gap-2 font-semibold hover:text-primary">
                          <EntityLogo name={item.issuer} ticker={item.ticker} size={18} />
                          <span>{item.issuer}</span>
                        </Link>
                      </td>
                      <td className="numeric px-2 py-2 text-right font-semibold text-primary">{item.holder_count}</td>
                      <td className="numeric px-2 py-2 text-right">{toPercent(item.avg_weight_pct)}</td>
                      <td className="px-2 py-2 text-right">
                        <DeltaCell value={item.holders_delta} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState title={text.common.noDataTitle} description={t.crowded.empty} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-2xl">{t.inflow.title}</h2>
          {inflowQuery.isLoading ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.loading}</p>
          ) : inflowQuery.isError ? (
            <p className="mt-4 text-sm text-signal-exit">{t.failed}</p>
          ) : inflowItems.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-2 py-2 text-left">{t.inflow.columns.stock}</th>
                    <th className="px-2 py-2 text-right">{t.inflow.columns.newInstitutions}</th>
                    <th className="px-2 py-2 text-right">{t.inflow.columns.avgWeight}</th>
                  </tr>
                </thead>
                <tbody>
                  {inflowItems.map((item) => (
                    <tr key={`inflow-${item.stock_key}`} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                      <td className="px-2 py-2">
                        <Link href={`/stocks/${item.stock_key}`} className="inline-flex items-center gap-2 font-semibold hover:text-primary">
                          <EntityLogo name={item.issuer} ticker={item.ticker} size={18} />
                          <span>{item.issuer}</span>
                        </Link>
                      </td>
                      <td className="numeric px-2 py-2 text-right font-semibold text-primary">{item.inflowCount}</td>
                      <td className="numeric px-2 py-2 text-right">{toPercent(item.avg_weight_pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState title={text.common.noDataTitle} description={t.inflow.empty} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
            </div>
          )}
        </Card>
      </section>

      <section className="mt-6">
        <Card className="p-5">
          <h2 className="text-2xl">{t.concentration.title}</h2>
          {concentrationQuery.isLoading ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.loading}</p>
          ) : concentrationQuery.isError ? (
            <p className="mt-4 text-sm text-signal-exit">{t.failed}</p>
          ) : concentrationQuery.data?.items.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-2 py-2 text-left">{t.concentration.columns.manager}</th>
                    <th className="px-2 py-2 text-left">{t.concentration.columns.style}</th>
                    <th className="px-2 py-2 text-right">{t.concentration.columns.top5}</th>
                    <th className="px-2 py-2 text-right">{t.concentration.columns.holdings}</th>
                    <th className="px-2 py-2 text-right">{t.concentration.columns.totalValue}</th>
                    <th className="px-2 py-2 text-right">{t.concentration.columns.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {concentrationQuery.data.items.map((item) => {
                    const style = resolveConcentrationStyle(item.top5_concentration_pct);
                    return (
                      <tr key={item.cik} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                        <td className="px-2 py-2">
                          <Link href={`/managers/${item.cik}`} className="inline-flex items-center gap-2 font-semibold hover:text-primary">
                            <EntityLogo name={item.name} managerCik={item.cik} size={18} />
                            <span>{getManagerDisplayName(item.name, item.cik)}</span>
                          </Link>
                        </td>
                        <td className="px-2 py-2">
                          <span className={cn("rounded-full border px-2 py-1 text-xs font-semibold", concentrationClasses[style])}>
                            {t.concentration.style[style]}
                          </span>
                        </td>
                        <td className="numeric px-2 py-2 text-right">{toPercent(item.top5_concentration_pct)}</td>
                        <td className="numeric px-2 py-2 text-right">{item.holdings_count.toLocaleString()}</td>
                        <td className="numeric px-2 py-2 text-right">{formatUsdInM(item.total_value_usd)}</td>
                        <td className="px-2 py-2 text-right">
                          <Link href={`/managers/${item.cik}`} className="text-xs font-semibold text-primary hover:underline">
                            {t.analyze}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState title={text.common.noDataTitle} description={t.emptyConcentration} actionLabel={text.common.viewSource} actionHref={SEC_SEARCH_URL} />
            </div>
          )}
        </Card>
      </section>
    </main>
  );
}
