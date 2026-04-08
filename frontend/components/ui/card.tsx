import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-5 shadow-[0_4px_16px_rgba(16,24,40,0.05)] transition-colors hover:border-brand-accent/10 hover:bg-card-hover",
        className
      )}
      {...props}
    />
  );
}
