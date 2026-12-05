import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS } from '../src/data/presets';
import { defaultStations, evaluate } from '../src/model/engine';
import { optimize } from '../src/model/optimizer';
import type { Params, StationSpec } from '../src/model/types';

const params: Params = { ...DEFAULT_PARAMS, winter: 30, holiday: 3.5, deltaKm: 25, budgetK: 3 };

describe('optimizasyon', () => {
  it('k = 0 iken ağ değişmez', async () => {
    const st = defaultStations();
    const r = await optimize({ ...params, budgetK: 0 }, st);
    expect(r.stations).toEqual(st);
    expect(r.steps).toHaveLength(0);
  });

  it('J hiçbir açgözlü adımda artmaz ve istasyon eklenir', async () => {
    const st: StationSpec[] = defaultStations().filter((s) => !['KIL', 'OSM'].includes(s.id));
    const r = await optimize(params, st);
    for (let i = 1; i < r.history.length; i++) expect(r.history[i]).toBeLessThanOrEqual(r.history[i - 1] + 1e-6);
    expect(r.history[r.history.length - 1]).toBeLessThanOrEqual(r.history[0]);
    const adds = r.steps.filter((s) => s.kind === 'add');
    expect(r.stations.length).toBe(st.length + adds.length);
    expect(adds.length).toBeLessThanOrEqual(3);
    console.log('OPT history', r.history.map((x) => Math.round(x)), r.steps.map((s) => s.kind + ':' + (s.stationId ?? '')));
  }, 120000);
});

describe('varsayılan senaryo', () => {
  it('değerlendirme çalışır ve mantıklı KPI üretir', () => {
    const ev = evaluate(DEFAULT_PARAMS, defaultStations());
    expect(ev.kpi.g1).toBeGreaterThan(0.99);
    expect(ev.kpi.totalFlow).toBeGreaterThan(0);
    expect(Number.isFinite(ev.kpi.meanWait)).toBe(true);
    expect(ev.kpi.rangeKm).toBeCloseTo(333.33, 1);
    console.log('KPI', JSON.stringify(ev.kpi), 'ms', ev.ms, 'iters', ev.iterations);
  });
});
