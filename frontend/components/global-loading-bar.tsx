"use client";

import { useIsFetching, useIsMutating } from "@tanstack/react-query";

import { cn } from "@/lib/utils";

export function GlobalLoadingBar() {
  const active = useIsFetching() + useIsMutating() > 0;

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden transition-opacity duration-200",
        active ? "opacity-100" : "opacity-0"
      )}
      aria-hidden="true"
    >
      <div className="global-loading-bar h-full w-1/3 rounded-r-full bg-primary" />
    </div>
  );
}
