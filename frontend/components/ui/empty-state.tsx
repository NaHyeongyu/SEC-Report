import Link from "next/link";
import { FileSearch } from "lucide-react";

import { cn } from "@/lib/utils";

type EmptyStateProps = {
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  className?: string;
};

export function EmptyState({ title, description, actionLabel, actionHref, className }: EmptyStateProps) {
  const action = actionLabel && actionHref ? (
    actionHref.startsWith("http") ? (
      <a
        href={actionHref}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center rounded-lg border border-brand-accent/25 bg-primary/5 px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/10"
      >
        {actionLabel}
      </a>
    ) : (
      <Link
        href={actionHref}
        className="inline-flex items-center rounded-lg border border-brand-accent/25 bg-primary/5 px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/10"
      >
        {actionLabel}
      </Link>
    )
  ) : null;

  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center", className)}>
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <FileSearch className="h-4 w-4" />
      </span>
      <p className="text-sm font-semibold text-text-secondary">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}
