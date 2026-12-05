/** Taşma/kararsızlık durumunda bekleme cezası (dakika). */
export const OVERLOAD_PENALTY_MIN = 600;

export interface QueueStats {
  /** a = Λ/μ */
  a: number;
  rho: number;
  /** Bekleme olasılığı C(c,a) */
  C: number;
  /** Ortalama kuyruk beklemesi W_q (dakika); taşmada ceza değeri */
  wqMin: number;
  /** P(W > T) */
  pExceed: number;
  overloaded: boolean;
}

/**
 * Erlang-B (kayıp olasılığı) yinelemesi: B(0)=1, B(k)= a·B(k−1) / (k + a·B(k−1)).
 * Faktöriyel taşması yok; c büyük olsa da kararlı.
 */
export function erlangB(c: number, a: number): number {
  let B = 1;
  for (let k = 1; k <= c; k++) B = (a * B) / (k + a * B);
  return B;
}

/** Erlang-C: C = B / (1 − ρ(1 − B)), ρ = a/c < 1. ρ ≥ 1 ise 1 döner. */
export function erlangC(c: number, a: number): number {
  if (a <= 0) return 0;
  const rho = a / c;
  if (rho >= 1) return 1;
  const B = erlangB(c, a);
  return B / (1 - rho * (1 - B));
}

/**
 * M/M/c kuyruk ölçütleri.
 * @param c   cihaz sayısı
 * @param lambda geliş hızı Λ (araç/saat)
 * @param mu  hizmet hızı μ (araç/saat/cihaz)
 * @param tMin T eşiği (dakika) — P(W>T) için
 */
export function queueStats(c: number, lambda: number, mu: number, tMin: number): QueueStats {
  if (lambda <= 1e-12 || !isFinite(mu) || mu <= 0) {
    return { a: 0, rho: 0, C: 0, wqMin: 0, pExceed: 0, overloaded: false };
  }
  const a = lambda / mu;
  const rho = a / c;
  if (!(rho < 1)) {
    return { a, rho, C: 1, wqMin: OVERLOAD_PENALTY_MIN, pExceed: 1, overloaded: true };
  }
  const C = erlangC(c, a);
  const gap = c * mu - lambda; // > 0
  const wqH = C / gap;
  const wqMin = Math.min(OVERLOAD_PENALTY_MIN, wqH * 60);
  const pExceed = C * Math.exp(-gap * (tMin / 60));
  return { a, rho, C, wqMin, pExceed, overloaded: false };
}

/** P(W>T) ≤ ε sağlayan en küçük cihaz sayısı (c=1'den artırarak). */
export function minDevices(lambda: number, mu: number, tMin: number, eps: number, cMax = 60): number {
  for (let c = 1; c <= cMax; c++) {
    const q = queueStats(c, lambda, mu, tMin);
    if (!q.overloaded && q.pExceed <= eps) return c;
  }
  return cMax;
}
