import { DEFAULT_PARAMS } from '../data/presets';
import type { Params, StationSpec } from '../model/types';

export interface ScenarioFile { app: 'MENZIL'; version: 1; params: Params; stations: StationSpec[] }

export function toScenario(params: Params, stations: StationSpec[]): ScenarioFile {
  return { app: 'MENZIL', version: 1, params, stations };
}

/** Yalnızca varsayılandan farklı parametreleri kodlar → kısa bağlantı. */
export function encodeHash(params: Params, stations: StationSpec[]): string {
  const diff: Record<string, unknown> = {};
  (Object.keys(params) as (keyof Params)[]).forEach((k) => { if (params[k] !== DEFAULT_PARAMS[k]) diff[k] = params[k]; });
  const st = stations.map((s) => `${s.id}:${s.devices}:${s.enabled ? 1 : 0}`).join(',');
  const json = JSON.stringify({ p: diff, s: st });
  return '#s=' + btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeHash(hash: string): { params: Params; stations: StationSpec[] } | null {
  const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const o = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    const params = sanitizeParams({ ...DEFAULT_PARAMS, ...(o.p ?? {}) });
    const stations: StationSpec[] = String(o.s ?? '')
      .split(',')
      .filter(Boolean)
      .map((t) => { const [id, d, e] = t.split(':'); return { id, devices: clampInt(Number(d), 1, 40), enabled: e !== '0' }; });
    return { params, stations };
  } catch {
    return null;
  }
}

const clampInt = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(x) ? x : lo)));

export function sanitizeParams(p: Params): Params {
  const n = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const c = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
  const D = DEFAULT_PARAMS;
  return {
    batteryKWh: c(n(p.batteryKWh, D.batteryKWh), 30, 120),
    consumption: c(n(p.consumption, D.consumption), 12, 28),
    startSoc: c(n(p.startSoc, D.startSoc), 50, 100),
    reserve: c(n(p.reserve, D.reserve), 5, 30),
    winter: c(n(p.winter, D.winter), 0, 40),
    speed: c(n(p.speed, D.speed), 60, 120),
    roadCoef: c(n(p.roadCoef, D.roadCoef), 1.05, 1.4),
    evShare: c(n(p.evShare, D.evShare), 1, 30),
    demandScale: c(n(p.demandScale, D.demandScale), 0.2, 5),
    holiday: c(n(p.holiday, D.holiday), 1, 5),
    peakShare: c(n(p.peakShare, D.peakShare), 5, 20),
    powerKW: c(n(p.powerKW, D.powerKW), 50, 350),
    maxWait: c(n(p.maxWait, D.maxWait), 5, 30),
    epsilon: c(n(p.epsilon, D.epsilon), 1, 20),
    budgetK: Math.round(c(n(p.budgetK, D.budgetK), 0, 20)),
    deviceCost: p.deviceCost === 'low' || p.deviceCost === 'high' ? p.deviceCost : 'mid',
    deltaKm: c(n(p.deltaKm, D.deltaKm), 5, 30),
    stepPct: ([1, 2, 5, 10] as number[]).includes(p.stepPct) ? p.stepPct : 2,
    failureRate: c(n(p.failureRate, D.failureRate), 0, 50),
    seed: Math.round(n(p.seed, D.seed)),
    quakeOn: !!p.quakeOn,
    quakeRadiusKm: c(n(p.quakeRadiusKm, D.quakeRadiusKm), 10, 80),
    quakeProb: c(n(p.quakeProb, D.quakeProb), 10, 100),
  };
}

export function parseScenarioJson(text: string): { params: Params; stations: StationSpec[] } {
  const o = JSON.parse(text);
  if (!o || typeof o !== 'object' || !o.params || !Array.isArray(o.stations)) throw new Error('Geçersiz senaryo dosyası');
  const stations: StationSpec[] = o.stations
    .filter((s: StationSpec) => s && typeof s.id === 'string')
    .map((s: StationSpec) => ({ id: s.id, devices: clampInt(s.devices, 1, 40), enabled: s.enabled !== false }));
  return { params: sanitizeParams({ ...DEFAULT_PARAMS, ...o.params }), stations };
}
