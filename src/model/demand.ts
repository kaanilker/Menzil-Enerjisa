import { haversine } from './geo';
import type { Network, OD, Params } from './types';

/** Kalibrasyon çifti: İstanbul–Kocaeli günlük toplam araç akışı (iki yön toplamı); gerçek veri değil, senaryo varsayımıdır. */
export const CALIBRATION_REF = { a: 'IST', b: 'KOC', perDay: 120000 };

/** K = F_hedef · d² / (P_i P_j)  (çekim modeli F_ij = K P_i P_j / d_ij²). */
export function calibrateK(net: Network): number {
  const g = net.idx.get(CALIBRATION_REF.a);
  const s = net.idx.get(CALIBRATION_REF.b);
  if (g === undefined || s === undefined) return 1;
  const a = net.nodes[g], b = net.nodes[s];
  const d = haversine(a.lat, a.lon, b.lat, b.lon);
  return (CALIBRATION_REF.perDay * d * d) / (a.pop * b.pop);
}

/**
 * Günlük toplam (iki yön) araç akışı F_ij. d_ij: kuş uçuşu (haversine).
 * Not: yol katsayısı (roadCoef) d'yi tüm çiftlerde aynı oranda ölçekler; K kalibrasyonu da aynı
 * d ile yapıldığından F_ij üzerinde etkisi tam olarak sıfırdır (K·d⁻² oranı değişmez).
 */
export function gravityFlow(net: Network, i: number, j: number, K: number): number {
  const a = net.nodes[i], b = net.nodes[j];
  const d = Math.max(1, haversine(a.lat, a.lon, b.lat, b.lon));
  return (K * a.pop * b.pop) / (d * d);
}

/**
 * Yönlü OD listesi: EV akışı = F_ij/2 (her yön) × EV payı × talep ölçeği;
 * zirve saat akışı = günlük × zirve oranı × bayram çarpanı (araç/saat).
 */
export function buildDemand(net: Network, p: Params, K = calibrateK(net)): OD[] {
  const ods: OD[] = [];
  const cs = net.odCities;
  for (let x = 0; x < cs.length; x++) {
    for (let y = x + 1; y < cs.length; y++) {
      const F = gravityFlow(net, cs[x], cs[y], K);
      const daily = ((F / 2) * (p.evShare / 100)) * p.demandScale;
      const flow = daily * (p.peakShare / 100) * p.holiday;
      ods.push({ o: cs[x], d: cs[y], flow, daily });
      ods.push({ o: cs[y], d: cs[x], flow, daily });
    }
  }
  return ods;
}
