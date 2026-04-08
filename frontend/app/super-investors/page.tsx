"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";

import { useLanguage } from "@/components/language-provider";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityLogo } from "@/components/ui/entity-logo";
import { Input } from "@/components/ui/input";
import { InlineSpinner } from "@/components/ui/inline-spinner";
import { clearAdminSession, loadAdminAccessToken } from "@/lib/admin-auth";
import { getSuperInvestors, syncManager, syncSuperInvestors } from "@/lib/api";
import { getManagerDisplayName } from "@/lib/manager-display";

function formatDate(value: string | null | undefined): string {
  if (!value) {
    return "-";
  }
  return value.slice(0, 10);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function SuperInvestorsPage() {
  const { text } = useLanguage();
  const t = text.superInvestorsPage;
  const [search, setSearch] = useState("");
  const [queuedJobIds, setQueuedJobIds] = useState<string[]>([]);
  const [adminAccessToken, setAdminAccessToken] = useState<string | null>(null);

  const superInvestorsQuery = useQuery({
    queryKey: ["super-investors"],
    queryFn: () => getSuperInvestors()
  });

  const syncAllMutation = useMutation({
    mutationFn: async () => {
      const token = adminAccessToken ?? loadAdminAccessToken();
      if (!token) {
        throw new Error("관리자 페이지(/admin)에서 먼저 로그인해 주세요.");
      }
      setAdminAccessToken(token);
      return syncSuperInvestors({ adminAccessToken: token });
    },
    onSuccess: (data) => {
      setQueuedJobIds(data.job_ids);
      void superInvestorsQuery.refetch();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("forbidden") || message.includes("403")) {
        clearAdminSession();
        setAdminAccessToken(null);
      }
    }
  });

  const syncOneMutation = useMutation({
    mutationFn: async (cik: string) => {
      const token = adminAccessToken ?? loadAdminAccessToken();
      if (!token) {
        throw new Error("관리자 페이지(/admin)에서 먼저 로그인해 주세요.");
      }
      setAdminAccessToken(token);
      return syncManager(cik, { adminAccessToken: token });
    },
    onSuccess: (data) => {
      setQueuedJobIds((prev) => [data.job_id, ...prev].slice(0, 10));
      void superInvestorsQuery.refetch();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("forbidden") || message.includes("403")) {
        clearAdminSession();
        setAdminAccessToken(null);
      }
    }
  });

  useEffect(() => {
    setAdminAccessToken(loadAdminAccessToken());
  }, []);

  const syncErrorMessage =
    (syncAllMutation.error instanceof Error && syncAllMutation.error.message) ||
    (syncOneMutation.error instanceof Error && syncOneMutation.error.message) ||
    null;

  const items = superInvestorsQuery.data?.items;
  const filteredItems = useMemo(() => {
    const source = items ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) {
      return source;
    }
    return source.filter((item) => {
      const displayName = getManagerDisplayName(item.name, item.cik).toLowerCase();
      return displayName.includes(needle) || item.name.toLowerCase().includes(needle) || item.cik.includes(needle);
    });
  }, [items, search]);

  const totalCount = items?.length ?? 0;
  const withDataCount = (items ?? []).filter((item) => item.last_13f_period !== null).length;
  const noDataCount = totalCount - withDataCount;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
      <section className="rounded-3xl border border-border bg-card p-5 shadow-[0_8px_24px_rgba(16,24,40,0.06)] md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl text-foreground">{t.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative min-w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="border-border bg-background pl-9 text-foreground"
                placeholder={t.searchPlaceholder}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => syncAllMutation.mutate()}
              disabled={syncAllMutation.isPending}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-accent disabled:opacity-60"
            >
              {syncAllMutation.isPending ? (
                <span className="inline-flex items-center gap-2">
                  <InlineSpinner />
                  {t.syncAll}...
                </span>
              ) : (
                t.syncAll
              )}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.cards.configured}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{totalCount.toLocaleString()}</p>
          </Card>
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.cards.withData}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-primary">{withDataCount.toLocaleString()}</p>
          </Card>
          <Card className="border-border bg-background/70 p-4">
            <p className="text-xs text-muted-foreground">{t.cards.noData}</p>
            <p className="numeric mt-1 text-2xl font-semibold text-muted-foreground">{noDataCount.toLocaleString()}</p>
          </Card>
        </div>

        {queuedJobIds.length ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {t.enqueued}: {queuedJobIds.join(", ")}
          </p>
        ) : null}
        {syncErrorMessage ? (
          <p className="mt-2 text-xs text-signal-exit">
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
      </section>

      <section className="mt-6">
        <Card className="border-border bg-card">
          {superInvestorsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t.loading}</p>
          ) : superInvestorsQuery.isError ? (
            <p className="text-sm text-signal-exit">{t.failed}</p>
          ) : filteredItems.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-table-head text-muted-foreground">
                    <th className="px-3 py-2 text-left">{t.table.manager}</th>
                    <th className="px-3 py-2 text-left">{t.table.cik}</th>
                    <th className="px-3 py-2 text-left">{t.table.last13f}</th>
                    <th className="px-3 py-2 text-left">{t.table.lastSynced}</th>
                    <th className="px-3 py-2 text-left">{t.table.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr key={item.cik} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                      <td className="px-3 py-3">
                        <Link href={`/super-investors/${item.cik}`} className="inline-flex items-center gap-2 font-semibold text-foreground hover:text-primary">
                          <EntityLogo name={item.name} managerCik={item.cik} size={18} />
                          <span>{getManagerDisplayName(item.name, item.cik)}</span>
                        </Link>
                      </td>
                      <td className="numeric px-3 py-3 text-foreground">{item.cik}</td>
                      <td className="px-3 py-3 text-foreground">{formatDate(item.last_13f_period)}</td>
                      <td className="px-3 py-3 text-foreground">{formatDateTime(item.last_synced_at)}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/super-investors/${item.cik}`}
                            className="rounded-lg border border-border px-2 py-1 text-xs font-semibold text-foreground hover:border-primary hover:text-primary"
                          >
                            {t.table.openDetail}
                          </Link>
                          <button
                            type="button"
                            onClick={() => syncOneMutation.mutate(item.cik)}
                            disabled={syncOneMutation.isPending}
                            className="rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-white transition hover:bg-brand-accent disabled:opacity-60"
                          >
                            {syncOneMutation.isPending ? (
                              <span className="inline-flex items-center gap-1">
                                <InlineSpinner className="size-3 border-[1.5px]" />
                                {t.syncOne}
                              </span>
                            ) : (
                              t.syncOne
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={text.common.noDataTitle} description={t.failed} />
          )}
        </Card>
      </section>
    </main>
  );
}
