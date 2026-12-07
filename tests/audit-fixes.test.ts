import { describe, expect, it } from 'vitest';
import { chargeMinutesBetween, chargeStepMinutes, effectivePower, energySteps, exactPct } from '../src/model/energyGraph';
import { DEFAULT_PARAMS, defaultStations, evaluate } from '../src/model/engine';
import { optimize } from '../src/model/optimizer';
import type { EnergyParams } from '../src/model/types';

const ep: EnergyParams = { batteryKWh: 60, consumption: 18, stepPct: 5, reservePct: 15, startPct: 90, speed: 90, powerKW: 120 };

describe('şarj süresi: tam integral', () => {
  it('80→100 aralığı sayısal integralle eşleşir (adım boyutundan bağımsız)', () => {
    let num = 0;
    const N = 400000;
    for (let i = 0; i < N; i++) num += ((60 / 100) * (20 / N)) / effectivePower(80 + ((i + 0.5) * 20) / N, 120) * 60;
    expect(chargeMinutesBetween(80, 100, ep)).toBeCloseTo(num, 5);
    for (const s of [1, 2, 5, 10]) {
      let sum = 0;
      for (let l = 80; l < 100; l += s) sum += chargeStepMinutes(l, { ...ep, stepPct: s });
      expect(sum).toBeCloseTo(num, 6);
    }
  });
  it('toplanabilir ve 80 altında doğrusal', () => {
    expect(chargeMinutesBetween(10, 90, ep)).toBeCloseTo(chargeMinutesBetween(10, 50, ep) + chargeMinutesBetween(50, 90, ep), 9);
    expect(chargeMinutesBetween(0, 50, ep)).toBeCloseTo(((0.5 * 60) / 120) * 60, 9); // 15 dk
  });
});

describe('yukarı yuvarlama yanlılığı', () => {
  it('kenar başına fazla tüketim < 1 adım (muhafazakâr ama sınırlı)', () => {
    for (const s of [1, 2, 5]) {
      for (let d = 1; d < 400; d += 7.3) {
        const e = { ...ep, stepPct: s };
        const extra = energySteps(d, e) * s - exactPct(d, e);
        expect(extra).toBeGreaterThanOrEqual(-1e-9);
        expect(extra).toBeLessThan(s + 1e-9);
      }
    }
  });
});

describe('varsayılan senaryo', () => {
  const st = defaultStations();
  const run = (patch = {}) => evaluate({ ...DEFAULT_PARAMS, ...patch }, st);

  it('başlangıç şehrinde şarj yoktur (README ile tutarlı)', () => {
    const r = run();
    expect(r.routes.some((x) => x.stops.some((s) => s.station === x.o))).toBe(false);
  });

  it('normal gün kararlıdır (taşan istasyon yok), "yakınsadı" yalnızca kararlı ağda döner', () => {
    const r = run();
    expect(r.kpi.overloadedStations).toBe(0);
    expect(r.saturated).toBe(false);
    expect(r.converged).toBe(true);
    expect(r.kpi.meanWait).toBeLessThan(60);
    expect(r.kpi.mki).toBeLessThan(0.1);
  });

  it('doygun ağda "yakınsadı" bayrağı doğru dönmez', () => {
    const r = run({ holiday: 3.5, winter: 30 });
    expect(r.saturated).toBe(true);
    expect(r.converged).toBe(false);
    expect(r.kpi.overloadedStations).toBeGreaterThan(0);
    expect(r.kpi.meanWait).toBeLessThan(600); // ceza ortalamaya karışmaz
  });

  it('ortalama bekleme, taşan istasyona uğramayan rotalardan bağımsız olarak yeniden hesaplanınca eşleşir', () => {
    const r = run({ evShare: 15, demandScale: 1.3 });
    const over = new Set(r.stations.filter((s) => s.stat?.overloaded).map((s) => s.idx));
    expect(over.size).toBeGreaterThan(0);
    const wq = new Map(r.stations.map((s) => [s.idx, s.stat?.wqMin ?? 0]));
    let num = 0, den = 0;
    for (const x of r.routes) {
      if (x.stops.some((s) => over.has(s.station))) continue;
      den += x.flow;
      num += x.flow * x.stops.reduce((a, s) => a + (wq.get(s.station) ?? 0), 0);
    }
    expect(den).toBeGreaterThan(0); // taşmayan rota var; payda boş değil
    expect(r.kpi.meanWait).toBeCloseTo(num / den, 9);
    expect(r.kpi.overloadedFlowShare).toBeGreaterThan(0);
  });

  it('Bayram normal günden ayırt edilir: daha çok taşma ve daha yüksek sorun oranı', () => {
    const n = run(), h = run({ holiday: 3.5 });
    expect(h.kpi.overloadedStations).toBeGreaterThan(n.kpi.overloadedStations);
    expect(h.kpi.overflowFlow).toBeGreaterThan(n.kpi.overflowFlow);
    expect(h.kpi.mki).toBeGreaterThan(n.kpi.mki);
  });

  it('2030 projeksiyonu Bayram\'dan daha büyük taşma üretir', () => {
    const h = run({ holiday: 3.5 }), y = run({ evShare: 15, demandScale: 1.3 });
    expect(y.kpi.overflowFlow).toBeGreaterThan(h.kpi.overflowFlow);
  });
});

describe('optimizasyon', () => {
  it('tam değerlendirmede J başlangıçtan kötü değildir', async () => {
    const p = { ...DEFAULT_PARAMS, budgetK: 2 };
    const r = await optimize(p, defaultStations());
    expect(r.fullJ).toBeDefined();
    expect(r.fullJ!.after).toBeLessThanOrEqual(r.fullJ!.before + 1e-6);
  }, 120000);
});
