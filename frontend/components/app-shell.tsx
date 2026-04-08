"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { GlobalLoadingBar } from "@/components/global-loading-bar";
import { LanguageToggle } from "@/components/language-toggle";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", key: "home" as const },
  { href: "/managers", key: "managers" as const },
  { href: "/super-investors", key: "superInvestors" as const },
  { href: "/admin", key: "admin" as const }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { text } = useLanguage();
  const t = text.navigation;

  return (
    <div className="min-h-screen">
      <GlobalLoadingBar />
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 md:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex h-8 w-10 items-center justify-center rounded-xl bg-primary/90 text-[11px] font-extrabold tracking-wide text-white">
              SEC
            </span>
            <p className="text-sm font-semibold tracking-tight">{t.brandTitle}</p>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-semibold transition",
                    active ? "bg-primary text-white" : "text-foreground hover:bg-muted"
                  )}
                >
                  {t[item.key]}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/compare"
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-semibold transition",
                pathname.startsWith("/compare") ? "bg-primary text-white" : "bg-primary/90 text-white hover:bg-primary"
              )}
            >
              {t.compareAction}
            </Link>
            <Link
              href="/admin"
              className={cn(
                "rounded-lg border px-3 py-2 text-sm font-semibold transition",
                pathname.startsWith("/admin")
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
              )}
            >
              {t.admin}
            </Link>
            <LanguageToggle compact />
          </div>
        </div>
      </header>

      {children}

      <footer className="mx-auto mt-10 w-full max-w-6xl px-4 pb-8 md:px-8">
        <div className="rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          {text.common.notInvestmentAdvice}
        </div>
      </footer>
    </div>
  );
}
