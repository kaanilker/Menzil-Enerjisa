import type { ReactElement } from 'react';
import type { EvalResult } from '../../model/engine';
import type { Route } from '../../model/types';

/** İmza görsel: sütunlar = rota düğümleri, satırlar = batarya seviyeleri.
 *  Sürüş kenarları çapraz aşağı, şarj kenarları dikey yukarı; seçilen rota turuncu. */
export function EnergyGraphView({ res, route }: { res: EvalResult; route: Route }) {
  const s = res.stepPct, L = res.levels, rI = res.reserveIdx;
  const sig = route.sig;
  const W = 340, H = 250, padL = 30, padR = 14, padT = 30, padB = 12;
  const cols = sig.length;
  const X = (k: number) => padL + (cols === 1 ? 0 : (k * (W - padL - padR)) / (cols - 1));
  const Y = (pct: number) => padT + (1 - pct / 100) * (H - padT - padB);
  const open = new Set(res.stations.filter((q) => q.open).map((q) => q.idx));

  // seçili rota noktaları
  const pts: { k: number; pct: number; kind: 'drive' | 'charge' }[] = [{ k: 0, pct: route.profile[0].pct, kind: 'drive' }];
  let si = 0, cur = route.profile[0].pct;
  const applyStop = (k: number) => {
    const st = route.stops[si];
    if (st && st.station === sig[k]) { cur = st.toPct; pts.push({ k, pct: cur, kind: 'charge' }); si++; }
  };
  applyStop(0);
  route.legs.forEach((leg, i) => { cur -= leg.eSteps * s; pts.push({ k: i + 1, pct: cur, kind: 'drive' }); applyStop(i + 1); });

  const faint: ReactElement[] = [];
  route.legs.forEach((leg, k) => {
    for (let i = rI + leg.eSteps; i <= L; i++) {
      faint.push(<line key={`d${k}-${i}`} x1={X(k)} y1={Y(i * s)} x2={X(k + 1)} y2={Y((i - leg.eSteps) * s)} stroke="rgba(0,0,0,.10)" strokeWidth={0.7} />);
    }
  });
  const dots: ReactElement[] = [];
  sig.forEach((n, k) => {
    const isSt = open.has(n);
    for (let i = 0; i <= L; i++) {
      dots.push(<circle key={`n${k}-${i}`} cx={X(k)} cy={Y(i * s)} r={i < rI ? 1.1 : 1.5} fill={i < rI ? 'rgba(198,40,40,.35)' : 'rgba(0,0,0,.30)'} />);
    }
    if (isSt) faint.push(<line key={`c${k}`} x1={X(k)} y1={Y(0)} x2={X(k)} y2={Y(100)} stroke="rgba(31,95,191,.30)" strokeWidth={2.4} strokeDasharray="2 3" />);
  });
  const sel: ReactElement[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    sel.push(<line key={`s${i}`} x1={X(a.k)} y1={Y(a.pct)} x2={X(b.k)} y2={Y(b.pct)} stroke="#b26a00" strokeWidth={b.kind === 'charge' ? 3.2 : 2.6} strokeLinecap="round" />);
  }
  const short = (n: number) => res.net.nodes[n].name.split('→')[0].replace(' (Hatay)', '').slice(0, 10);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="egv" role="img" aria-label="Enerji katmanlı graf görünümü">
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="rgba(198,40,40,.5)" strokeWidth="1.2" /></pattern>
      </defs>
      <rect x={padL - 6} y={Y(rI * s)} width={W - padL - padR + 12} height={Y(0) - Y(rI * s) + 4} fill="url(#hatch)" opacity={0.7} />
      <line x1={padL - 6} x2={W - padR + 6} y1={Y(rI * s)} y2={Y(rI * s)} stroke="#c62828" strokeDasharray="4 3" strokeWidth={1} />
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}><text x={2} y={Y(v) + 3} fontSize="8" fill="#6b6b66" className="mono">%{v}</text></g>
      ))}
      {faint}{dots}{sel}
      {sig.map((n, k) => (
        <g key={`h${k}`}>
          <text x={X(k)} y={14} fontSize="8.5" textAnchor="middle" fill={open.has(n) ? '#1f5fbf' : '#3a3a37'} fontWeight={open.has(n) ? 700 : 400}>{short(n)}</text>
          {open.has(n) && <text x={X(k)} y={23} fontSize="7" textAnchor="middle" fill="#1f5fbf">⚡</text>}
        </g>
      ))}
      {pts.map((p, i) => <circle key={`p${i}`} cx={X(p.k)} cy={Y(p.pct)} r={3.4} fill={p.kind === 'charge' ? '#1f5fbf' : '#b26a00'} stroke="#fff" strokeWidth={1} />)}
      {route.legs.map((leg, k) => (
        <text key={`l${k}`} x={(X(k) + X(k + 1)) / 2} y={H - 1} fontSize="7.5" textAnchor="middle" fill="#6b6b66" className="mono">{Math.round(leg.distKm)} km · −%{leg.eSteps * s}</text>
      ))}
    </svg>
  );
}
