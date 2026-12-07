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
  meanWait: number; // dk, akış ağırlıklı; yalnızca taşan istasyona uğramayan (kararlı) rotalar
  p95Wait: number; // dk, kararlı istasyonların durak karışımı
  /** Taşan (ρ ≥ 1) istasyon sayısı; bu istasyonlarda bekleme sonsuzdur, ortalamaya KATILMAZ. */
  overloadedStations: number;
  /** Taşan istasyonlardan geçen akışın toplam akışa oranı (0–1). */
  overloadedFlowShare: number;
  /** Taşan istasyonların kapasitesini aşan akış (EV/saat): Σ (Λ − cμ)+. */
  overflowFlow: number;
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
  const statOf = new Map(eq.stats.map((s) => [s.id, s]));

  const overIds = new Set(loaded.filter((s) => s.overloaded).map((s) => s.id));
  const stable = loaded.filter((s) => !s.overloaded);
  const stableWait = new Map(stable.map((s) => [s.id, s.wqMin]));

  let violFlow = 0, sw = 0, sd = 0, sc = 0, swait = 0, fl = 0, stableFl = 0, overFlow = 0, probSum = 0;
  for (const r of eq.routes) {
    fl += r.flow;
    let w = 0, pOk = 1, hitsOver = false;
    for (const st of r.stops) {
      w += stableWait.get(st.station) ?? 0;
      if (overIds.has(st.station)) hitsOver = true;
      const sx = statOf.get(st.station);
      pOk *= 1 - (sx && sx.violates ? (sx.overloaded ? 1 : Math.min(1, sx.pExceed)) : 0);
    }
    // Taşan istasyondaki ceza süresi (600 dk) gerçek bir bekleme değildir ve taşan istasyondan geçen
    // sürücünün beklemesi sınırsızdır. Süre/bekleme ortalamaları yalnızca taşan istasyona uğramayan
    // ("kararlı") rotalar üzerinden alınır; böylece talep arttıkça yapay olarak 0'a düşmez.
    // Taşan istasyondan geçen akış `overloadedFlowShare` ile ayrıca raporlanır.
    if (!hitsOver) {
      stableFl += r.flow;
      sd += r.flow * r.driveMin; sc += r.flow * r.chargeMin; swait += r.flow * w;
      sw += r.flow * (r.driveMin + r.chargeMin + w);
    } else {
      overFlow += r.flow;
    }
    // Sınırı (ε) aşan istasyonlarda bu sürücünün W>T yaşama olasılığı (duraklar bağımsız varsayımıyla);
    // ε içinde kalan istasyonlar tasarım gereği 'sorun' sayılmaz.
    probSum += r.flow * (1 - pOk);
    if (r.stops.some((s) => violIds.has(s.station))) violFlow += r.flow;
  }
  const lam = stable.reduce((s, x) => s + x.lambda, 0);
  // P(W>t) karışımı (kararlı istasyonlar): Σ Λ_v C_v e^{-(cμ-Λ)t} / ΣΛ
  const mix = (tMin: number) => {
    if (lam <= 0) return 0;
    let s = 0;
    for (const x of stable) s += x.lambda * x.C * Math.exp(-x.gapPerH * (tMin / 60));
    return s / lam;
  };
  let p95 = 0;
  if (mix(0) > 0.05) {
    let lo = 0, hi = 600;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (mix(m) > 0.05) lo = m; else hi = m; }
    p95 = hi;
  }
  const spill = loaded.reduce((s, x) => s + (x.overloaded ? Math.max(0, -x.gapPerH) : 0), 0);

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
    meanWait: stableFl > 0 ? swait / stableFl : 0,
    p95Wait: p95,
    overloadedStations: overIds.size,
    overloadedFlowShare: total > 0 ? Math.min(1, overFlow / total) : 0,
    overflowFlow: spill,
    // Şiddete duyarlı: uygun olmayan akış + Σ akış·P(en az bir durakta W>T); talep ölçeklenince değişir.
    mki: total > 0 ? Math.min(1, (eq.infeasibleFlow + probSum) / total) : 0,
    rangeKm: derivedRangeKm(p),
    stations: eq.stats.length,
    devices: devicesTotal,
    meanRho: loaded.length ? loaded.reduce((s, x) => s + Math.min(x.rho, 9.99), 0) / loaded.length : 0,
    trip: stableFl > 0 ? { drive: sd / stableFl, charge: sc / stableFl, wait: swait / stableFl, total: sw / stableFl } : { drive: 0, charge: 0, wait: 0, total: 0 },
    // Optimizasyon için: taşma cezası (600 dk) bilinçli olarak dahildir (taşan istasyon pahalı olmalı).
    timeFlow: eq.routes.reduce((a, r) => a + r.flow * r.totalMin, 0),
    g3ok,
    critical,
  };
}
