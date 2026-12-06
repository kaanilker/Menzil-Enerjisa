export function fmtMin(m: number): string {
  if (!isFinite(m)) return '—';
  const t = Math.round(m);
  if (t < 60) return `${t} dk`;
  return `${Math.floor(t / 60)} sa ${t % 60} dk`;
}

/** Tek cümlelik durum özeti (KPI şeridi). `strong` kalın yazılacak kısım. */
export function verdictParts(k: { mki: number; g1ok: boolean | null; critical: { id: number } | null }, worst: string | null): { strong: string; rest: string } {
  const v = k.mki * 100;
  const pct = v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v));
  if (k.mki < 0.02 && k.g1ok) return { strong: 'Neredeyse herkes', rest: ' yolculuğunu rahatça yapabiliyor.' };
  if (!k.g1ok) return { strong: 'Bazı şehirlere', rest: ' şarj edilerek gidilemiyor.' };
  return { strong: `Her 100 sürücüden ${pct}’i`, rest: ' şarj yüzünden sorun yaşıyor.' + (worst ? ` En çok zorlanan yer: ${worst}.` : '') };
}
