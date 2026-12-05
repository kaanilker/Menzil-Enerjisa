const R = 6371.0088;
const rad = (x: number) => (x * Math.PI) / 180;

/** Büyük daire (haversine) uzaklığı, km. */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Küçük bölgede yerel düzlem (equirectangular) km koordinatı. */
function toXY(lat: number, lon: number, lat0: number): [number, number] {
  return [rad(lon) * R * Math.cos(rad(lat0)), rad(lat) * R];
}

/** Nokta–çizgi parçası uzaklığı (km), yerel düzlem yaklaşımı. */
export function pointSegmentKm(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const lat0 = (a[0] + b[0]) / 2;
  const [px, py] = toXY(p[0], p[1], lat0);
  const [ax, ay] = toXY(a[0], a[1], lat0);
  const [bx, by] = toXY(b[0], b[1], lat0);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distanceToPolylineKm(p: [number, number], line: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) best = Math.min(best, pointSegmentKm(p, line[i], line[i + 1]));
  return best;
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** Deterministik, tohumlu rastgele üreteç (mulberry32). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
