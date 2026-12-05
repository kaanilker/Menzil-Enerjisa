import { haversine, lerp } from './geo';
import type { Chain, CityNode, FineNode, Network, RoadEdge } from './types';

/**
 * Yol ağını ince (fine) düğümlere böler: şehirler + her Δ km'de bir aday nokta.
 * Aday noktalar eşit aralıklıdır (aralık ≤ Δ). Bir kenarın uzunluğu
 * `haversine × yolKatsayısı` (veya kenarda `lengthKm` verilmişse o).
 */
export function buildNetwork(
  cities: CityNode[],
  edges: RoadEdge[],
  opts: { roadCoef: number; deltaKm: number },
): Network {
  const nodes: FineNode[] = cities.map((c) => ({ id: c.id, name: c.name, lat: c.lat, lon: c.lon, city: true, pop: c.pop }));
  const idx = new Map<string, number>();
  nodes.forEach((n, i) => idx.set(n.id, i));
  const chains: Chain[] = [];
  const candidates: number[] = nodes.map((_, i) => i);

  for (const e of edges) {
    const ia = idx.get(e.a);
    const ib = idx.get(e.b);
    if (ia === undefined || ib === undefined) throw new Error(`Bilinmeyen kenar ucu: ${e.a}-${e.b}`);
    const A = nodes[ia];
    const B = nodes[ib];
    const total = e.lengthKm ?? haversine(A.lat, A.lon, B.lat, B.lon) * opts.roadCoef;
    const n = Math.max(1, Math.ceil(total / opts.deltaKm - 1e-9));
    const path = [ia];
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const id = `${e.a}-${e.b}#${k}`;
      const km = Math.round(t * total);
      const fi = nodes.length;
      nodes.push({
        id,
        name: `${A.name}→${B.name} · ${km}. km`,
        lat: lerp(A.lat, B.lat, t),
        lon: lerp(A.lon, B.lon, t),
        city: false,
        pop: 0,
      });
      idx.set(id, fi);
      candidates.push(fi);
      path.push(fi);
    }
    path.push(ib);
    chains.push({ path, seg: new Array(n).fill(total / n) });
  }
  return {
    nodes,
    idx,
    chains,
    odCities: nodes.map((n, i) => (n.city && n.pop > 0 ? i : -1)).filter((i) => i >= 0),
    cityIdx: nodes.map((n, i) => (n.city ? i : -1)).filter((i) => i >= 0),
    candidates,
  };
}
