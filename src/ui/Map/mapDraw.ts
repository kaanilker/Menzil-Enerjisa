import type L from 'leaflet';
import { FAULT_LINE } from '../../data/fault';
import type { EvalResult } from '../../model/engine';
import { haversine } from '../../model/geo';
import type { Route } from '../../model/types';

export const MAX_PARTICLES = 3000;
const KM_PER_SEC = 45; // görsel hız

interface RouteGeo { r: Route; cum: number[]; total: number }
interface Particle { ri: number; u: number }
export interface Scene {
  edges: { a: number; b: number; flow: number }[];
  routes: RouteGeo[];
  particles: Particle[];
  nodeAdj: Map<number, { to: number; km: number }[]>;
}

const cache = new WeakMap<EvalResult, Scene>();

export function getScene(res: EvalResult): Scene {
  const hit = cache.get(res);
  if (hit) return hit;
  const nodes = res.net.nodes;
  const ef = new Map<number, number>();
  const routes: RouteGeo[] = [];
  for (const r of res.routes) {
    if (r.flow <= 0.01) continue;
    const cum = [0];
    for (let k = 1; k < r.nodes.length; k++) {
      const a = nodes[r.nodes[k - 1]], b = nodes[r.nodes[k]];
      cum.push(cum[k - 1] + haversine(a.lat, a.lon, b.lat, b.lon));
      const lo = Math.min(r.nodes[k - 1], r.nodes[k]), hi = Math.max(r.nodes[k - 1], r.nodes[k]);
      const key = lo * 100000 + hi;
      ef.set(key, (ef.get(key) ?? 0) + r.flow);
    }
    routes.push({ r, cum, total: cum[cum.length - 1] || 1 });
  }
  const edges = [...ef.entries()].map(([k, flow]) => ({ a: Math.floor(k / 100000), b: k % 100000, flow }));
  // parçacıklar (akışla orantılı, toplam ≤ MAX)
  let want = routes.map((g) => Math.max(1, Math.round(g.r.flow * 1.4)));
  const sum = want.reduce((s, x) => s + x, 0);
  if (sum > MAX_PARTICLES) want = want.map((x) => Math.max(1, Math.floor((x * MAX_PARTICLES) / sum)));
  const particles: Particle[] = [];
  want.forEach((n, ri) => { for (let i = 0; i < n; i++) particles.push({ ri, u: (i + Math.random() * 0.8) / n }); });
  const nodeAdj = new Map<number, { to: number; km: number }[]>();
  for (const ch of res.net.chains) {
    for (let k = 1; k < ch.length; k++) {
      const a = nodes[ch[k - 1]], b = nodes[ch[k]];
      const km = haversine(a.lat, a.lon, b.lat, b.lon);
      (nodeAdj.get(ch[k - 1]) ?? nodeAdj.set(ch[k - 1], []).get(ch[k - 1])!).push({ to: ch[k], km });
      (nodeAdj.get(ch[k]) ?? nodeAdj.set(ch[k], []).get(ch[k])!).push({ to: ch[k - 1], km });
    }
  }
  const sc = { edges, routes, particles, nodeAdj };
  cache.set(res, sc);
  return sc;
}

export function advanceParticles(sc: Scene, dt: number) {
  for (const p of sc.particles) {
    const g = sc.routes[p.ri];
    p.u += (dt * KM_PER_SEC) / g.total;
    if (p.u >= 1) p.u -= 1;
  }
}

function socAt(r: Route, km: number): number {
  const pr = r.profile;
  for (let i = 0; i < pr.length - 1; i++) {
    const a = pr[i], b = pr[i + 1];
    if (b.km > a.km && km >= a.km && km <= b.km) return a.pct + ((b.pct - a.pct) * (km - a.km)) / (b.km - a.km);
  }
  return pr[pr.length - 1]?.pct ?? 100;
}

export function socColor(pct: number, reserve: number): string {
  const t = Math.max(0, Math.min(1, (pct - reserve) / Math.max(1, 100 - reserve - 10)));
  return `hsl(${Math.round(t * 120)} 70% 38%)`;
}

export interface DrawOpts {
  time: number; // s
  showCandidates: boolean;
  tilesFailed: boolean;
  selRoutes: Route[];
  ringCity: number | null;
  drop: Map<string, number>;
  selStation: string | null;
  reduce: boolean;
  clip?: { x0: number; x1: number; h: number } | null;
}

/** Tek bir sonucu tuvale çizer (harita projeksiyonu üzerinden). */
export function drawResult(ctx: CanvasRenderingContext2D, map: L.Map, res: EvalResult, sc: Scene, o: DrawOpts) {
  const nodes = res.net.nodes;
  const N = nodes.length;
  const px = new Float32Array(2 * N);
  for (let i = 0; i < N; i++) { const p = map.latLngToContainerPoint([nodes[i].lat, nodes[i].lon]); px[2 * i] = p.x; px[2 * i + 1] = p.y; }
  const P = (i: number): [number, number] => [px[2 * i], px[2 * i + 1]];
  const t = o.time;
  const prm = res.params;

  const pxPerKm = (() => {
    const a = map.latLngToContainerPoint([40.5, 29]);
    const b = map.latLngToContainerPoint([40.5, 29 + 1 / (111.32 * Math.cos((40.5 * Math.PI) / 180))]);
    return Math.hypot(b.x - a.x, b.y - a.y);
  })();

  ctx.save();
  if (o.clip) { ctx.beginPath(); ctx.rect(o.clip.x0, 0, o.clip.x1 - o.clip.x0, o.clip.h); ctx.clip(); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // --- deprem: etki bölgesi + fay
  if (prm.quakeOn) {
    const pts = FAULT_LINE.map(([la, lo]) => map.latLngToContainerPoint([la, lo]));
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(198,40,40,0.10)'; ctx.lineWidth = prm.quakeRadiusKm * 2 * pxPerKm; ctx.stroke();
    ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20;
    ctx.strokeStyle = '#c62828'; ctx.lineWidth = 2; ctx.stroke();
    ctx.setLineDash([]);
  }

  // --- yol ağı (taban)
  ctx.strokeStyle = 'rgba(60,60,60,0.28)'; ctx.lineWidth = 1.2;
  for (const ch of res.net.chains) {
    ctx.beginPath();
    ch.forEach((n, i) => (i ? ctx.lineTo(px[2 * n], px[2 * n + 1]) : ctx.moveTo(px[2 * n], px[2 * n + 1])));
    ctx.stroke();
  }

  // --- menzil halkası
  if (o.ringCity != null) drawRing(ctx, res, sc, px, o.ringCity, pxPerKm, t);

  // --- akışla orantılı parlak yollar
  for (const e of sc.edges) {
    const w = Math.min(10, 1.6 + Math.sqrt(e.flow) * 0.9);
    ctx.strokeStyle = `rgba(31,95,191,${Math.min(0.75, 0.25 + e.flow / 160)})`;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(px[2 * e.a], px[2 * e.a + 1]); ctx.lineTo(px[2 * e.b], px[2 * e.b + 1]); ctx.stroke();
  }

  // --- seçili rota
  for (let k = 0; k < o.selRoutes.length; k++) {
    const r = o.selRoutes[k];
    ctx.beginPath(); r.nodes.forEach((n, i) => (i ? ctx.lineTo(px[2 * n], px[2 * n + 1]) : ctx.moveTo(px[2 * n], px[2 * n + 1])));
    ctx.strokeStyle = k === 0 ? '#b26a00' : 'rgba(178,106,0,.45)';
    ctx.lineWidth = k === 0 ? 3.5 : 2.5; ctx.stroke();
  }

  // --- aday noktaları
  if (o.showCandidates) {
    ctx.fillStyle = 'rgba(80,80,80,0.35)';
    for (const c of res.net.candidates) { ctx.beginPath(); ctx.arc(px[2 * c], px[2 * c + 1], 2, 0, 6.2832); ctx.fill(); }
  }

  // --- parçacıklar
  for (const p of sc.particles) {
    const g = sc.routes[p.ri];
    const km = p.u * g.total;
    const cum = g.cum;
    let k = 1;
    while (k < cum.length - 1 && cum[k] < km) k++;
    const seg = cum[k] - cum[k - 1] || 1;
    const f = (km - cum[k - 1]) / seg;
    const a = g.r.nodes[k - 1], b = g.r.nodes[k];
    const x = px[2 * a] + (px[2 * b] - px[2 * a]) * f;
    const y = px[2 * a + 1] + (px[2 * b + 1] - px[2 * a + 1]) * f;
    ctx.fillStyle = socColor(socAt(g.r, km), prm.reserve);
    ctx.fillRect(x - 1.4, y - 1.4, 2.8, 2.8);
  }

  // --- yolda kalan araçlar (uygun olmayan OD)
  for (const s of res.stalls) {
    const p = map.latLngToContainerPoint([s.lat, s.lon]);
    const blink = o.reduce ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(t * 4));
    const n = Math.min(5, 1 + Math.round(s.flow / 4));
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(198,40,40,${blink})`;
      ctx.beginPath(); ctx.arc(p.x + (i - n / 2) * 4, p.y + ((i * 7) % 5) - 2, 2.6, 0, 6.2832); ctx.fill();
    }
    ctx.strokeStyle = `rgba(198,40,40,${blink * 0.8})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 9 + (o.reduce ? 0 : (t * 14) % 10), 0, 6.2832); ctx.stroke();
  }

  // --- şehirler (istasyonu olmayanlar dahil)
  ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  const stationAt = new Set(res.stations.map((s) => s.idx));
  for (let i = 0; i < N; i++) {
    if (!nodes[i].city) continue;
    const [x, y] = P(i);
    if (!stationAt.has(i)) {
      ctx.fillStyle = nodes[i].pop > 0 ? '#1d1d1b' : '#6b6b66';
      ctx.beginPath(); ctx.arc(x, y, nodes[i].pop > 0 ? 4 : 2.6, 0, 6.2832); ctx.fill();
    }
    ctx.fillStyle = nodes[i].pop > 0 ? '#1d1d1b' : '#6b6b66';
    ctx.fillText(nodes[i].name.replace(' (Hatay)', ''), x + 12, y - 11);
  }

  // --- istasyonlar
  const T = prm.maxWait;
  const critical = res.kpi.critical?.id ?? -1;
  for (const s of res.stations) {
    const [x0, y0] = P(s.idx);
    let x = x0, y = y0, a = 1;
    const dt0 = o.drop.get(s.id);
    if (dt0 !== undefined) {
      const u = Math.min(1, (t - dt0) / 0.9);
      if (u >= 1) o.drop.delete(s.id);
      else { const bounce = Math.abs(Math.cos(u * 6.5)) * (1 - u) ; y = y0 - 140 * bounce * (1 - u * 0.2); a = Math.min(1, u * 4); }
    }
    const base = 5 + Math.min(14, s.devices * 0.9);
    ctx.globalAlpha = a;
    if (!s.open) {
      ctx.strokeStyle = '#6b6b66'; ctx.fillStyle = '#d9d9d4'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x, y, base * 0.8, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6b6b66'; ctx.beginPath();
      ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4); ctx.stroke();
    } else {
      const st = s.stat;
      const over = !!st?.overloaded;
      const busy = !!st && st.violates && !over;
      const col = over ? '#c62828' : busy ? '#b26a00' : '#1f5fbf';
      const pulse = o.reduce ? 0.5 : (Math.sin(t * (over ? 6 : 2.2) + s.idx) + 1) / 2;
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.globalAlpha = a * (0.25 + 0.5 * (1 - pulse));
      ctx.beginPath(); ctx.arc(x, y, base + 3 + pulse * 9, 0, 6.2832); ctx.stroke();
      if (over && !o.reduce) {
        for (let w = 0; w < 2; w++) {
          const ph = ((t * 0.9 + w * 0.5) % 1);
          ctx.globalAlpha = a * (1 - ph) * 0.7; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, base + ph * 38, 0, 6.2832); ctx.stroke();
        }
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, base, 0, 6.2832); ctx.fill();
      ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col; ctx.font = 'bold 10px ui-monospace, monospace'; ctx.textAlign = 'center';
      ctx.fillText(String(s.devices), x, y + 0.5); ctx.textAlign = 'left';
      void T;
    }
    if (s.id === o.selStation) {
      ctx.strokeStyle = '#1d1d1b'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(x, y, base + 7, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    }
    if (s.idx === critical && s.open) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.4);
      ctx.strokeStyle = '#c62828'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(0, 0, base + 14, 0, 6.2832); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#c62828'; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('En riskli istasyon', x + base + 12, y + 18);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawRing(ctx: CanvasRenderingContext2D, res: EvalResult, sc: Scene, px: Float32Array, city: number, pxPerKm: number, t: number) {
  const range = res.kpi.rangeKm * (100 - res.params.reserve) / 100;
  // yol üzerinden erişilebilir düğümler (basit Dijkstra)
  const dist = new Map<number, number>([[city, 0]]);
  const q: number[] = [city];
  while (q.length) {
    q.sort((a, b) => dist.get(b)! - dist.get(a)!);
    const u = q.pop()!;
    const du = dist.get(u)!;
    for (const e of sc.nodeAdj.get(u) ?? []) {
      const nd = du + e.km * res.params.roadCoef;
      if (nd <= range && nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); q.push(e.to); }
    }
  }
  ctx.save();
  for (const [n, d] of dist) {
    const f = 1 - d / range;
    const x = px[2 * n], y = px[2 * n + 1];
    const g = ctx.createRadialGradient(x, y, 0, x, y, 46);
    g.addColorStop(0, `rgba(31,95,191,${0.10 * f + 0.03})`); g.addColorStop(1, 'rgba(31,95,191,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 46, 0, 6.2832); ctx.fill();
  }
  const cx = px[2 * city], cy = px[2 * city + 1];
  const R = range * pxPerKm / res.params.roadCoef;
  for (let w = 0; w < 3; w++) {
    const ph = (t * 0.25 + w / 3) % 1;
    ctx.strokeStyle = `rgba(31,95,191,${0.45 * (1 - ph)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R * ph, 0, 6.2832); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(31,95,191,.6)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}

export function drawFallbackGrid(ctx: CanvasRenderingContext2D, map: L.Map, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = '#eceae4'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 1;
  for (let lat = 38; lat <= 43; lat += 0.5) {
    const a = map.latLngToContainerPoint([lat, 24]), b = map.latLngToContainerPoint([lat, 34]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let lon = 24; lon <= 34; lon += 0.5) {
    const a = map.latLngToContainerPoint([38, lon]), b = map.latLngToContainerPoint([43, lon]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}


/** Sade görünüm: soluk yollar, düz noktalar; yeşil = rahat, turuncu = kalabalık. */
export function drawCalm(ctx: CanvasRenderingContext2D, map: L.Map, res: EvalResult, newIds: Set<string>, time = 0, reduce = false) {
  const nodes = res.net.nodes;
  const pt = (i: number) => map.latLngToContainerPoint([nodes[i].lat, nodes[i].lon]);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(60,60,60,0.35)'; ctx.lineWidth = 1.5;
  for (const ch of res.net.chains) {
    ctx.beginPath();
    ch.forEach((n, i) => { const q = pt(n); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    ctx.stroke();
  }
  if (!reduce) {
    // Yollarda akan araçlar: her yolda iki yönde birkaç nokta
    const stBusy = new Map(res.stations.map((x) => [x.idx, !!x.stat && (x.stat.violates || x.stat.overloaded)]));
    res.net.chains.forEach((ch, ci) => {
      const pts = ch.map(pt);
      const seg: number[] = []; let len = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); len += l; }
      if (len < 20) return;
      const busy = (stBusy.get(ch[0]) || stBusy.get(ch[ch.length - 1])) ?? false;
      const n = Math.max(2, Math.min(7, Math.round(len / 90)));
      const speed = (busy ? 28 : 55) / len; // dolu yolda yavaş
      for (let k = 0; k < n * 2; k++) {
        const dir = k % 2 ? -1 : 1;
        let u = ((time * speed * dir + k / (n * 2) + ci * 0.137) % 1 + 1) % 1;
        let d = u * len, i = 0;
        while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
        const f = seg[i] ? d / seg[i] : 0;
        const x = pts[i].x + (pts[i + 1].x - pts[i].x) * f, y = pts[i].y + (pts[i + 1].y - pts[i].y) * f;
        ctx.fillStyle = busy ? 'rgba(217,130,0,0.9)' : 'rgba(31,95,191,0.85)';
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.2832); ctx.fill();
      }
    });
  }
  ctx.font = '13px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  const stationAt = new Set(res.stations.map((s) => s.idx));
  for (let i = 0; i < nodes.length; i++) {
    if (!nodes[i].city || nodes[i].pop <= 0) continue;
    const q = pt(i);
    if (!stationAt.has(i)) { ctx.fillStyle = '#6b6b66'; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#1d1d1b'; ctx.fillText(nodes[i].name.replace(' (Hatay)', ''), q.x + 9, q.y - 9);
  }
  for (const s of res.stations) {
    const q = pt(s.idx);
    const st = s.stat;
    const busy = !!st && (st.violates || st.overloaded);
    ctx.fillStyle = !s.open ? '#b9b8b2' : busy ? '#d98200' : '#2e8b3d';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    if (!reduce && s.open) {
      // yayılan halka: kalabalık istasyonda hızlı ve turuncu, rahatta yavaş ve yeşil
      const ph = (time * (busy ? 0.9 : 0.35) + s.idx * 0.21) % 1;
      ctx.save(); ctx.globalAlpha = 0.45 * (1 - ph); ctx.strokeStyle = busy ? '#d98200' : '#2e8b3d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.x, q.y, 7 + ph * 16, 0, 6.2832); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    }
    ctx.beginPath(); ctx.arc(q.x, q.y, 7, 0, 6.2832); ctx.fill(); ctx.stroke();
    if (newIds.has(s.id)) {
      ctx.strokeStyle = '#1f5fbf'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 12, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#1f5fbf'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.fillText('yeni', q.x + 15, q.y + 14); ctx.font = '13px system-ui, sans-serif';
    }
  }
  ctx.restore();
}
