import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS } from '../src/data/presets';
import { evaluate } from '../src/model/engine';
import type { Params } from '../src/model/types';

const cities = [
  { id: 'A', name: 'A', lat: 0, lon: 0, pop: 1_000_000 },
  { id: 'B', name: 'B', lat: 0, lon: 1, pop: 0 },
  { id: 'C', name: 'C', lat: 0, lon: 2, pop: 1_000_000 },
];
const edges = [{ a: 'A', b: 'B', lengthKm: 120 }, { a: 'B', b: 'C', lengthKm: 120 }];
const p: Params = { ...DEFAULT_PARAMS, batteryKWh: 36, consumption: 18, startSoc: 100, reserve: 20, deltaKm: 1000, roadCoef: 1 };

describe('N-1 (G3)', () => {
  it('tek köprü istasyon kapanınca G1 bozulur ⇒ G3 = ✗', () => {
    const ev = evaluate(p, [{ id: 'B', devices: 4, enabled: true }], { data: { cities, edges } });
    expect(ev.kpi.g1ok).toBe(true);
    expect(ev.kpi.g3ok).toBe(false);
    expect(ev.kpi.critical?.id).toBe(ev.net.nodes.findIndex((n) => n.id === 'B'));
    expect(ev.n1[0].lostFlow).toBeGreaterThan(0);
  });
  it('istasyonsuz ağda G1 ihlali ve yolda kalan araç noktası üretilir', () => {
    const ev = evaluate(p, [], { data: { cities, edges } });
    expect(ev.kpi.g1ok).toBe(false);
    expect(ev.kpi.g1).toBe(0);
    expect(ev.stalls.length).toBe(2);
  });
});
