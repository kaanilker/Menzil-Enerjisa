import { dijkstra } from './dijkstra';
import type { EnergyParams, Network, Route, RouteLeg, RouteStop } from './types';

/**
 * ENERJİ KATMANLI GRAF
 * --------------------
 * Düğüm = (yol düğümü v, batarya seviyesi ℓ ∈ {0, s, 2s, …, 100}).
 *
 * LEMMA (yukarı yuvarlama / muhafazakârlık):
 *   Gerçek tüketim yüzdesi x(u,v) = d·c/B·100. Modelde e = ⌈x/s⌉·s ≥ x kullanılır.
 *   Model seviyesi ℓ_model gerçek seviyeden ℓ_gerçek ≥ ℓ_model olacak biçimde tutulur
 *   (şarj, hedef seviyeye gerçekten ulaşır; sürüşte gerçek ≥ model). Dolayısıyla modelde
 *   ℓ_model − e ≥ r ise gerçek seviye de ≥ r'dir. (tests/energyGraph.test.ts bunu rastgele sınar.)
 *
 * Yalnızca "önemli" düğümler (şehirler + açık istasyonlar) grafta tutulur; aralarındaki
 * ara noktalar zincir olarak birleştirilir (yuvarlama birleşik kenar üzerinde tek kez yapılır).
 */

export interface EGEdge { to: number; dist: number; steps: number; timeMin: number; path: number[] }

export interface Solution {
  g: EnergyGraph;
  origin: number; // compressed idx
  dist: Float64Array;
  prev: Int32Array;
  /** Dijkstra'da kullanılan durma (bekleme) maliyetleri, dk */
  W: ArrayLike<number>;
}

export class EnergyGraph {
  n = 0;
  fine: number[] = [];
  cidx = new Map<number, number>();
  adj: EGEdge[][] = [];
  isStation: boolean[] = [];
  L: number;
  s: number;
  rI: number;
  sI: number;
  /** i. seviyeden i+1'e şarj adımı süresi (dk) */
  stepTime: number[] = [];
  constructor(public net: Network, public p: EnergyParams, stations: Iterable<number>) {
    this.s = p.stepPct;
    this.L = Math.round(100 / p.stepPct);
    this.rI = Math.ceil(p.reservePct / p.stepPct - 1e-9);
    this.sI = Math.max(this.rI, Math.min(this.L, Math.floor(p.startPct / p.stepPct + 1e-9)));
    for (let i = 0; i < this.L; i++) this.stepTime.push(chargeStepMinutes(i * this.s, p));

    const stSet = new Set(stations);
    const sig = new Set<number>([...net.cityIdx, ...stSet]);
    for (const f of [...sig].sort((a, b) => a - b)) {
      this.cidx.set(f, this.fine.length);
      this.fine.push(f);
      this.isStation.push(stSet.has(f));
    }
    this.n = this.fine.length;
    this.adj = Array.from({ length: this.n }, () => []);

    for (const ch of net.chains) {
      let startPos = 0;
      let acc = 0;
      for (let k = 1; k < ch.path.length; k++) {
        acc += ch.seg[k - 1];
        if (sig.has(ch.path[k])) {
          const u = this.cidx.get(ch.path[startPos])!;
          const v = this.cidx.get(ch.path[k])!;
          const path = ch.path.slice(startPos, k + 1);
          const steps = energySteps(acc, p);
          const timeMin = (acc / p.speed) * 60;
          this.adj[u].push({ to: v, dist: acc, steps, timeMin, path });
          this.adj[v].push({ to: u, dist: acc, steps, timeMin, path: path.slice().reverse() });
          startPos = k;
          acc = 0;
        }
      }
    }
  }

  get stateCount() { return 2 * this.n * (this.L + 1); }
  drive(v: number, i: number) { return v * (this.L + 1) + i; }
  charge(v: number, i: number) { return (this.n + v) * (this.L + 1) + i; }

  /** Başlangıç düğümünden (s₀ seviyesinde) tüm durumlara en kısa süre. W: compressed idx başına bekleme (dk). */
  solve(originFine: number, W: ArrayLike<number>): Solution {
    const o = this.cidx.get(originFine)!;
    const { L, n, rI } = this;
    const w1 = L + 1;
    const { dist, prev } = dijkstra(this.stateCount, this.drive(o, this.sI), (u, relax) => {
      if (u < n * w1) {
        const v = (u / w1) | 0;
        const i = u - v * w1;
        for (const e of this.adj[v]) {
          const j = i - e.steps;
          if (j >= rI) relax(this.drive(e.to, j), e.timeMin);
        }
        // Başlangıç şehrinde şarj modellenmez (sürücü dolu/yüksek şarjla yola çıkar); yalnızca yolda durulur.
        if (this.isStation[v] && v !== o && i < L) relax(this.charge(v, i), W[v] || 0);
      } else {
        const x = u - n * w1;
        const v = (x / w1) | 0;
        const i = x - v * w1;
        if (i < L) relax(this.charge(v, i + 1), this.stepTime[i]);
        relax(this.drive(v, i), 0);
      }
    });
    return { g: this, origin: o, dist, prev, W };
  }

  /** Hedefe (fine idx) en kısa varış: seviye ≥ r olan sürüş durumlarından min. */
  bestArrival(sol: Solution, destFine: number): { state: number; time: number } | null {
    const v = this.cidx.get(destFine)!;
    let best = Infinity, bs = -1;
    for (let i = this.rI; i <= this.L; i++) {
      const st = this.drive(v, i);
      if (sol.dist[st] < best) { best = sol.dist[st]; bs = st; }
    }
    return bs < 0 ? null : { state: bs, time: best };
  }

  /** Dijkstra ağacından rota çıkarımı: duraklar, profil, süre kırılımı. */
  extractRoute(sol: Solution, state: number, od: number, flow = 0): Route {
    const { n, L, s } = this;
    const w1 = L + 1;
    const seq: number[] = [];
    for (let u = state; u !== -1; u = sol.prev[u]) seq.push(u);
    seq.reverse();

    const dec = (u: number) => {
      const ch = u >= n * w1;
      const x = ch ? u - n * w1 : u;
      const v = (x / w1) | 0;
      return { ch, v, i: x - v * w1 };
    };

    const nodes: number[] = [this.fine[dec(seq[0]).v]];
    const sigPath: number[] = [nodes[0]];
    const legs: RouteLeg[] = [];
    const stops: RouteStop[] = [];
    const profile: Route['profile'] = [{ km: 0, pct: dec(seq[0]).i * s }];
    let km = 0, driveMin = 0, chargeMin = 0, waitMin = 0;
    let curStop: { station: number; from: number; charge: number; wait: number; profIdx: number } | null = null;

    for (let k = 1; k < seq.length; k++) {
      const a = dec(seq[k - 1]);
      const b = dec(seq[k]);
      if (!a.ch && !b.ch) {
        const e = this.adj[a.v].find((x) => x.to === b.v)!;
        km += e.dist;
        driveMin += e.timeMin;
        for (let q = 1; q < e.path.length; q++) nodes.push(e.path[q]);
        sigPath.push(this.fine[b.v]);
        legs.push({ from: this.fine[a.v], to: this.fine[b.v], distKm: e.dist, eSteps: e.steps });
        profile.push({ km, pct: b.i * s, at: this.fine[b.v] });
      } else if (!a.ch && b.ch) {
        curStop = { station: this.fine[a.v], from: a.i, charge: 0, wait: (sol.W[a.v] as number) || 0, profIdx: profile.length };
      } else if (a.ch && b.ch) {
        chargeMin += this.stepTime[a.i];
        curStop!.charge += this.stepTime[a.i];
      } else if (a.ch && !b.ch && curStop) {
        if (b.i > curStop.from) {
          waitMin += curStop.wait;
          stops.push({
            station: curStop.station,
            fromPct: curStop.from * s,
            toPct: b.i * s,
            waitMin: curStop.wait,
            chargeMin: curStop.charge,
            kWh: ((b.i - curStop.from) * s * this.p.batteryKWh) / 100,
          });
          profile.push({ km, pct: b.i * s, at: curStop.station });
        } else {
          chargeMin -= curStop.charge; // sıfır şarjlı (beraberlik) durak: yok say
        }
        curStop = null;
      }
    }
    return {
      od, o: nodes[0], d: nodes[nodes.length - 1], nodes, sig: sigPath, legs, stops, profile,
      distKm: km, driveMin, chargeMin, waitMin, totalMin: driveMin + chargeMin + waitMin, flow, share: 1,
    };
  }
}

/** Kenar için enerji adımı sayısı: ⌈ (d·c/B) / s ⌉ — HER ZAMAN YUKARI YUVARLA (lemma). */
export function energySteps(distKm: number, p: EnergyParams): number {
  const pct = (distKm * p.consumption) / p.batteryKWh; // = d·c/100/B·100
  return Math.ceil(pct / p.stepPct);
}

/** Ham (yuvarlanmamış) tüketim yüzdesi — yalnızca doğrulama için. */
export function exactPct(distKm: number, p: EnergyParams): number {
  return (distKm * p.consumption) / p.batteryKWh;
}

/** Etkin güç: ℓ<80 → P; 80→100 doğrusal 0.3·P'ye iner. */
export function effectivePower(levelPct: number, powerKW: number): number {
  if (levelPct < 80) return powerKW;
  return powerKW * (1 - 0.7 * ((levelPct - 80) / 20));
}

/**
 * [from, to] batarya aralığını (%) şarj etmenin TAM süresi, dakika:
 *   t = 60·(B/100) ∫ dℓ / P(ℓ).  P(ℓ)=P (ℓ<80), P(ℓ)=P·(1−k(ℓ−80)), k=0.035 (ℓ≥80).
 * İkinci parçanın kapalı çözümü: ∫ dℓ/(1−k(ℓ−80)) = −ln(1−k(ℓ−80))/k.
 * (Adım başındaki gücü sabit varsaymak %80 üstünde süreyi eksik hesaplıyordu.)
 */
export function chargeMinutesBetween(fromPct: number, toPct: number, p: EnergyParams): number {
  if (toPct <= fromPct) return 0;
  const k = 0.7 / 20;
  const lo = Math.min(toPct, 80);
  let integral = Math.max(0, lo - fromPct); // ℓ<80 bölümü: dℓ / 1
  const a = Math.max(fromPct, 80);
  if (toPct > a) integral += (Math.log(1 - k * (a - 80)) - Math.log(1 - k * (toPct - 80))) / k;
  return ((p.batteryKWh / 100) * integral / p.powerKW) * 60;
}

/** ℓ seviyesinden bir adım (s%) şarj süresi, dakika (adım içindeki güç düşüşü dahil, tam integral). */
export function chargeStepMinutes(levelPct: number, p: EnergyParams): number {
  return chargeMinutesBetween(levelPct, levelPct + p.stepPct, p);
}
