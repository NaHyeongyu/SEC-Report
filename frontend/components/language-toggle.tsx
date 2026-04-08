"use client";

import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, text } = useLanguage();

  return (
    <div className="flex items-center gap-2">
      {!compact ? <span className="text-xs text-muted-foreground">{text.common.language}</span> : null}
      <div className="relative grid w-[92px] grid-cols-2 rounded-xl border border-border bg-card/80 p-1 shadow-[0_6px_18px_rgba(16,24,40,0.08)]">
        <span
          aria-hidden
          className={cn(
            "absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-lg bg-primary shadow-[0_2px_10px_rgba(37,99,235,0.35)] transition-transform duration-200",
            language === "ko" ? "translate-x-0" : "translate-x-full"
          )}
        />
        <button
          type="button"
          className={cn("relative z-10 h-7 rounded-lg text-xs font-semibold transition", language === "ko" ? "text-white" : "text-muted-foreground")}
          onClick={() => setLanguage("ko")}
        >
          KO
        </button>
        <button
          type="button"
          className={cn("relative z-10 h-7 rounded-lg text-xs font-semibold transition", language === "en" ? "text-white" : "text-muted-foreground")}
          onClick={() => setLanguage("en")}
        >
          EN
        </button>
      </div>
    </div>
  );
}
