"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { resolveManagerDomain, resolveStockTicker } from "@/lib/logo-metadata";
import { cn } from "@/lib/utils";

type EntityLogoProps = {
  name: string;
  ticker?: string | null;
  managerCik?: string | null;
  size?: number;
  className?: string;
};

const STOCK_LOGO_SOURCES = [
  "https://assets.parqet.com/logos/symbol",
  "https://s3-symbol-logo.tradingview.com",
  "https://storage.googleapis.com/iex/api/logos",
  "https://financialmodelingprep.com/image-stock"
] as const;

const MANAGER_LOGO_SOURCES = [
  "https://logo.clearbit.com",
  "https://www.google.com/s2/favicons?sz=128&domain_url=",
  "https://icons.duckduckgo.com/ip3"
] as const;

function initials(name: string) {
  const tokens = name
    .split(/[\s().,/_-]+/)
    .filter(Boolean)
    .slice(0, 2);
  if (!tokens.length) {
    return "?";
  }
  return tokens
    .map((token) => token[0])
    .join("")
    .toUpperCase();
}

function buildTickerUrls(ticker: string) {
  const key = ticker.trim().toUpperCase();
  if (!key) {
    return [];
  }
  return STOCK_LOGO_SOURCES.map((base) => {
    if (base.includes("parqet")) {
      return `${base}/${encodeURIComponent(key)}`;
    }
    if (base.includes("tradingview")) {
      return `${base}/${encodeURIComponent(key.toLowerCase())}.svg`;
    }
    return `${base}/${encodeURIComponent(key)}.png`;
  });
}

function buildManagerUrls(domain: string) {
  const normalizedDomain = domain.trim().toLowerCase();
  if (!normalizedDomain) {
    return [];
  }
  return MANAGER_LOGO_SOURCES.map((base) => {
    if (base.includes("clearbit")) {
      return `${base}/${normalizedDomain}`;
    }
    if (base.includes("google.com/s2")) {
      return `${base}${encodeURIComponent(`https://${normalizedDomain}`)}`;
    }
    return `${base}/${normalizedDomain}.ico`;
  });
}

export function EntityLogo({ name, ticker, managerCik, size = 24, className }: EntityLogoProps) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const sources = useMemo(() => {
    const resolvedTicker = resolveStockTicker(ticker);
    if (resolvedTicker) {
      return buildTickerUrls(resolvedTicker);
    }
    const managerDomain = resolveManagerDomain(managerCik);
    if (managerDomain) {
      return buildManagerUrls(managerDomain);
    }
    return [];
  }, [managerCik, ticker]);

  useEffect(() => {
    setSourceIndex(0);
  }, [managerCik, ticker]);

  const currentSource = sourceIndex < sources.length ? sources[sourceIndex] : null;

  if (currentSource) {
    return (
      <Image
        src={currentSource}
        alt={`${name} logo`}
        width={size}
        height={size}
        unoptimized
        className={cn("shrink-0 rounded-full border border-border bg-card object-cover", className)}
        onError={() => setSourceIndex((index) => index + 1)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-muted font-semibold text-text-secondary", className)}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.4)) }}
    >
      {initials(name)}
    </span>
  );
}
