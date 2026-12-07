export interface CityNode { id: string; name: string; lat: number; lon: number; pop: number }
/** `lengthKm` verilirse haversine×katsayı yerine doğrudan bu uzunluk kullanılır (test/özel veri). */
export interface RoadEdge { a: string; b: string; lengthKm?: number }

export type DeviceCostLevel = 'low' | 'mid' | 'high';

/** Yüzde değerleri 0–100 ölçeğinde tutulur (arayüzle aynı birim). */
export interface Params {
  batteryKWh: number;
  consumption: number; // kWh/100 km
  startSoc: number; // %
  reserve: number; // %
  winter: number; // %
  speed: number; // km/sa
  roadCoef: number;
  evShare: number; // %
  demandScale: number;
  holiday: number;
  peakShare: number; // %
  powerKW: number;
  maxWait: number; // T, dk
  epsilon: number; // %
  budgetK: number;
  deviceCost: DeviceCostLevel;
  deltaKm: number;
  stepPct: 1 | 2 | 5 | 10;
  failureRate: number; // %
  seed: number;
  quakeOn: boolean;
  quakeRadiusKm: number;
  quakeProb: number; // %
}

export interface StationSpec { id: string; devices: number; enabled: boolean }

export interface FineNode {
  id: string;
  name: string;
  lat: number;
  lon: number;
  city: boolean;
  pop: number;
}

export interface Chain {
  /** fine düğüm indeksleri, uçlar dahil */
  path: number[];
  /** path[i]→path[i+1] segment uzunlukları (km) */
  seg: number[];
}

export interface Network {
  nodes: FineNode[];
  idx: Map<string, number>;
  chains: Chain[];
  /** nüfusu > 0 olan şehir düğümleri (OD uçları), fine indeks */
  odCities: number[];
  /** kavşak dahil tüm şehir düğümleri */
  cityIdx: number[];
  /** istasyon olabilecek tüm fine düğümler (şehirler + ara noktalar) */
  candidates: number[];
}

export interface EnergyParams {
  batteryKWh: number;
  consumption: number; // kış dahil efektif kWh/100km
  stepPct: number;
  reservePct: number;
  startPct: number;
  speed: number;
  powerKW: number;
}

export interface OD { o: number; d: number; flow: number /* EV/saat zirve */; daily: number }

export interface RouteStop {
  station: number; // fine idx
  fromPct: number;
  toPct: number;
  waitMin: number;
  chargeMin: number;
  kWh: number;
}

export interface RouteLeg { from: number; to: number; distKm: number; eSteps: number }

export interface Route {
  od: number;
  o: number;
  d: number;
  /** tam polyline (fine idx) */
  nodes: number[];
  /** önemli düğümler (şehir/istasyon) fine idx dizisi */
  sig: number[];
  legs: RouteLeg[];
  stops: RouteStop[];
  /** (km, %) batarya profili; şarj dikey sıçrama olarak iki nokta */
  profile: { km: number; pct: number; at?: number }[];
  distKm: number;
  driveMin: number;
  chargeMin: number;
  waitMin: number;
  totalMin: number;
  flow: number; // bu rotaya atanan EV/saat
  share: number; // OD içindeki pay (0–1)
}
