import { cn } from "@/lib/utils";

export function InlineSpinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-white/70 border-t-white",
        className
      )}
      aria-hidden="true"
    />
  );
}
