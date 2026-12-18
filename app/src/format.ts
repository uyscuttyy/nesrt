export function fmtAmount(value: number | null, digits = 4): string {
  if (value === null || !Number.isFinite(value)) return "Not available";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "Not available";
  return `${value.toFixed(digits)}%`;
}

export function shortAddress(value: string, chars = 4): string {
  if (value.length <= chars * 2 + 1) return value;
  return `${value.slice(0, chars)}...${value.slice(-chars)}`;
}

export function shortSignature(value: string): string {
  if (value.length <= 12) return value;
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}
