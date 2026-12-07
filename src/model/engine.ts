import { DEFAULT_DEVICES, DEFAULT_PARAMS } from '../data/presets';
import { EDGES } from '../data/edges';
import { NODES } from '../data/nodes';
import { buildDemand } from './demand';
import { dijkstra } from './dijkstra';
import { EnergyGraph, exactPct } from './energyGraph';
import { feasibleOnly, solveEquilibrium, type EqResult, type StationStat } from './equilibrium';
import { buildNetwork } from './network';
import { computeKpi, type KPI, type N1Item } from './metrics';
import { computeFailures } from './scenario';
import type { CityNode, EnergyParams, Network, OD, Params, RoadEdge, Route, StationSpec } from './types';

export interface EngineData { cities: CityNode[]; edges: RoadEdge[] }
export const DEFAULT_DATA: EngineData = { cities: NODES, edges: EDGES };

const netCache = new Map<string, Network>();
export function getNetwork(p: Params, data: EngineData = DEFAULT_DATA): Network {
  const key = `${data === DEFAULT_DATA ? 'd' : 'x'}|${p.roadCoef}|${p.deltaKm}`;
  if (data === DEFAULT_DATA && netCache.has(key)) return netCache.get(key)!;
  const net = buildNetwork(data.cities, data.edges, { roadCoef: p.roadCoef, deltaKm: p.deltaKm });
  if (data === DEFAULT_DATA) { if (netCache.size > 20) netCache.clear(); netCache.set(key, net); }
  return net;
}

export function energyParams(p: Params): EnergyParams {
  return {
    batteryKWh: p.batteryKWh,
    consumption: p.consumption * (1 + p.winter / 100),
    stepPct: p.stepPct,
    reservePct: p.reserve,
    startPct: p.startSoc,
    speed: p.speed,
    powerKW: p.powerKW,
  };
}

/** Varsayılan cihaz sayısı: normal günde ağ kararlı (ρ<1) ama 1–2 istasyon bekleme sınırını aşar; Bayram/kış/2030'da taşar. */
export function defaultStations(cities: CityNode[] = NODES, devices = DEFAULT_DEVICES): StationSpec[] {
  return cities.filter((c) => c.pop > 0).map((c) => ({ id: c.id, devices, enabled: true }));
}

export interface StationView {
  id: string; idx: number; name: string; lat: number; lon: number;
  devices: number; enabled: boolean; failed: boolean; open: boolean;
  stat: StationStat | null;
}
export interface Stall { od: number; lat: number; lon: number; flow: number; path: number[] }
export interface NetView {
  nodes: { id: string; name: string; lat: number; lon: number; city: boolean; pop: number }[];
  chains: number[][];
  odCities: number[];
  candidates: number[];
}
export interface EvalResult {
  params: Params;
  net: NetView;
  kpi: KPI;
  stations: StationView[];
  ods: (OD & { feasible: boolean })[];
  routes: Route[];
  stalls: Stall[];
  convergence: number[];
  converged: boolean;
  saturated: boolean;
  gap: number;
  iterations: number;
  n1: (N1Item & { name: string })[];
  failed: string[];
  stepPct: number;
  reserveIdx: number;
  levels: number;
  ms: number;
}

export interface EvalOptions { fast?: boolean; n1?: boolean; data?: EngineData; maxIter?: number }

/** Tam değerlendirme: ağ → arıza → graf → denge → KPI → (N-1). Saf fonksiyon; worker ve testler kullanır. */
export function evaluate(params: Params, stations: StationSpec[], opts: EvalOptions = {}): EvalResult {
  const t0 = Date.now();
  const data = opts.data ?? DEFAULT_DATA;
  const net = getNetwork(params, data);
  const ep = energyParams(params);
  const failed = computeFailures(net, stations, params);

  const specs = stations.filter((s) => net.idx.has(s.id));
  const openSpecs = specs.filter((s) => s.enabled && !failed.has(net.idx.get(s.id)!));
  const openIdx = openSpecs.map((s) => net.idx.get(s.id)!);
  const devices = new Map<number, number>(openSpecs.map((s) => [net.idx.get(s.id)!, s.devices]));

  const graph = new EnergyGraph(net, ep, openIdx);
  const ods = buildDemand(net, params);
  const eq = solveEquilibrium(graph, ods, {
    devices, tMin: params.maxWait, eps: params.epsilon / 100, maxIter: opts.maxIter ?? (opts.fast ? 10 : 40),
  });

  let n1: (N1Item & { name: string })[] = [];
  if (!opts.fast || opts.n1) n1 = analyzeN1(net, ep, openIdx, ods, eq.infeasibleFlow);

  const devTotal = openSpecs.reduce((s, x) => s + x.devices, 0);
  const kpi = computeKpi(eq, ods, params, devTotal, opts.fast && !opts.n1 ? null : n1);

  const statOf = new Map(eq.stats.map((s) => [s.id, s]));
  const stationViews: StationView[] = specs.map((s) => {
    const idx = net.idx.get(s.id)!;
    const f = failed.has(idx);
    const nd = net.nodes[idx];
    return {
      id: s.id, idx, name: nd.name, lat: nd.lat, lon: nd.lon, devices: s.devices, enabled: s.enabled,
      failed: f, open: s.enabled && !f, stat: statOf.get(idx) ?? null,
    };
  });

  const infSet = new Set(eq.infeasible);
  const stalls: Stall[] = opts.fast ? [] : eq.infeasible.map((oi) => stallPoint(net, new Set(openIdx), ep, ods[oi], oi));

  return {
    params,
    net: {
      nodes: net.nodes.map((n) => ({ id: n.id, name: n.name, lat: n.lat, lon: n.lon, city: n.city, pop: n.pop })),
      chains: net.chains.map((c) => c.path),
      odCities: net.odCities,
      candidates: net.candidates,
    },
    kpi,
    stations: stationViews,
    ods: ods.map((o, i) => ({ ...o, feasible: !infSet.has(i) })),
    routes: eq.routes,
    stalls,
    convergence: eq.convergence,
    converged: eq.converged,
    saturated: eq.saturated,
    gap: eq.gap,
    iterations: eq.iterations,
    n1,
    failed: [...failed].map((i) => net.nodes[i].id),
    stepPct: params.stepPct,
    reserveIdx: graph.rI,
    levels: graph.L,
    ms: Date.now() - t0,
  };
}

/** G3 — N-1: her açık istasyonu tek tek kapat, G1'i yeniden hesapla (uygunluk W'den bağımsızdır). */
export function analyzeN1(
  net: Network, ep: EnergyParams, openIdx: number[], ods: OD[], baseInfeasibleFlow: number,
): (N1Item & { name: string })[] {
  const out: (N1Item & { name: string })[] = [];
  for (const s of openIdx) {
    const g = new EnergyGraph(net, ep, openIdx.filter((x) => x !== s));
    const r = feasibleOnly(g, ods);
    out.push({
      id: s, name: net.nodes[s].name,
      lostFlow: Math.max(0, r.infeasibleFlow - baseInfeasibleFlow),
      lostODs: r.infeasible.length,
    });
  }
  return out.sort((a, b) => b.lostFlow - a.lostFlow);
}

/** Uygun olmayan OD için "yolda kalma" noktası: en kısa yol boyunca gerçek (yuvarlanmamış) tüketim simülasyonu. */
function stallPoint(net: Network, open: Set<number>, ep: EnergyParams, od: OD, oi: number): Stall {
  const n = net.nodes.length;
  const adj: { to: number; len: number }[][] = Array.from({ length: n }, () => []);
  for (const ch of net.chains) {
    for (let k = 0; k < ch.seg.length; k++) {
      adj[ch.path[k]].push({ to: ch.path[k + 1], len: ch.seg[k] });
      adj[ch.path[k + 1]].push({ to: ch.path[k], len: ch.seg[k] });
    }
  }
  const { prev } = dijkstra(n, od.o, (u, relax) => { for (const e of adj[u]) relax(e.to, e.len); });
  const path: number[] = [];
  for (let u = od.d; u !== -1; u = prev[u]) path.push(u);
  path.reverse();
  let soc = ep.startPct;
  // Gerçek tüketimle kalma noktası bulunamazsa (model yuvarlaması muhafazakâr olduğu için),
  // rezerv payının en çok daraldığı segmentin sonu işaretlenir — keyfi orta nokta değil.
  let at = 0, frac = 0, minMargin = Infinity;
  for (let k = 1; k < path.length; k++) {
    if (k > 1 && open.has(path[k - 1])) soc = 100; // başlangıçta şarj yok (model ile aynı)
    const seg = adj[path[k - 1]].find((e) => e.to === path[k])!.len;
    const use = exactPct(seg, ep);
    if (soc - use < ep.reservePct) { at = k - 1; frac = Math.max(0, (soc - ep.reservePct) / use); break; }
    soc -= use;
    if (soc - ep.reservePct < minMargin) { minMargin = soc - ep.reservePct; at = k - 1; frac = 1; }
  }
  const a = net.nodes[path[at]];
  const b = net.nodes[path[Math.min(path.length - 1, at + 1)]];
  return { od: oi, lat: a.lat + (b.lat - a.lat) * frac, lon: a.lon + (b.lon - a.lon) * frac, flow: od.flow, path };
}

export { DEFAULT_DEVICES, DEFAULT_PARAMS };
export type { EqResult };
