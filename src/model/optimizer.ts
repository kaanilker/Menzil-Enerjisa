import { DEVICE_COST } from '../data/presets';
import { minDevices } from './erlang';
import { evaluate, type EvalOptions, type EvalResult } from './engine';
import type { Params, StationSpec } from './types';
import { haversine } from './geo';

export interface OptStep {
  step: number; // 0 = boyutlandırma, 1.. = istasyon ekleme
  kind: 'size' | 'add';
  stationId?: string;
  stationName?: string;
  lat?: number;
  lon?: number;
  J: number;
  dJ: number;
  stations: StationSpec[];
}

export interface OptHooks {
  onStep?: (s: OptStep, ev: EvalResult) => void;
  onProgress?: (frac: number, msg: string) => void;
  shouldCancel?: () => boolean;
  /** Worker'ın iptal mesajlarını işleyebilmesi için denetim noktası */
  yieldFn?: () => Promise<void>;
  evalOpts?: EvalOptions;
}

export interface OptResult {
  stations: StationSpec[];
  steps: OptStep[];
  history: number[]; // J(t): azalmayan değil, azalan dizi
  cancelled: boolean;
  /** Tam (40 turluk) değerlendirmede J: başlangıç ve sonuç. Hızlı değerlendirmeyle seçilen çözüm
   *  tam değerlendirmede kötüleşirse sonuç başlangıca geri alınır (`reverted`). */
  fullJ?: { before: number; after: number; reverted: boolean };
}

const M = 1e5; // uygun olmayan akış (EV/sa) başına ceza
const M2 = 3000; // G2'yi ihlal eden istasyon başına ceza

/**
 * Amaç: J = M·(uygun olmayan akış) + Σ akış×süre + λ_c·(toplam cihaz) + M₂·(G2 ihlal eden istasyon).
 * Süre ve akış birimi: EV/saat × dakika.
 */
export function objective(ev: EvalResult, p: Params): number {
  const dev = ev.stations.reduce((s, x) => s + (x.open ? x.devices : 0), 0);
  return M * ev.kpi.infeasibleFlow + ev.kpi.timeFlow + DEVICE_COST[p.deviceCost] * dev + M2 * ev.kpi.violatingStations;
}

const MAX_CANDIDATES = 40;
const NEW_DEVICES = 2;

/** Cihaz boyutlandırma: her açık istasyon için P(W>T) ≤ ε sağlayan en küçük c. */
export function sizeDevices(ev: EvalResult, stations: StationSpec[], p: Params): StationSpec[] {
  const byId = new Map(ev.stations.map((s) => [s.id, s]));
  return stations.map((s) => {
    const v = byId.get(s.id);
    if (!v || !v.open || !v.stat) return s;
    if (v.stat.lambda <= 1e-9 || v.stat.mu <= 0) return { ...s, devices: 1 };
    return { ...s, devices: minDevices(v.stat.lambda, v.stat.mu, p.maxWait, p.epsilon / 100) };
  });
}

/** Ön eleme: sorunlu noktalara (ihlal eden akış / taşan istasyon / en yoğun istasyon) en yakın ≤40 aday. */
function pickCandidates(ev: EvalResult, stations: StationSpec[]): number[] {
  const have = new Set(stations.map((s) => s.id));
  const nodes = ev.net.nodes;
  const problem: { lat: number; lon: number }[] = [];
  if (ev.stalls.length) {
    for (const st of ev.stalls) for (const i of st.path) problem.push(nodes[i]);
  } else {
    const viol = ev.stations.filter((s) => s.stat?.violates);
    const pool = viol.length ? viol : [...ev.stations].filter((s) => s.stat).sort((a, b) => b.stat!.lambda - a.stat!.lambda).slice(0, 3);
    for (const s of pool) problem.push({ lat: s.lat, lon: s.lon });
  }
  if (!problem.length) return [];
  const scored: { i: number; d: number }[] = [];
  for (const i of ev.net.candidates) {
    if (have.has(nodes[i].id)) continue;
    let d = Infinity;
    for (const q of problem) d = Math.min(d, haversine(nodes[i].lat, nodes[i].lon, q.lat, q.lon));
    scored.push({ i, d });
  }
  return scored.sort((a, b) => a.d - b.d).slice(0, MAX_CANDIDATES).map((x) => x.i);
}

/**
 * Açgözlü yerleşim + boyutlandırma. Tüm J değerleri aynı (hızlı mod) deterministik değerlendiriciyle
 * ölçülür; bir adım yalnızca J'yi azaltıyorsa kabul edilir ⇒ J dizisi monoton azalan (assert).
 */
async function optimizeGreedy(
  params: Params, start: StationSpec[], hooks: OptHooks = {},
): Promise<OptResult> {
  const fastOpts: EvalOptions = { fast: true, n1: false, maxIter: 20, ...hooks.evalOpts };
  const full = (st: StationSpec[]) => evaluate(params, st, { ...hooks.evalOpts });
  const J = (st: StationSpec[], extra: EvalOptions = {}) => {
    const ev = evaluate(params, st, { ...fastOpts, ...extra });
    return { ev, j: objective(ev, params) };
  };
  const tick = async () => { if (hooks.yieldFn) await hooks.yieldFn(); };

  let stations = start.map((s) => ({ ...s }));
  const steps: OptStep[] = [];
  const hist: number[] = [];
  if (params.budgetK <= 0) {
    // k = 0 ⇒ ağ değişmez
    hist.push(J(stations).j);
    return { stations, steps, history: hist, cancelled: false };
  }

  let cur = J(stations);
  hist.push(cur.j);
  const sizeOnce = (): boolean => {
    // Boyutlandırma: yalnızca J'yi artırmıyorsa uygula (monotonluk)
    const ev = evaluate(params, stations, { ...fastOpts });
    const sized = sizeDevices(ev, stations, params);
    if (sized.every((s, i) => s.devices === stations[i].devices)) return false;
    const c2 = J(sized);
    if (c2.j <= cur.j + 1e-9) {
      const dJ = c2.j - cur.j;
      assertMonotone(cur.j, c2.j);
      stations = sized; cur = c2; hist.push(cur.j);
      const fullEv = full(stations);
      const st: OptStep = { step: steps.length, kind: 'size', J: cur.j, dJ, stations: stations.map((s) => ({ ...s })) };
      steps.push(st); hooks.onStep?.(st, fullEv);
      return true;
    }
    return false;
  };

  const sizeLoop = () => { for (let i = 0; i < 5 && sizeOnce(); i++); };
  sizeLoop();
  for (let k = 1; k <= params.budgetK; k++) {
    if (hooks.shouldCancel?.()) return { stations, steps, history: hist, cancelled: true };
    const cands = pickCandidates(full(stations), stations);
    let best: { id: string; j: number } | null = null;
    for (let ci = 0; ci < cands.length; ci++) {
      if (hooks.shouldCancel?.()) return { stations, steps, history: hist, cancelled: true };
      const id = cur.ev.net.nodes[cands[ci]].id;
      const trial = [...stations, { id, devices: NEW_DEVICES, enabled: true }];
      const r = J(trial);
      if (!best || r.j < best.j) best = { id, j: r.j };
      hooks.onProgress?.(((k - 1) + (ci + 1) / cands.length) / params.budgetK, `${k}. istasyon aranıyor (${params.budgetK} üzerinden) · konum ${ci + 1}/${cands.length}`);
      if (ci % 3 === 2) await tick();
    }
    if (!best || best.j >= cur.j - 1e-9) break; // iyileşme yok
    assertMonotone(cur.j, best.j);
    const dJ = best.j - cur.j;
    stations = [...stations, { id: best.id, devices: NEW_DEVICES, enabled: true }];
    cur = J(stations);
    hist.push(cur.j);
    const idx = cur.ev.net.nodes.findIndex((n) => n.id === best!.id);
    const nd = cur.ev.net.nodes[idx];
    const st: OptStep = { step: steps.length, kind: 'add', stationId: nd.id, stationName: nd.name, lat: nd.lat, lon: nd.lon, J: cur.j, dJ, stations: stations.map((s) => ({ ...s })) };
    steps.push(st);
    hooks.onStep?.(st, full(stations));
    await tick();
    sizeLoop();
  }
  return { stations, steps, history: hist, cancelled: false };
}

/**
 * Dış arayüz: açgözlü arama hızlı (20 turluk) değerlendiriciyle yapılır; sonuç tam (40 turluk)
 * değerlendirmede doğrulanır. Tam J başlangıçtan kötüyse sonuç geri alınır — kullanıcıya hiçbir
 * zaman "önce → sonra" kötüleşmiş bir öneri sunulmaz.
 */
export async function optimize(
  params: Params, start: StationSpec[], hooks: OptHooks = {},
): Promise<OptResult> {
  const res = await optimizeGreedy(params, start, hooks);
  if (res.cancelled) return res;
  const fullOpts = { ...hooks.evalOpts };
  const before = objective(evaluate(params, start, fullOpts), params);
  const after = objective(evaluate(params, res.stations, fullOpts), params);
  const reverted = after > before + 1e-6;
  return {
    ...res,
    stations: reverted ? start.map((s) => ({ ...s })) : res.stations,
    steps: reverted ? [] : res.steps,
    history: reverted ? [before] : res.history,
    fullJ: { before, after: reverted ? before : after, reverted },
  };
}

function assertMonotone(prev: number, next: number) {
  if (next > prev + 1e-6) throw new Error(`Açgözlü adımda J arttı: ${prev} → ${next}`);
}

