/** İkili yığın (min-heap) — (anahtar, değer) çiftleri; tembel silme ile Dijkstra için. */
export class BinaryHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() { return this.keys.length; }

  push(key: number, val: number) {
    const k = this.keys, v = this.vals;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p];
      i = p;
    }
    k[i] = key; v[i] = val;
  }

  /** En küçük anahtarlı değeri çıkarır; anahtar `lastKey` alanında kalır. */
  lastKey = 0;
  pop(): number {
    const k = this.keys, v = this.vals;
    const topV = v[0];
    this.lastKey = k[0];
    const lastK = k.pop()!;
    const lastV = v.pop()!;
    const n = k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lastK) break;
        k[i] = k[c]; v[i] = v[c];
        i = c;
      }
      k[i] = lastK; v[i] = lastV;
    }
    return topV;
  }
}

/**
 * Örtük graflar için genel Dijkstra.
 * @param edges `edges(u, relax)`: u'dan çıkan her kenar için `relax(v, w)` çağırır (w ≥ 0).
 */
export function dijkstra(
  nStates: number,
  source: number,
  edges: (u: number, relax: (v: number, w: number) => void) => void,
): { dist: Float64Array; prev: Int32Array } {
  const dist = new Float64Array(nStates).fill(Infinity);
  const prev = new Int32Array(nStates).fill(-1);
  const heap = new BinaryHeap();
  dist[source] = 0;
  heap.push(0, source);
  let cur = 0;
  const relax = (v: number, w: number) => {
    const nd = dist[cur] + w;
    if (nd < dist[v]) {
      dist[v] = nd;
      prev[v] = cur;
      heap.push(nd, v);
    }
  };
  while (heap.size > 0) {
    const u = heap.pop();
    if (heap.lastKey > dist[u]) continue;
    cur = u;
    edges(u, relax);
  }
  return { dist, prev };
}
