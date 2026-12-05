import { describe, expect, it } from 'vitest';
import { EnergyGraph } from '../src/model/energyGraph';
import { solveEquilibrium } from '../src/model/equilibrium';
import { queueStats } from '../src/model/erlang';
import { buildNetwork } from '../src/model/network';
import type { EnergyParams, OD } from '../src/model/types';

const cities = [
  { id: 'A', name: 'A', lat: 0, lon: 0, pop: 1 },
  { id: 'B', name: 'B', lat: 0, lon: 1, pop: 0 },
  { id: 'C', name: 'C', lat: 0, lon: 2, pop: 1 },
];
const edges = [{ a: 'A', b: 'B', lengthKm: 120 }, { a: 'B', b: 'C', lengthKm: 120 }];
const ep: EnergyParams = { batteryKWh: 36, consumption: 18, stepPct: 5, reservePct: 20, startPct: 100, speed: 60, powerKW: 120 };

describe('denge', () => {
  it('tek istasyonlu örnekte yakınsar ve Erlang-C ile tutarlıdır', () => {
    const net = buildNetwork(cities, edges, { roadCoef: 1, deltaKm: 1000 });
    const B = net.idx.get('B')!;
    const g = new EnergyGraph(net, ep, [B]);
    const ods: OD[] = [{ o: 0, d: 2, flow: 6, daily: 0 }, { o: 2, d: 0, flow: 3, daily: 0 }];
    const res = solveEquilibrium(g, ods, { devices: new Map([[B, 3]]), tMin: 10, eps: 0.05 });
    expect(res.converged).toBe(true);
    expect(res.infeasible).toHaveLength(0);
    const st = res.stats.find((s) => s.id === B)!;
    expect(st.lambda).toBeCloseTo(9, 9);
    const svcH = res.routes[0].stops[0].chargeMin / 60;
    const q = queueStats(3, 9, 1 / svcH, 10);
    expect(st.wqMin).toBeCloseTo(q.wqMin, 9);
    expect(st.rho).toBeCloseTo(q.rho, 9);
    expect(res.convergence[res.convergence.length - 1]).toBeLessThan(0.5);
  });

  it('kalabalık vergisi: aşırı yüklü istasyondan alternatif rotaya kayar', () => {
    const cs = ['A', 'B', 'C', 'D'].map((id, i) => ({ id, name: id, lat: i, lon: 0, pop: id === 'A' || id === 'D' ? 1 : 0 }));
    const es = [
      { a: 'A', b: 'B', lengthKm: 120 }, { a: 'B', b: 'D', lengthKm: 120 },
      { a: 'A', b: 'C', lengthKm: 130 }, { a: 'C', b: 'D', lengthKm: 130 },
    ];
    const net = buildNetwork(cs, es, { roadCoef: 1, deltaKm: 1000 });
    const B = net.idx.get('B')!, C = net.idx.get('C')!;
    const g = new EnergyGraph(net, { ...ep }, [B, C]);
    const res = solveEquilibrium(g, [{ o: 0, d: 3, flow: 14, daily: 0 }], { devices: new Map([[B, 1], [C, 1]]), tMin: 10, eps: 0.05, maxIter: 80 });
    const sB = res.stats.find((s) => s.id === B)!, sC = res.stats.find((s) => s.id === C)!;
    expect(sB.lambda).toBeGreaterThan(0.5);
    expect(sC.lambda).toBeGreaterThan(0.5);
    expect(sB.lambda + sC.lambda).toBeCloseTo(14, 6);
  });
});
