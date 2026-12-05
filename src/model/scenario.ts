import { FAULT_LINE } from '../data/fault';
import { distanceToPolylineKm, mulberry32 } from './geo';
import type { Network, Params, StationSpec } from './types';

/** Rastgele arıza + deprem senaryosu ile kapanan istasyonlar (fine idx kümesi). Tohumla tekrar üretilebilir. */
export function computeFailures(net: Network, stations: StationSpec[], p: Params): Set<number> {
  const failed = new Set<number>();
  const ids = stations
    .map((s) => net.idx.get(s.id))
    .filter((i): i is number => i !== undefined)
    .sort((a, b) => a - b);
  const rngRand = mulberry32(p.seed * 7919 + 17);
  const rngQuake = mulberry32(p.seed * 104729 + 3);
  for (const i of ids) {
    const r1 = rngRand();
    const r2 = rngQuake();
    if (p.failureRate > 0 && r1 < p.failureRate / 100) failed.add(i);
    if (p.quakeOn) {
      const n = net.nodes[i];
      const d = distanceToPolylineKm([n.lat, n.lon], FAULT_LINE);
      if (d <= p.quakeRadiusKm && r2 < p.quakeProb / 100) failed.add(i);
    }
  }
  return failed;
}
