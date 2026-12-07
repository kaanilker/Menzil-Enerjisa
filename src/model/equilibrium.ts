import { DEFAULT_DEVICES } from '../data/presets';
import type { EnergyGraph } from './energyGraph';
import { OVERLOAD_PENALTY_MIN, queueStats } from './erlang';
import type { OD, Route } from './types';

export interface StationStat {
  id: number; // fine idx
  devices: number;
  lambda: number; // EV/saat
  serviceMin: number; // ortalama şarj süresi, dk
  mu: number; // 1/saat
  a: number;
  rho: number;
  /** Bekleme olasılığı C(c,a) ve boşluk (cμ−Λ) — kuyruk kuyruğu karışımı için */
  C: number;
  gapPerH: number;
  wqMin: number;
  pExceed: number;
  overloaded: boolean;
  violates: boolean; // P(W>T) > ε
}

export interface EqOptions {
  devices: Map<number, number>; // fine idx → cihaz sayısı
  tMin: number;
  eps: number; // 0–1
  maxIter?: number;
  /** Bağıl Wardrop açığı eşiği (varsayılan 0.01 = %1). */
  gapTol?: number;
}

export interface EqResult {
  routes: Route[];
  stats: StationStat[];
  /** Hiçbir uygun rota bulunamayan OD indeksleri */
  infeasible: number[];
  infeasibleFlow: number;
  totalFlow: number;
  convergence: number[];
  iterations: number;
  /** Gerçek denge: bağıl Wardrop açığı < gapTol VE ağ doygun değil. */
  converged: boolean;
  /** Yüklü en az bir istasyonda ρ ≥ 1 (talep kapasiteyi aşıyor); bu durumda "denge" anlamsızdır. */
  saturated: boolean;
  /** Son turdaki bağıl Wardrop açığı: Σ akış·(ortalama maliyet − en kısa maliyet) / Σ akış·en kısa maliyet. */
  gap: number;
}

interface Load { lambda: number; svcH: number }

function loadsFromRoutes(routes: Iterable<Route>) {
  const loads = new Map<number, Load>();
  for (const r of routes) {
    for (const s of r.stops) {
      const l = loads.get(s.station) ?? { lambda: 0, svcH: 0 };
      l.lambda += r.flow;
      l.svcH += r.flow * (s.chargeMin / 60);
      loads.set(s.station, l);
    }
  }
  return loads;
}

function stationStat(id: number, c: number, load: Load | undefined, tMin: number, eps: number): StationStat {
  const lambda = load?.lambda ?? 0;
  const meanSvcH = load && load.lambda > 0 ? load.svcH / load.lambda : 0;
  const mu = meanSvcH > 0 ? 1 / meanSvcH : Infinity;
  const q = queueStats(c, lambda, mu, tMin);
  return {
    id, devices: c, lambda, serviceMin: meanSvcH * 60, mu: isFinite(mu) ? mu : 0,
    a: q.a, rho: q.rho, C: q.C, gapPerH: c * (isFinite(mu) ? mu : 0) - lambda, wqMin: q.wqMin, pExceed: q.pExceed, overloaded: q.overloaded,
    violates: q.overloaded || q.pExceed > eps + 1e-12,
  };
}

const RHO0 = 0.95;
const RHO_CAP = 1.1;

/**
 * Yönlendirme için kullanılan sürekli bekleme maliyeti. ρ<ρ₀ iken tam Erlang-C W_q; ρ₀'dan sonra
 * ρ_cap'e kadar doğrusal olarak ceza değerine (600 dk) tırmanır. Böylece ρ=1'deki sıçrama
 * (ceza) yönlendirme tepkisini süreksiz yapmaz ve MSA yakınsar. RAPORLANAN W_v ve KPI'lar
 * bu düzenlemeyi KULLANMAZ; ρ ≥ 1 için ceza değeri aynen raporlanır.
 */
export function routingWait(c: number, lambda: number, mu: number): number {
  if (lambda <= 1e-12 || !isFinite(mu) || mu <= 0) return 0;
  const rho = lambda / (c * mu);
  if (rho < RHO0) return queueStats(c, lambda, mu, 0).wqMin;
  const w0 = queueStats(c, RHO0 * c * mu, mu, 0).wqMin;
  if (rho >= RHO_CAP) return OVERLOAD_PENALTY_MIN;
  return Math.min(OVERLOAD_PENALTY_MIN, w0 + ((rho - RHO0) / (RHO_CAP - RHO0)) * (OVERLOAD_PENALTY_MIN - w0));
}

/**
 * "Kalabalık vergisi" dengesi (MSA):
 *  W ← 0; her k için (a) mevcut W ile hep-ya-da-hiç atama (akışlar 1/k adımıyla ortalanır),
 *  (b) ortalama yüklerden Erlang-C ile W_yeni,
 *  (c) W ← W + (W_yeni − W)/k, (d) max|W_yeni − W| < tol ise dur.
 * Raporlanan akışlar tüm yinelemelerin MSA ortalamasıdır (salınımı bastırır); W_v raporu
 * bu ortalama yüklerden yeniden Erlang-C ile hesaplanır.
 */
export function solveEquilibrium(graph: EnergyGraph, ods: OD[], opt: EqOptions): EqResult {
  const maxIter = opt.maxIter ?? 40;
  const gapTol = opt.gapTol ?? 0.01;
  const n = graph.n;
  const W = new Float64Array(n);
  const stationC: number[] = [];
  for (let v = 0; v < n; v++) if (graph.isStation[v]) stationC.push(v);
  const devOf = (v: number) => Math.max(1, opt.devices.get(graph.fine[v]) ?? DEFAULT_DEVICES);

  const byOrigin = new Map<number, number[]>();
  ods.forEach((od, i) => {
    if (od.flow <= 0) return;
    const arr = byOrigin.get(od.o) ?? [];
    arr.push(i);
    byOrigin.set(od.o, arr);
  });

  const agg: Map<string, Route>[] = ods.map(() => new Map());
  const infeasible = new Set<number>();
  const convergence: number[] = [];
  let converged = false;
  let saturated = false;
  let gap = Infinity;
  let iters = 0;

  for (let k = 1; k <= maxIter; k++) {
    iters = k;
    let gapNum = 0, gapDen = 0;
    const thisRoutes: Route[] = [];
    for (const [o, list] of byOrigin) {
      const sol = graph.solve(o, W);
      for (const oi of list) {
        const od = ods[oi];
        const arr = graph.bestArrival(sol, od.d);
        if (!arr) { infeasible.add(oi); continue; }
        if (k > 1) {
          // Wardrop açığı: önceki turun ortalama akışının W altındaki maliyeti − şimdiki en kısa maliyet.
          let avg = 0, fsum = 0;
          for (const e of agg[oi].values()) {
            let c = e.driveMin + e.chargeMin;
            for (const st of e.stops) c += W[graph.cidx.get(st.station)!] || 0;
            avg += e.flow * c; fsum += e.flow;
          }
          if (fsum > 0) { gapNum += od.flow * Math.max(0, avg / fsum - arr.time); gapDen += od.flow * arr.time; }
        }
        const r = graph.extractRoute(sol, arr.state, oi, od.flow);
        thisRoutes.push(r);
        const key = routeKey(r);
        const m = agg[oi];
        for (const e of m.values()) e.flow *= 1 - 1 / k;
        const ex = m.get(key);
        if (ex) ex.flow += od.flow / k;
        else m.set(key, { ...r, flow: od.flow / k });
      }
    }
    // (b) MSA-ortalama akışlardan yükler → W_yeni (hep-ya-da-hiç atamanın salınımını bastırır)
    void thisRoutes;
    const loads = loadsFromRoutes(allRoutes(agg));
    let maxDiff = 0;
    for (const v of stationC) {
      const ld = loads.get(graph.fine[v]);
      const mu = ld && ld.lambda > 0 && ld.svcH > 0 ? ld.lambda / ld.svcH : 0;
      const wNew = routingWait(devOf(v), ld?.lambda ?? 0, mu);
      maxDiff = Math.max(maxDiff, Math.abs(wNew - W[v]));
      W[v] = W[v] + (wNew - W[v]) / k; // (c) MSA
    }
    convergence.push(maxDiff);
    // Doygunluk: yüklü herhangi bir istasyonda ρ ≥ 1 ise kuyruk kararlı değildir; W tavanda (600)
    // kilitlenir ya da turdan tura salınır. Bu bir denge değil, kapasite aşımıdır.
    saturated = stationC.some((v) => {
      const ld = loads.get(graph.fine[v]);
      return !!ld && ld.lambda > 1e-9 && ld.svcH > 0 && ld.lambda / (devOf(v) * (ld.lambda / ld.svcH)) >= 1;
    });
    if (k > 1 && gapDen > 0) gap = gapNum / gapDen;
    if (k > 1 && gapDen === 0) gap = 0;
    if (!saturated && gap < gapTol) { converged = true; break; }
  }

  // Rapor: ortalama akışlardan
  const routes: Route[] = [];
  agg.forEach((m, oi) => {
    for (const r of m.values()) {
      if (r.flow < 1e-9) continue;
      r.share = r.flow / ods[oi].flow;
      routes.push(r);
    }
  });
  const loads = loadsFromRoutes(routes);
  const stats = stationC.map((v) => stationStat(graph.fine[v], devOf(v), loads.get(graph.fine[v]), opt.tMin, opt.eps));
  const wOf = new Map(stats.map((s) => [s.id, s.wqMin]));
  for (const r of routes) {
    r.waitMin = 0;
    for (const s of r.stops) { s.waitMin = wOf.get(s.station) ?? 0; r.waitMin += s.waitMin; }
    r.totalMin = r.driveMin + r.chargeMin + r.waitMin;
  }
  const inf = [...infeasible].sort((a, b) => a - b);
  return {
    routes, stats, infeasible: inf,
    infeasibleFlow: inf.reduce((s, i) => s + ods[i].flow, 0),
    totalFlow: ods.reduce((s, o) => s + o.flow, 0),
    convergence, iterations: iters, converged, saturated, gap: isFinite(gap) ? gap : 1,
  };
}

function* allRoutes(agg: Map<string, Route>[]) {
  for (const m of agg) for (const r of m.values()) yield r;
}

function routeKey(r: Route) {
  return r.sig.join(',') + '|' + r.stops.map((s) => `${s.station}:${s.fromPct}>${s.toPct}`).join(';');
}

/** W=0 ile yalnızca uygunluk (G1): feasibility W'ye bağlı değildir. N-1 analizi için hızlı yol. */
export function feasibleOnly(graph: EnergyGraph, ods: OD[]): { infeasible: number[]; infeasibleFlow: number } {
  const W = new Float64Array(graph.n);
  const byOrigin = new Map<number, number[]>();
  ods.forEach((od, i) => {
    if (od.flow <= 0) return;
    const a = byOrigin.get(od.o) ?? [];
    a.push(i);
    byOrigin.set(od.o, a);
  });
  const inf: number[] = [];
  let flow = 0;
  for (const [o, list] of byOrigin) {
    const sol = graph.solve(o, W);
    for (const oi of list) if (!graph.bestArrival(sol, ods[oi].d)) { inf.push(oi); flow += ods[oi].flow; }
  }
  return { infeasible: inf, infeasibleFlow: flow };
}
