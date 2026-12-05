import type { CityNode } from '../model/types';

/** Yaklaşık senaryo verisi (Marmara bölgesi; koordinat ve nüfus). Gerçek kayıt değildir. */
export const NODES: CityNode[] = [
  { id: 'IST', name: 'İstanbul', lat: 41.008, lon: 28.978, pop: 15_500_000 },
  { id: 'GEB', name: 'Gebze', lat: 40.803, lon: 29.431, pop: 0 },
  { id: 'KOC', name: 'Kocaeli', lat: 40.765, lon: 29.941, pop: 2_100_000 },
  { id: 'SAK', name: 'Sakarya', lat: 40.757, lon: 30.378, pop: 1_100_000 },
  { id: 'DUZ', name: 'Düzce', lat: 40.844, lon: 31.156, pop: 400_000 },
  { id: 'BOL', name: 'Bolu', lat: 40.739, lon: 31.609, pop: 320_000 },
  { id: 'BIL', name: 'Bilecik', lat: 40.151, lon: 29.979, pop: 0 },
  { id: 'ESK', name: 'Eskişehir', lat: 39.777, lon: 30.521, pop: 900_000 },
  { id: 'BUR', name: 'Bursa', lat: 40.189, lon: 29.061, pop: 3_200_000 },
  { id: 'BAL', name: 'Balıkesir', lat: 39.648, lon: 27.883, pop: 1_250_000 },
  { id: 'BIG', name: 'Biga', lat: 40.229, lon: 27.242, pop: 0 },
  { id: 'CAN', name: 'Çanakkale', lat: 40.155, lon: 26.414, pop: 570_000 },
  { id: 'SIL', name: 'Silivri', lat: 41.074, lon: 28.247, pop: 0 },
  { id: 'TEK', name: 'Tekirdağ', lat: 40.978, lon: 27.511, pop: 1_200_000 },
  { id: 'LUL', name: 'Lüleburgaz', lat: 41.404, lon: 27.356, pop: 0 },
  { id: 'EDI', name: 'Edirne', lat: 41.677, lon: 26.556, pop: 420_000 },
];
