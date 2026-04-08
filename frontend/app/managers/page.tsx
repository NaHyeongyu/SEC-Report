"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Minus, Search, TrendingDown, TrendingUp, X } from "lucide-react";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";
import {
  getCrowdedTrades,
  getManagerCards,
  getManagerSummary,
  getMarketOverview,
  getMarketPeriods,
  getStockHolders,
  getStockSummary,
  type CrowdedTradeItem,
  type ManagerCard
} from "@/lib/api";
import { getManagerDisplayName } from "@/lib/manager-display";
import { formatUsdInM } from "@/lib/number-format";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;
const CROWDED_LIMIT = 15;
const SEC_SEARCH_URL = "https://www.sec.gov/edgar/search/";

function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return `${value.toFixed(2)}%`;
}

function DeltaBadge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return (
      <span className="numeric inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
        <Minus className="size-3" />-
      </span>
    );
  }
  const positive = value >= 0;
  return (
    <span
      className={cn(
        "numeric inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold",
        positive ? "border-signal-up/25 bg-signal-up/10 text-signal-up" : "border-signal-down/25 bg-signal-down/10 text-signal-down"
      )}
    >
      {positive ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
      {positive ? "+" : ""}
      {value.toFixed(2)}%
    </span>
  );
}

function ManagerCardItem({
  card,
  selected,
  onToggleCompare,
  labels
}: {
  card: ManagerCard;
  selected: boolean;
  onToggleCompare: (cik: string) => void;
  labels: {
    comparing: string;
    compare: string;
    totalValue: string;
    top5: string;
    qoq: string;
    topHoldings: string;
  };
}) {
  return (
    <Card className="group h-full border-border bg-card p-4 transition hover:-translate-y-0.5">
      <div className="mb-3 h-0.5 rounded-full bg-primary/90" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/managers/${card.cik}`} className="inline-flex items-center gap-2 text-lg font-semibold text-foreground hover:text-primary">
            <EntityLogo name={card.name} managerCik={card.cik} size={20} />
            <span>{getManagerDisplayName(card.name, card.cik)}</span>
          </Link>
          <p className="text-xs text-muted-foreground">CIK {card.cik}</p>
        </div>
        <button
          type="button"
          className={cn(
            "rounded-lg border px-2 py-1 text-xs font-semibold transition",
            selected ? "border-primary bg-primary/15 text-primary" : "border-border bg-background text-muted-foreground hover:border-primary"
          )}
          onClick={() => onToggleCompare(card.cik)}
        >
          {selected ? labels.comparing : labels.compare}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-background/70 p-2">
          <p className="text-muted-foreground">{labels.totalValue}</p>
          <p className="mt-1 font-semibold text-foreground">{formatUsdInM(card.total_value_usd)}</p>
        </div>
        <div className="rounded-lg bg-background/70 p-2">
          <p className="text-muted-foreground">{labels.top5}</p>
          <p className="mt-1 font-semibold text-foreground">{formatPercent(card.top5_concentration_pct)}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-xs">
        <p className="text-muted-foreground">{labels.qoq}</p>
        <DeltaBadge value={card.qoq_delta_pct} />
      </div>

      <div className="mt-3 space-y-1">
        <p className="text-xs font-semibold text-muted-foreground">{labels.topHoldings}</p>
        {card.top_holdings.map((holding, index) => (
          <Link
            key={`${card.cik}-${holding.stock_key}`}
            href={`/stocks/${holding.stock_key}`}
            className={cn(
              "flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-2 py-1 text-xs transition",
              index === 0 ? "group-hover:border-primary group-hover:bg-primary/10" : ""
            )}
          >
            <span className="inline-flex min-w-0 items-center gap-2 pr-2">
              <EntityLogo name={holding.issuer} ticker={holding.ticker} size={16} />
              <span className="truncate text-foreground">{holding.issuer}</span>
            </span>
            <span className="text-muted-foreground">{formatPercent(holding.weight_pct)}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

export default function ManagersPage() {
  const { text } = useLanguage();
  const t = text.marketDashboard;
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("total_value_desc");
  const [offset, setOffset] = useState(0);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [selectedCompare, setSelectedCompare] = useState<string[]>([]);
  const [selectedStockKey, setSelectedStockKey] = useState<string | null>(null);

  const periodsQuery = useQuery({
    queryKey: ["market-periods"],
    queryFn: () => getMarketPeriods({ limit: 8 })
  });

  useEffect(() => {
    if (!selectedPeriod && periodsQuery.data?.periods?.length) {
      setSelectedPeriod(periodsQuery.data.periods[0]);
    }
  }, [periodsQuery.data?.periods, selectedPeriod]);

  const overviewQuery = useQuery({
    queryKey: ["market-overview", selectedPeriod],
    queryFn: () => getMarketOverview(selectedPeriod ? { reportPeriod: selectedPeriod } : undefined),
    enabled: !!selectedPeriod
  });

  const crowdedQuery = useQuery({
    queryKey: ["crowded-trades", selectedPeriod],
    queryFn: () =>
      getCrowdedTrades(
        selectedPeriod
          ? {
              reportPeriod: selectedPeriod,
              sort: "holders_desc",
              limit: CROWDED_LIMIT
            }
          : undefined
      ),
    enabled: !!selectedPeriod
  });

  const managerCardsQuery = useQuery({
    queryKey: ["manager-cards", selectedPeriod, search, sort, offset],
    queryFn: () =>
      getManagerCards({
        reportPeriod: selectedPeriod ?? undefined,
        q: search || undefined,
        sort,
        limit: PAGE_SIZE,
        offset
      }),
    enabled: !!selectedPeriod
  });

  const compareQueries = useQueries({
    queries: selectedCompare.map((cik) => ({
      queryKey: ["manager-compare", cik, selectedPeriod],
      queryFn: () => getManagerSummary(cik),
      enabled: !!selectedPeriod
    }))
  });

  const stockSummaryQuery = useQuery({
    queryKey: ["stock-summary", selectedStockKey, selectedPeriod],
    queryFn: () => getStockSummary(selectedStockKey as string, selectedPeriod ? { reportPeriod: selectedPeriod } : undefined),
    enabled: !!selectedStockKey
  });

  const stockHoldersQuery = useQuery({
    queryKey: ["stock-holders", selectedStockKey, selectedPeriod],
    queryFn: () =>
      getStockHolders(selectedStockKey as string, {
        reportPeriod: selectedPeriod ?? undefined,
        limit: 20,
        sort: "weight_desc"
      }),
    enabled: !!selectedStockKey
  });

  const cards = managerCardsQuery.data?.items ?? [];
  const totalCards = managerCardsQuery.data?.total ?? 0;

  const canPrev = offset > 0;
  const canNext = offset + PAGE_SIZE < totalCards;

  const toggleCompare = (cik: string) => {
    setSelectedCompare((prev) => {
      if (prev.includes(cik)) {
        return prev.filter((item) => item !== cik);
      }
      if (prev.length >= 2) {
        return [prev[1], cik];
      }
      return [...prev, cik];
    });
  };

  const crowdedItems: CrowdedTradeItem[] = crowdedQuery.data?.items ?? [];

  const topStockText = useMemo(() => {
    const topStock = overviewQuery.data?.top_stock;
    if (!topStock) {
      return "-";
    }
    return `${topStock.issuer} (${topStock.holder_count})`;
  }, [overviewQuery.data?.top_stock]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border border-border bg-card p-5 shadow-[0_8px_24px_rgba(16,24,40,0.06)] md:p-8">
        <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <div className="relative min-w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="border-border bg-background pl-9 text-foreground"
                placeholder={text.managersPage.searchPlaceholder}
                value={search}
                onChange={(event) => {
                  setOffset(0);
                  setSearch(event.target.value);
                }}
              />
            </div>
            <select
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground"
              value={selectedPeriod ?? ""}
              onChange={(event) => {
                setOffset(0);
                setSelectedPeriod(event.target.value || null);
              }}
            >
              {(periodsQuery.data?.periods ?? []).map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
            <select
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground"
              value={sort}
              onChange={(event) => {
                setOffset(0);
                setSort(event.target.value);
              }}
            >
              <option value="total_value_desc">{t.controls.valueDesc}</option>
              <option value="qoq_desc">{t.controls.qoqDesc}</option>
              <option value="concentration_desc">{t.controls.concentrationDesc}</option>
              <option value="name_asc">{t.controls.name}</option>
            </select>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.summary.totalManagers}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{overviewQuery.data?.total_managers.toLocaleString() ?? "-"}</p>
          </Card>
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.summary.totalValue}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{formatUsdInM(overviewQuery.data?.total_value_usd ?? 0)}</p>
          </Card>
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.summary.mostHeld}</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{topStockText}</p>
          </Card>
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.summary.newEntries}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{overviewQuery.data?.new_entries_count.toLocaleString() ?? "-"}</p>
          </Card>
        </div>
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_2fr]">
        <Card className="border-border bg-card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl text-foreground">{t.crowded.title}</h2>
            <Link href={overviewQuery.data?.top_stock ? `/stocks/${overviewQuery.data.top_stock.stock_key}` : "#"} className="text-xs text-primary hover:underline">
              {t.crowded.openTopStock}
            </Link>
          </div>
          {crowdedQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t.crowded.loading}</p>
          ) : crowdedItems.length === 0 ? (
            <EmptyState
              title={text.common.noDataTitle}
              description={t.crowded.empty}
              actionLabel={text.common.viewSource}
              actionHref={SEC_SEARCH_URL}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-2 py-2 text-left">{t.crowded.stock}</th>
                    <th className="px-2 py-2 text-right">{t.crowded.holders}</th>
                    <th className="px-2 py-2 text-right">{t.crowded.avgWeight}</th>
                  </tr>
                </thead>
                <tbody>
                  {crowdedItems.map((item) => (
                    <tr key={item.stock_key} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 text-left font-semibold text-foreground hover:text-primary"
                          onClick={() => setSelectedStockKey(item.stock_key)}
                        >
                          <EntityLogo name={item.issuer} ticker={item.ticker} size={18} />
                          <span>{item.issuer}</span>
                        </button>
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-primary">{item.holder_count}</td>
                      <td className="px-2 py-2 text-right text-foreground">{formatPercent(item.avg_weight_pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div>
          {selectedCompare.length > 0 ? (
            <Card className="mb-4 border-primary/40 bg-card">
              <h3 className="text-sm font-semibold text-primary">
                {t.comparePanel.title} ({selectedCompare.length}/2)
              </h3>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {compareQueries.map((query, index) => (
                    <div key={selectedCompare[index]} className="rounded-xl border border-border bg-background/70 p-3 text-sm">
                    {query.isLoading ? (
                      <p className="text-muted-foreground">{t.comparePanel.loading}</p>
                    ) : query.isError ? (
                      <p className="text-signal-exit">{t.comparePanel.failed}</p>
                    ) : query.data ? (
                      <>
                        <p className="inline-flex items-center gap-2 font-semibold text-foreground">
                          <EntityLogo name={query.data.name} managerCik={query.data.cik} size={18} />
                          <span>{getManagerDisplayName(query.data.name, query.data.cik)}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">CIK {query.data.cik}</p>
                        <div className="mt-2 space-y-1 text-xs text-foreground">
                          <p>
                            {t.comparePanel.totalValue}: {formatUsdInM(query.data.total_value_usd)}
                          </p>
                          <p>
                            {t.comparePanel.holdings}: {query.data.holdings_count.toLocaleString()}
                          </p>
                          <p>
                            {t.comparePanel.top5}: {formatPercent(query.data.top5_weight_pct)}
                          </p>
                          <p>
                            {t.comparePanel.qoq}: {formatPercent(query.data.qoq_delta_pct)}
                          </p>
                        </div>
                      </>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            {cards.map((card) => (
              <ManagerCardItem
                key={card.cik}
                card={card}
                selected={selectedCompare.includes(card.cik)}
                onToggleCompare={toggleCompare}
                labels={t.cards}
              />
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between">
            <p className="numeric text-xs text-muted-foreground">
              {offset + 1} - {Math.min(offset + PAGE_SIZE, totalCards)} / {totalCards}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                className="rounded-lg border border-border px-3 py-1 text-xs text-foreground disabled:opacity-40"
              >
                {t.pagination.prev}
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                className="rounded-lg border border-border px-3 py-1 text-xs text-foreground disabled:opacity-40"
              >
                {t.pagination.next}
              </button>
            </div>
          </div>
        </div>
      </section>

      {selectedStockKey ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="max-h-[80vh] w-full max-w-3xl overflow-auto rounded-2xl border border-border bg-card p-5 shadow-[0_16px_36px_rgba(16,24,40,0.12)]">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">{t.stockModal.title}</p>
                <h3 className="text-2xl text-foreground">{stockSummaryQuery.data?.issuer ?? t.stockModal.loading}</h3>
                {stockSummaryQuery.data ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.crowded.holders} {stockSummaryQuery.data.holder_count} • {t.crowded.avgWeight}{" "}
                    {formatPercent(stockSummaryQuery.data.avg_weight_pct)}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSelectedStockKey(null)}
                className="rounded-lg border border-border p-1 text-muted-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {stockHoldersQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{t.stockModal.loading}</p>
            ) : stockHoldersQuery.isError ? (
              <p className="text-sm text-signal-exit">{t.stockModal.failed}</p>
            ) : (
              <>
                {(stockHoldersQuery.data?.items ?? []).length ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-xs">
                        <thead>
                          <tr className="border-b border-border bg-table-head text-muted-foreground">
                            <th className="px-2 py-2 text-left">{t.stockModal.holders}</th>
                            <th className="px-2 py-2 text-right">{t.stockModal.weight}</th>
                            <th className="px-2 py-2 text-right">{t.stockModal.value}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(stockHoldersQuery.data?.items ?? []).map((row) => (
                            <tr key={row.manager_cik} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                              <td className="px-2 py-2">
                                <Link href={`/managers/${row.manager_cik}`} className="inline-flex items-center gap-2 font-semibold text-foreground hover:text-primary">
                                  <EntityLogo name={row.manager_name} managerCik={row.manager_cik} size={16} />
                                  <span>{getManagerDisplayName(row.manager_name, row.manager_cik)}</span>
                                </Link>
                                {row.is_new ? (
                                  <span className="ml-2 rounded border border-signal-new/25 bg-signal-new/10 px-1.5 py-0.5 text-[11px] font-semibold text-signal-new">
                                    {text.common.newTag}
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-2 py-2 text-right text-foreground">{formatPercent(row.weight_pct)}</td>
                              <td className="px-2 py-2 text-right text-foreground">{formatUsdInM(row.value_usd)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Link href={`/stocks/${selectedStockKey}`} className="rounded-lg border border-brand-accent/25 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
                        {t.stockModal.openDetail}
                      </Link>
                    </div>
                  </>
                ) : (
                  <EmptyState
                    title={text.common.noDataTitle}
                    description={t.stockModal.empty}
                    actionLabel={text.common.viewSource}
                    actionHref={SEC_SEARCH_URL}
                  />
                )}
              </>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
