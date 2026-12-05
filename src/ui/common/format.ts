export function fmtMin(m: number): string {
  if (!isFinite(m)) return '—';
  const t = Math.round(m);
  if (t < 60) return `${t} dk`;
  return `${Math.floor(t / 60)} sa ${t % 60} dk`;
}
