import type { RoadEdge } from '../model/types';

const E = (s: string): RoadEdge => {
  const [a, b] = s.split('-');
  return { a, b };
};

/** Ana yol bağlantıları (basitleştirilmiş). */
export const EDGES: RoadEdge[] = [
  'IST-GEB', 'GEB-KOC', 'KOC-SAK', 'SAK-DUZ', 'DUZ-BOL', 'KOC-BUR', 'BUR-BIL', 'BIL-ESK', 'SAK-BIL',
  'BUR-BAL', 'BAL-BIG', 'BIG-CAN', 'IST-SIL', 'SIL-TEK', 'TEK-LUL', 'LUL-EDI',
].map(E);
