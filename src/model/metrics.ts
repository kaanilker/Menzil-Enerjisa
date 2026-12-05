import type { EqResult } from './equilibrium';
import type { OD, Params } from './types';

export interface N1Item { id: number; lostFlow: number; lostODs: number }

export interface KPI {
  totalFlow: number; // EV/saat (zirve)
  infeasibleFlow: number;
  g1: number; // uygun akış oranı 0–1
  g1ok: boolean;
  g2Share: number; // P(W>T) ≤ ε sağlayan (yük taşıyan) istasyon oranı
  g2ok: boolean;
  violatingStations: number;
  violatingFlow: number;
  meanWait: number; // dk, akış ağırlıklı
  p95Wait: number; // dk, durak karışımı
  mki: number; // 0 = kaygısız
  rangeKm: number;
  stations: number;
  devices: number;
  meanRho: number;
  trip: { drive: number; charge: number; wait: number; total: number };
  timeFlow: number; // Σ akış × yolculuk süresi (EV·dk/saat)
  g3ok: boolean | null; // null: hesaplanmadı (hızlı mod)
  critical: { id: number; lostFlow: number } | null;
}

export function derivedRangeKm(p: Params): number {
  return (p.batteryKWh / (p.consumption * (1 + p.winter / 100))) * 100;
}

export function computeKpi(
  eq: EqResult, ods: OD[], p: Params, devicesTotal: number, n1: N1Item[] | null,
): KPI {
  const total = eq.totalFlow;
  const feasibleFlow = total - eq.infeasibleFlow;
  const g1 = total > 0 ? feasibleFlow / total : 1;

  const loaded = eq.stats.filter((s) => s.lambda > 1e-9);
  const viol = loaded.filter((s) => s.violates);
  const violIds = new Set(viol.map((s) => s.id));

  let violFlow = 0, sw = 0, sd = 0, sc = 0, swait = 0, fl = 0;
  for (const r of eq.routes) {
    fl += r.flow;
    sd += r.flow * r.driveMin; sc += r.flow * r.chargeMin; swait += r.flow * r.waitMin;
    sw += r.flow * r.totalMin;
    if (r.stops.some((s) => violIds.has(s.station))) violFlow += r.flow;
  }
  const lam = loaded.reduce((s, x) => s + x.lambda, 0);
  // P(W>t) karışımı: Σ Λ_v C_v e^{-(cμ-Λ)t} / ΣΛ  (taşan istasyon: t<ceza süresinde 1)
  const mix = (tMin: number) => {
    if (lam <= 0) return 0;
    let s = 0;
    for (const x of loaded) {
      s += x.lambda * (x.overloaded ? (tMin < 600 ? 1 : 0) : x.C * Math.exp(-x.gapPerH * (tMin / 60)));
    }
    return s / lam;
  };
  let p95 = 0;
  if (mix(0) > 0.05) {
    let lo = 0, hi = 600;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (mix(m) > 0.05) lo = m; else hi = m; }
    p95 = hi;
  }

  let critical: KPI['critical'] = null;
  let g3ok: boolean | null = null;
  if (n1) {
    const worst = n1.reduce<N1Item | null>((b, x) => (!b || x.lostFlow > b.lostFlow ? x : b), null);
    critical = worst && worst.lostFlow > 1e-9 ? { id: worst.id, lostFlow: worst.lostFlow } : null;
    g3ok = eq.infeasibleFlow < 1e-9 && n1.every((x) => x.lostFlow < 1e-9);
  }

  return {
    totalFlow: total,
    infeasibleFlow: eq.infeasibleFlow,
    g1,
    g1ok: eq.infeasible.length === 0,
    g2Share: loaded.length ? 1 - viol.length / loaded.length : 1,
    g2ok: viol.length === 0,
    violatingStations: viol.length,
    violatingFlow: violFlow,
    meanWait: fl > 0 ? swait / fl : 0,
    p95Wait: p95,
    mki: total > 0 ? Math.min(1, (eq.infeasibleFlow + violFlow) / total) : 0,
    rangeKm: derivedRangeKm(p),
    stations: eq.stats.length,
    devices: devicesTotal,
    meanRho: eq.stats.length ? eq.stats.reduce((s, x) => s + Math.min(x.rho, 9.99), 0) / eq.stats.length : 0,
    trip: fl > 0 ? { drive: sd / fl, charge: sc / fl, wait: swait / fl, total: sw / fl } : { drive: 0, charge: 0, wait: 0, total: 0 },
    timeFlow: sw,
    g3ok,
    critical,
  };
}
