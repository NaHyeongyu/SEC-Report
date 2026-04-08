"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InlineSpinner } from "@/components/ui/inline-spinner";
import { clearAdminSession, loadAdminAccessToken, loadAdminUsername, saveAdminSession } from "@/lib/admin-auth";
import { getAdminMe, getJob, getSuperInvestors, loginAdmin, syncManager, syncSuperInvestors } from "@/lib/api";

type TrackedJob = {
  jobId: string;
  requestedCik: string | null;
  status: string;
  error: string | null;
  updatedAt: number;
};

const TERMINAL_STATUSES = new Set(["success", "failure", "failed", "error"]);

function isTerminalStatus(status: string): boolean {
  return TERMINAL_STATUSES.has(status.toLowerCase());
}

function normalizeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "Unknown error";
}

function looksUnauthorized(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes("401") || normalized.includes("403") || normalized.includes("unauthorized") || normalized.includes("forbidden");
}

function mergeJobs(current: TrackedJob[], updates: TrackedJob[]): TrackedJob[] {
  const byId = new Map(current.map((job) => [job.jobId, job]));
  let changed = false;

  for (const next of updates) {
    const prev = byId.get(next.jobId);
    if (
      !prev ||
      prev.status !== next.status ||
      prev.error !== next.error ||
      prev.requestedCik !== next.requestedCik
    ) {
      byId.set(next.jobId, next);
      changed = true;
    }
  }

  if (!changed) {
    return current;
  }

  return Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 50);
}

export default function AdminPage() {
  const { text } = useLanguage();
  const t = text.adminPage;

  const [adminAccessToken, setAdminAccessToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [targetCik, setTargetCik] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<TrackedJob[]>([]);

  useEffect(() => {
    const token = loadAdminAccessToken();
    const username = loadAdminUsername();
    setAdminAccessToken(token);
    setAdminUsername(username);
    if (username) {
      setLoginId(username);
    }
  }, []);

  const meQuery = useQuery({
    queryKey: ["admin-me", adminAccessToken],
    queryFn: () => getAdminMe({ adminAccessToken: adminAccessToken as string }),
    enabled: !!adminAccessToken,
    retry: false
  });

  useEffect(() => {
    if (!adminAccessToken) {
      return;
    }
    if (meQuery.data?.username) {
      setAdminUsername(meQuery.data.username);
      setLoginId(meQuery.data.username);
      setActionError(null);
      return;
    }
    if (meQuery.isError) {
      clearAdminSession();
      setAdminAccessToken(null);
      setAdminUsername(null);
      setJobs([]);
      setActionError(t.auth.sessionExpired);
    }
  }, [adminAccessToken, meQuery.data?.username, meQuery.isError, t.auth.sessionExpired]);

  const loginMutation = useMutation({
    mutationFn: async () => {
      if (!loginId.trim() || !loginPassword) {
        throw new Error(t.auth.missingCredentials);
      }
      return loginAdmin({ username: loginId.trim(), password: loginPassword });
    },
    onSuccess: (data) => {
      saveAdminSession(data.access_token, data.username);
      setAdminAccessToken(data.access_token);
      setAdminUsername(data.username);
      setLoginPassword("");
      setActionError(null);
    },
    onError: (error) => {
      const message = normalizeError(error);
      if (looksUnauthorized(message)) {
        clearAdminSession();
        setAdminAccessToken(null);
        setAdminUsername(null);
      }
      setActionError(message);
    }
  });

  const superInvestorsQuery = useQuery({
    queryKey: ["super-investors"],
    queryFn: () => getSuperInvestors()
  });

  const syncAllMutation = useMutation({
    mutationFn: async () => {
      if (!adminAccessToken) {
        throw new Error(t.auth.loginRequired);
      }
      return syncSuperInvestors({ adminAccessToken });
    },
    onSuccess: (data) => {
      const now = Date.now();
      setJobs((prev) =>
        mergeJobs(
          prev,
          data.job_ids.map((jobId, index) => ({
            jobId,
            requestedCik: data.requested_ciks[index] ?? null,
            status: "queued",
            error: null,
            updatedAt: now
          }))
        )
      );
      setActionError(null);
    },
    onError: (error) => {
      const message = normalizeError(error);
      if (looksUnauthorized(message)) {
        clearAdminSession();
        setAdminAccessToken(null);
        setAdminUsername(null);
      }
      setActionError(message);
    }
  });

  const syncOneMutation = useMutation({
    mutationFn: async (cik: string) => {
      if (!adminAccessToken) {
        throw new Error(t.auth.loginRequired);
      }
      return syncManager(cik, { adminAccessToken });
    },
    onSuccess: (data, cik) => {
      setJobs((prev) =>
        mergeJobs(prev, [
          {
            jobId: data.job_id,
            requestedCik: cik,
            status: "queued",
            error: null,
            updatedAt: Date.now()
          }
        ])
      );
      setActionError(null);
    },
    onError: (error) => {
      const message = normalizeError(error);
      if (looksUnauthorized(message)) {
        clearAdminSession();
        setAdminAccessToken(null);
        setAdminUsername(null);
      }
      setActionError(message);
    }
  });

  useEffect(() => {
    if (!adminAccessToken) {
      return;
    }
    const pending = jobs.filter((job) => !isTerminalStatus(job.status));
    if (!pending.length) {
      return;
    }

    let cancelled = false;

    const poll = async () => {
      const updates = await Promise.all(
        pending.map(async (job) => {
          try {
            const payload = await getJob(job.jobId, { adminAccessToken });
            return {
              jobId: job.jobId,
              requestedCik: job.requestedCik,
              status: payload.status,
              error: payload.error ?? null,
              updatedAt: Date.now()
            };
          } catch (error) {
            return {
              jobId: job.jobId,
              requestedCik: job.requestedCik,
              status: "error",
              error: normalizeError(error),
              updatedAt: Date.now()
            };
          }
        })
      );

      if (cancelled) {
        return;
      }
      setJobs((prev) => mergeJobs(prev, updates));
    };

    void poll();
    const intervalId = window.setInterval(() => {
      void poll();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [adminAccessToken, jobs]);

  const logout = () => {
    clearAdminSession();
    setAdminAccessToken(null);
    setAdminUsername(null);
    setLoginPassword("");
    setJobs([]);
    setActionError(null);
  };

  const syncOne = () => {
    const normalized = targetCik.trim();
    if (!normalized) {
      setActionError(t.actions.cikRequired);
      return;
    }
    syncOneMutation.mutate(normalized);
  };

  const statusClassName = (status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === "success") {
      return "text-signal-up";
    }
    if (normalized === "failure" || normalized === "failed" || normalized === "error") {
      return "text-signal-exit";
    }
    return "text-muted-foreground";
  };

  const authenticated = !!adminAccessToken && !!adminUsername && meQuery.isSuccess;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
      <section className="mb-6 rounded-3xl border border-border bg-card p-5 shadow-[0_8px_24px_rgba(16,24,40,0.06)] md:p-8">
        <h1 className="text-3xl text-foreground">{t.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
      </section>

      {!authenticated ? (
        <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card className="border-border bg-card">
            <h2 className="text-lg font-semibold text-foreground">{t.auth.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.auth.description}</p>
            <div className="mt-4 grid gap-3">
              <Input
                value={loginId}
                onChange={(event) => setLoginId(event.target.value)}
                placeholder={t.auth.idPlaceholder}
              />
              <Input
                type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder={t.auth.passwordPlaceholder}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !loginMutation.isPending) {
                    loginMutation.mutate();
                  }
                }}
              />
              <Button onClick={() => loginMutation.mutate()} disabled={loginMutation.isPending}>
                {loginMutation.isPending ? (
                  <span className="inline-flex items-center gap-2">
                    <InlineSpinner />
                    {t.auth.loggingIn}
                  </span>
                ) : (
                  t.auth.login
                )}
              </Button>
            </div>
          </Card>

          <Card className="border-border bg-card">
            <h2 className="text-lg font-semibold text-foreground">{t.auth.statusTitle}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {meQuery.isLoading ? t.auth.checkingSession : t.auth.notLoggedIn}
            </p>
          </Card>
        </section>
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border bg-card">
              <h2 className="text-lg font-semibold text-foreground">{t.auth.statusTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.auth.loggedInAs}: <span className="font-semibold text-foreground">{adminUsername}</span>
              </p>
              <div className="mt-4">
                <Button variant="secondary" onClick={logout}>
                  {t.auth.logout}
                </Button>
              </div>
            </Card>

            <Card className="border-border bg-card">
              <h2 className="text-lg font-semibold text-foreground">{t.actions.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.actions.description}</p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Button onClick={() => syncAllMutation.mutate()} disabled={syncAllMutation.isPending}>
                  {syncAllMutation.isPending ? (
                    <span className="inline-flex items-center gap-2">
                      <InlineSpinner />
                      {t.actions.syncing}
                    </span>
                  ) : (
                    t.actions.syncAll
                  )}
                </Button>
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Input
                  value={targetCik}
                  onChange={(event) => setTargetCik(event.target.value)}
                  placeholder={t.actions.cikPlaceholder}
                />
                <Button onClick={syncOne} disabled={syncOneMutation.isPending}>
                  {syncOneMutation.isPending ? (
                    <span className="inline-flex items-center gap-2">
                      <InlineSpinner />
                      {t.actions.syncing}
                    </span>
                  ) : (
                    t.actions.syncOne
                  )}
                </Button>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {t.actions.configuredCount}: {superInvestorsQuery.data?.configured_ciks.length ?? 0}
              </p>
            </Card>
          </section>

          <section className="mt-6">
            <Card className="border-border bg-card">
              <h2 className="text-lg font-semibold text-foreground">{t.jobs.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.jobs.description}</p>
              {jobs.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-table-head text-muted-foreground">
                        <th className="px-3 py-2 text-left">{t.jobs.columns.jobId}</th>
                        <th className="px-3 py-2 text-left">{t.jobs.columns.cik}</th>
                        <th className="px-3 py-2 text-left">{t.jobs.columns.status}</th>
                        <th className="px-3 py-2 text-left">{t.jobs.columns.updated}</th>
                        <th className="px-3 py-2 text-left">{t.jobs.columns.error}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobs.map((job) => (
                        <tr key={job.jobId} className="border-b border-border/60 transition-colors hover:bg-row-hover">
                          <td className="px-3 py-3">
                            <span className="numeric text-foreground">{job.jobId}</span>
                          </td>
                          <td className="px-3 py-3 text-foreground">{job.requestedCik ?? "-"}</td>
                          <td className="px-3 py-3">
                            <span className={`font-semibold ${statusClassName(job.status)}`}>{job.status}</span>
                          </td>
                          <td className="px-3 py-3 text-foreground">{new Date(job.updatedAt).toLocaleTimeString()}</td>
                          <td className="px-3 py-3 text-foreground">{job.error ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">{t.jobs.empty}</p>
              )}
            </Card>
          </section>
        </>
      )}

      {actionError ? <p className="mt-4 text-sm text-signal-exit">{actionError}</p> : null}
    </main>
  );
}
