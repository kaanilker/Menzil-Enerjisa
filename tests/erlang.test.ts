import { describe, expect, it } from 'vitest';
import { erlangC, minDevices, OVERLOAD_PENALTY_MIN, queueStats } from '../src/model/erlang';

const mu = 2; // /sa (30 dk şarj)

describe('Erlang-C bilinen değerler', () => {
  it('c=2, Λ=3', () => {
    const q = queueStats(2, 3, mu, 10);
    expect(q.a).toBeCloseTo(1.5, 10);
    expect(q.C).toBeCloseTo(0.643, 3);
    expect(q.wqMin / 60).toBeCloseTo(0.643, 3);
    expect(q.wqMin).toBeCloseTo(38.6, 0);
  });
  it('c=2, Λ=3.5', () => {
    const q = queueStats(2, 3.5, mu, 10);
    expect(q.C).toBeCloseTo(0.817, 3);
    expect(q.wqMin / 60).toBeCloseTo(1.63, 2);
    expect(q.wqMin).toBeCloseTo(98, 0);
  });
  it('c=3, Λ=3', () => {
    const q = queueStats(3, 3, mu, 10);
    expect(q.C).toBeCloseTo(0.237, 3);
    expect(q.wqMin / 60).toBeCloseTo(0.079, 3);
    expect(q.wqMin).toBeCloseTo(4.7, 1);
  });
  it('P(W>t) = C·exp(-(cμ-Λ)t)', () => {
    const q = queueStats(3, 3, mu, 10);
    expect(q.pExceed).toBeCloseTo(q.C * Math.exp(-(3 * mu - 3) * (10 / 60)), 12);
  });
  it('ρ ≥ 1 → ceza değeri, NaN/Infinity yok', () => {
    for (const lam of [4, 4.0001, 10, 1e6]) {
      const q = queueStats(2, lam, mu, 10);
      expect(q.overloaded).toBe(true);
      expect(q.wqMin).toBe(OVERLOAD_PENALTY_MIN);
      expect(Number.isFinite(q.wqMin) && Number.isFinite(q.pExceed) && Number.isFinite(q.rho)).toBe(true);
    }
  });
  it('Sabit Λ için W_q, c arttıkça kesin azalır (c=1…20)', () => {
    const lam = 0.9;
    let prev = Infinity;
    for (let c = 1; c <= 20; c++) {
      const q = queueStats(c, lam, mu, 10);
      expect(q.wqMin).toBeLessThan(prev);
      prev = q.wqMin;
    }
  });
  it('büyük c için sayısal kararlılık', () => {
    const C = erlangC(400, 380);
    expect(Number.isFinite(C)).toBe(true);
    expect(C).toBeGreaterThan(0);
    expect(C).toBeLessThan(1);
  });
  it('minDevices: P(W>T) ≤ ε sağlayan en küçük c', () => {
    const c = minDevices(6, 2, 10, 0.05);
    expect(queueStats(c, 6, 2, 10).pExceed).toBeLessThanOrEqual(0.05);
    expect(c === 1 || queueStats(c - 1, 6, 2, 10).pExceed > 0.05 || queueStats(c - 1, 6, 2, 10).overloaded).toBe(true);
  });
});
