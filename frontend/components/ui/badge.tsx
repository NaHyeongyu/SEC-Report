import { cn } from "@/lib/utils";

const tones = {
  NEW: "border border-signal-new/25 bg-signal-new/10 text-signal-new",
  INCREASED: "border border-signal-up/25 bg-signal-up/10 text-signal-up",
  REDUCED: "border border-signal-down/30 bg-signal-down/12 text-signal-down",
  CLOSED: "border border-signal-exit/25 bg-signal-exit/10 text-signal-exit",
  UNCHANGED: "border border-border bg-muted text-muted-foreground"
} as const;

export function Badge({
  value,
  label
}: {
  value: keyof typeof tones | string;
  label?: string;
}) {
  const tone = tones[value as keyof typeof tones] ?? "border border-border bg-muted text-muted-foreground";
  return <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", tone)}>{label ?? value}</span>;
}
