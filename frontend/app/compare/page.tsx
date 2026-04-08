"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Search, Trash2 } from "lucide-react";

import { useLanguage } from "@/components/language-provider";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { Input } from "@/components/ui/input";
import { comparePortfolio, getMarketPeriods, searchStocks, type StockSearch } from "@/lib/api";
import { getManagerDisplayName } from "@/lib/manager-display";

type SelectedHolding = {
  stock_key: string;
  issuer: string;
  ticker: string | null;
  weight_pct: number;
};

function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

function interpolate(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, String(value)), template);
}

export default function ComparePage() {
  const { text } = useLanguage();
  const t = text.comparePage;

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [scope, setScope] = useState<"all" | "super">("all");
  const [targetCiksText, setTargetCiksText] = useState("");
  const [limit, setLimit] = useState(20);
  const [matchLimit, setMatchLimit] = useState(5);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [selectedHoldings, setSelectedHoldings] = useState<SelectedHolding[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const periodsQuery = useQuery({
    queryKey: ["compare-periods"],
    queryFn: () => getMarketPeriods({ limit: 8 })
  });

  useEffect(() => {
    if (!selectedPeriod && periodsQuery.data?.periods?.length) {
      setSelectedPeriod(periodsQuery.data.periods[0]);
    }
  }, [periodsQuery.data?.periods, selectedPeriod]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const stockSearchQuery = useQuery({
    queryKey: ["compare-stock-search", debouncedSearch, selectedPeriod],
    queryFn: () =>
      searchStocks({
        q: debouncedSearch,
        reportPeriod: selectedPeriod ?? undefined,
        limit: 12
      }),
    enabled: debouncedSearch.length >= 1 && !!selectedPeriod
  });

  const compareMutation = useMutation({
    mutationFn: comparePortfolio
  });

  const result = compareMutation.data;

  const selectedKeys = useMemo(() => new Set(selectedHoldings.map((item) => item.stock_key)), [selectedHoldings]);
  const weightSum = useMemo(() => selectedHoldings.reduce((sum, item) => sum + (item.weight_pct || 0), 0), [selectedHoldings]);
  const summaryText = useMemo(() => {
    if (!result) {
      return "";
    }
    return interpolate(t.result.summary, {
      input: result.input_holdings_count,
      resolved: result.resolved_holdings_count,
      candidates: result.total_candidates
    });
  }, [result, t.result.summary]);

  const handleAddStock = (stock: StockSearch["items"][number]) => {
    setFormError(null);
    setSelectedHoldings((prev) => {
      if (prev.some((item) => item.stock_key === stock.stock_key)) {
        return prev;
      }
      return [
        ...prev,
        {
          stock_key: stock.stock_key,
          issuer: stock.issuer,
          ticker: stock.ticker,
          weight_pct: 10
        }
      ];
    });
  };

  const handleWeightChange = (stockKey: string, next: number) => {
    setSelectedHoldings((prev) =>
      prev.map((item) =>
        item.stock_key === stockKey
          ? {
              ...item,
              weight_pct: Number.isFinite(next) ? Math.max(0, next) : 0
            }
          : item
      )
    );
  };

  const handleRemove = (stockKey: string) => {
    setSelectedHoldings((prev) => prev.filter((item) => item.stock_key !== stockKey));
  };

  const handleRun = () => {
    const holdings = selectedHoldings
      .filter((item) => item.weight_pct > 0)
      .map((item) => ({
        stock_key: item.stock_key,
        weight_pct: item.weight_pct
      }));

    if (!holdings.length) {
      setFormError(t.input.errorNeedHolding);
      return;
    }

    setFormError(null);
    const targetCiks = targetCiksText
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    compareMutation.mutate({
      holdings,
      report_period: selectedPeriod ?? undefined,
      scope,
      target_ciks: targetCiks.length ? targetCiks : undefined,
      limit,
      match_limit: matchLimit
    });
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border border-border bg-card p-5 shadow-[0_8px_24px_rgba(16,24,40,0.06)] md:p-8">
        <h1 className="text-3xl text-foreground">{t.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card className="border-border bg-card p-4">
          <h2 className="text-xl text-foreground">{t.input.title}</h2>
          <label className="mt-3 block">
            <span className="text-xs text-muted-foreground">{t.input.searchLabel}</span>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t.input.searchPlaceholder}
                className="pl-9"
              />
            </div>
          </label>

          {debouncedSearch ? (
            <div className="mt-2 rounded-xl border border-border bg-background/60">
              {stockSearchQuery.isLoading ? (
                <p className="px-3 py-2 text-xs text-muted-foreground">{t.input.searchLoading}</p>
              ) : stockSearchQuery.data?.items.length ? (
                <ul className="max-h-52 overflow-auto">
                  {stockSearchQuery.data.items.map((item) => (
                    <li key={item.stock_key} className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2 last:border-b-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{item.issuer}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.ticker ?? "-"} • {item.holder_count}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddStock(item)}
                        disabled={selectedKeys.has(item.stock_key)}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold text-foreground hover:border-primary hover:text-primary disabled:opacity-40"
                      >
                        <Plus className="size-3.5" />
                        {t.input.add}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-2 text-xs text-muted-foreground">{t.input.searchEmpty}</p>
              )}
            </div>
          ) : null}

          <div className="mt-4">
            <h3 className="text-sm font-semibold text-foreground">{t.input.selectedTitle}</h3>
            {selectedHoldings.length ? (
              <div className="mt-2 overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-table-head text-muted-foreground">
                      <th className="px-2 py-2 text-left">{t.input.stockColumn}</th>
                      <th className="px-2 py-2 text-right">{t.input.weight}</th>
                      <th className="px-2 py-2 text-right">{t.input.actionColumn}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedHoldings.map((item) => (
                      <tr key={item.stock_key} className="border-b border-border/60">
                        <td className="px-2 py-2 text-foreground">{item.issuer}</td>
                        <td className="px-2 py-2 text-right">
                          <Input
                            type="number"
                            min={0}
                            step="0.1"
                            value={item.weight_pct}
                            onChange={(event) => handleWeightChange(item.stock_key, Number(event.target.value))}
                            className="ml-auto h-8 w-24 text-right text-xs"
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemove(item.stock_key)}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold text-muted-foreground hover:border-signal-exit hover:text-signal-exit"
                          >
                            <Trash2 className="size-3.5" />
                            {t.input.remove}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">{t.input.selectedEmpty}</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {t.input.weightSum}: <span className="numeric">{formatPercent(weightSum)}</span>
            </p>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t.input.scopeLabel}</span>
              <select
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                value={scope}
                onChange={(event) => setScope(event.target.value as "all" | "super")}
              >
                <option value="all">{t.input.scopeAll}</option>
                <option value="super">{t.input.scopeSuper}</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t.input.periodLabel}</span>
              <select
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                value={selectedPeriod ?? ""}
                onChange={(event) => setSelectedPeriod(event.target.value || null)}
              >
                {(periodsQuery.data?.periods ?? []).map((period) => (
                  <option key={period} value={period}>
                    {period}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-muted-foreground">{t.input.targetCikLabel}</span>
              <Input
                value={targetCiksText}
                onChange={(event) => setTargetCiksText(event.target.value)}
                placeholder={t.input.targetCikPlaceholder}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t.input.limitLabel}</span>
              <Input
                type="number"
                min={1}
                max={200}
                value={limit}
                onChange={(event) => setLimit(Math.max(1, Math.min(200, Number(event.target.value) || 20)))}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t.input.matchLimitLabel}</span>
              <Input
                type="number"
                min={1}
                max={20}
                value={matchLimit}
                onChange={(event) => setMatchLimit(Math.max(1, Math.min(20, Number(event.target.value) || 5)))}
              />
            </label>
          </div>

          {formError ? <p className="mt-3 text-xs text-signal-exit">{formError}</p> : null}

          <button
            type="button"
            onClick={handleRun}
            disabled={compareMutation.isPending || periodsQuery.isLoading}
            className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-accent disabled:opacity-60"
          >
            {compareMutation.isPending ? t.input.running : t.input.run}
          </button>
        </Card>

        <Card className="border-border bg-card p-4">
          <h2 className="text-xl text-foreground">{t.result.title}</h2>
          {compareMutation.isError ? (
            <p className="mt-2 text-sm text-signal-exit">{(compareMutation.error as Error).message}</p>
          ) : null}
          {result ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">{summaryText}</p>
              {result.unresolved_inputs.length ? (
                <p className="mt-2 text-xs text-signal-down">
                  {t.result.unresolved}: {result.unresolved_inputs.join(", ")}
                </p>
              ) : null}

              {result.items.length ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-table-head text-muted-foreground">
                        <th className="px-2 py-2 text-left">{t.result.columns.rank}</th>
                        <th className="px-2 py-2 text-left">{t.result.columns.manager}</th>
                        <th className="px-2 py-2 text-right">{t.result.columns.similarity}</th>
                        <th className="px-2 py-2 text-right">{t.result.columns.overlap}</th>
                        <th className="px-2 py-2 text-right">{t.result.columns.cosine}</th>
                        <th className="px-2 py-2 text-right">{t.result.columns.jaccard}</th>
                        <th className="px-2 py-2 text-left">{t.result.columns.matched}</th>
                        <th className="px-2 py-2 text-right">{t.result.columns.action}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.map((item, index) => {
                        const href = item.is_super_investor ? `/super-investors/${item.cik}` : `/managers/${item.cik}`;
                        const matched = item.matched_holdings
                          .slice(0, 2)
                          .map((holding) => `${holding.issuer} (${holding.overlap_weight_pct.toFixed(1)}%)`)
                          .join(", ");

                        return (
                          <tr key={item.cik} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                            <td className="numeric px-2 py-2 text-foreground">{index + 1}</td>
                            <td className="px-2 py-2">
                              <Link href={href} className="inline-flex items-center gap-2 font-semibold text-foreground hover:text-primary">
                                <EntityLogo name={item.name} managerCik={item.cik} size={16} />
                                <span>{getManagerDisplayName(item.name, item.cik)}</span>
                              </Link>
                            </td>
                            <td className="numeric px-2 py-2 text-right text-foreground">{formatPercent(item.similarity_pct)}</td>
                            <td className="numeric px-2 py-2 text-right text-foreground">{formatPercent(item.overlap_weight_pct)}</td>
                            <td className="numeric px-2 py-2 text-right text-foreground">{formatPercent(item.cosine_similarity_pct)}</td>
                            <td className="numeric px-2 py-2 text-right text-foreground">{formatPercent(item.jaccard_similarity_pct)}</td>
                            <td className="px-2 py-2 text-xs text-muted-foreground">{matched || t.result.noOverlap}</td>
                            <td className="px-2 py-2 text-right">
                              <Link href={href} className="text-xs font-semibold text-primary hover:underline">
                                {t.result.openDetail}
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-3">
                  <EmptyState title={text.common.noDataTitle} description={t.result.empty} />
                </div>
              )}
            </>
          ) : (
            <div className="mt-3">
              <EmptyState title={text.common.noDataTitle} description={t.result.empty} />
            </div>
          )}
        </Card>
      </section>
    </main>
  );
}
