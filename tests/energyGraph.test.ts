import { describe, expect, it } from 'vitest';
import { EnergyGraph, exactPct, energySteps } from '../src/model/energyGraph';
import { buildNetwork } from '../src/model/network';
import { mulberry32 } from '../src/model/geo';
import type { EnergyParams } from '../src/model/types';

const cities = [
  { id: 'A', name: 'A', lat: 0, lon: 0, pop: 1 },
  { id: 'B', name: 'B', lat: 0, lon: 1, pop: 0 },
  { id: 'C', name: 'C', lat: 0, lon: 2, pop: 1 },
];
const edges = [{ a: 'A', b: 'B', lengthKm: 120 }, { a: 'B', b: 'C', lengthKm: 120 }];
// menzil = 36/18·100 = 200 km, rezerv %20, başlangıç %100
const ep: EnergyParams = { batteryKWh: 36, consumption: 18, stepPct: 5, reservePct: 20, startPct: 100, speed: 60, powerKW: 120 };

function route(stations: number[], dest = 2) {
  const net = buildNetwork(cities, edges, { roadCoef: 1, deltaKm: 1000 });
  const g = new EnergyGraph(net, ep, stations);
  const sol = g.solve(0, new Float64Array(g.n));
  const arr = g.bestArrival(sol, dest);
  return { g, arr, r: arr ? g.extractRoute(sol, arr.state, 0, 1) : null };
}

describe('oyuncak enerji grafı', () => {
  it('B’de istasyon yoksa A→C uygun değil', () => {
    expect(route([]).arr).toBeNull();
  });
  it('B’de istasyon varsa uygun; B’de şarj eder ve %100’e kadar doldurmaz', () => {
    const { r } = route([1]);
    expect(r).not.toBeNull();
    expect(r!.stops).toHaveLength(1);
    expect(r!.stops[0].station).toBe(1);
    expect(r!.stops[0].fromPct).toBe(40);
    expect(r!.stops[0].toPct).toBe(80); // 80−60 = 20 = rezerv ⇒ yeterli; fazlası yok
    expect(r!.stops[0].toPct).toBeLessThan(100);
  });
  it('şarj yavaşlaması: 80 üstü adım daha uzun', () => {
    const net = buildNetwork(cities, edges, { roadCoef: 1, deltaKm: 1000 });
    const g = new EnergyGraph(net, ep, [1]);
    expect(g.stepTime[g.L - 1]).toBeGreaterThan(g.stepTime[0]);
    expect(g.stepTime[0]).toBeCloseTo((((5 / 100) * 36) / 120) * 60, 10);
  });
});

describe('yukarı yuvarlama lemması', () => {
  it('uygun bulunan her rotada gerçek batarya rezervin altına inmez (1000 rastgele örnek)', () => {
    const rnd = mulberry32(42);
    let feasibleCount = 0;
    for (let t = 0; t < 1000; t++) {
      const p: EnergyParams = {
        batteryKWh: 30 + rnd() * 90, consumption: 12 + rnd() * 16, stepPct: rnd() < 0.5 ? 5 : 10,
        reservePct: 5 + rnd() * 25, startPct: 50 + rnd() * 50, speed: 90, powerKW: 120,
      };
      const d1 = 20 + rnd() * 160, d2 = 20 + rnd() * 160, d3 = 20 + rnd() * 160;
      const cs = ['A', 'B', 'C', 'D'].map((id, i) => ({ id, name: id, lat: 0, lon: i, pop: 1 }));
      const es = [{ a: 'A', b: 'B', lengthKm: d1 }, { a: 'B', b: 'C', lengthKm: d2 }, { a: 'C', b: 'D', lengthKm: d3 }];
      const net = buildNetwork(cs, es, { roadCoef: 1, deltaKm: 25 });
      const stations = [net.idx.get('B')!, net.idx.get('C')!].filter(() => rnd() < 0.7);
      const g = new EnergyGraph(net, p, stations);
      const sol = g.solve(0, new Float64Array(g.n));
      const arr = g.bestArrival(sol, 3);
      if (!arr) continue;
      feasibleCount++;
      const r = g.extractRoute(sol, arr.state, 0, 1);
      // Gerçek simülasyon: şarj hedef seviyeye ulaşır (gerçek = hedef); sürüşte yuvarlanmamış tüketim.
      let real = r.profile[0].pct;
      const stopAt = new Map(r.stops.map((s) => [s.station, s]));
      for (const leg of r.legs) {
        real -= exactPct(leg.distKm, p);
        expect(real).toBeGreaterThanOrEqual(p.reservePct - 1e-9);
        expect(leg.eSteps * p.stepPct).toBeGreaterThanOrEqual(exactPct(leg.distKm, p) - 1e-9);
        const st = stopAt.get(leg.to);
        if (st) real = Math.max(real, st.toPct);
      }
      expect(energySteps(100, p) * p.stepPct).toBeGreaterThanOrEqual(exactPct(100, p));
    }
    expect(feasibleCount).toBeGreaterThan(100);
  });
});
