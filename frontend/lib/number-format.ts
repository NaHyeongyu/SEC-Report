function resolveFractionDigits(valueInM: number): number {
  const absolute = Math.abs(valueInM);
  if (absolute >= 100) {
    return 0;
  }
  if (absolute >= 10) {
    return 1;
  }
  return 2;
}

export function formatUsdInM(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  const valueInM = value / 1_000_000;
  const formatted = Math.abs(valueInM).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: resolveFractionDigits(valueInM)
  });
  const sign = valueInM < 0 ? "-" : "";
  return `${sign}$${formatted}M`;
}

export function formatUsdInMTick(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  const roundedInM = Math.round(value / 1_000_000);
  return `$${roundedInM.toLocaleString("en-US")}M`;
}
