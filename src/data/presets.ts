import type { Params } from '../model/types';

export const DEFAULT_PARAMS: Params = {
  batteryKWh: 60,
  consumption: 18,
  startSoc: 90,
  reserve: 15,
  winter: 0,
  speed: 90,
  roadCoef: 1.15,
  evShare: 3,
  demandScale: 1,
  holiday: 1,
  peakShare: 10,
  powerKW: 120,
  maxWait: 10,
  epsilon: 5,
  budgetK: 5,
  deviceCost: 'mid',
  deltaKm: 15,
  stepPct: 2,
  failureRate: 0,
  seed: 1,
  quakeOn: false,
  quakeRadiusKm: 40,
  quakeProb: 70,
};

export interface Preset { id: string; title: string; subtitle: string; icon: string; patch: Partial<Params> }

export const PRESETS: Preset[] = [
  { id: 'normal', title: 'Normal gün', subtitle: 'Sıradan bir gün', icon: 'car', patch: {} },
  { id: 'holiday', title: 'Bayram dönüşü', subtitle: 'Yollar 3,5 kat kalabalık', icon: 'party', patch: { holiday: 3.5 } },
  { id: 'winter', title: 'Sert kış', subtitle: 'Soğukta menzil kısalır', icon: 'snow', patch: { winter: 30 } },
  { id: 'quake', title: 'Deprem', subtitle: 'Bazı istasyonlar kapanır', icon: 'quake', patch: { quakeOn: true, quakeRadiusKm: 40, quakeProb: 70 } },
  { id: 'y2030', title: '2030 projeksiyonu', subtitle: 'Daha çok elektrikli araç', icon: 'trend', patch: { evShare: 15, demandScale: 1.3 } },
  { id: 'ultra', title: 'Ultra hızlı şarj', subtitle: 'Çok hızlı şarj cihazları', icon: 'bolt', patch: { powerKW: 300 } },
];

/** Varsayılan istasyon başına cihaz sayısı (varsayım). */
export const DEFAULT_DEVICES = 10;

export const DEVICE_COST: Record<Params['deviceCost'], number> = { low: 40, mid: 150, high: 600 };
