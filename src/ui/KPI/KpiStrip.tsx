import { motion } from 'framer-motion';
import { useStore } from '../../state/store';
import { AnimatedNumber, DiffChip } from '../common/AnimatedNumber';
import { Info } from '../common/Info';
import { verdictParts } from '../common/format';

function gaugeColor(v: number) {
  if (v < 0.02) return '#2e7d32';
  if (v < 0.1) return '#6a8f1a';
  if (v < 0.25) return '#d97706';
  return '#dc2626';
}

function Gauge({ value, computing }: { value: number; computing: boolean }) {
  const R = 21, C = 2 * Math.PI * R;
  const v = Math.max(0, Math.min(1, value));
  const col = gaugeColor(v);
  return (
    <div className="gauge" role="img" aria-label={`Sorun yaşayan sürücü oranı yüzde ${Math.round(v * 100)}`}>
      <svg viewBox="0 0 52 52" width="100%" height="100%">
        <circle cx="26" cy="26" r={R} fill="none" stroke="#e8e7e2" strokeWidth="5" />
        <motion.circle cx="26" cy="26" r={R} fill="none" stroke={col} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={C} animate={{ strokeDashoffset: C * (1 - Math.max(v, 0.012)), stroke: col }} transition={{ duration: 0.8 }}
          transform="rotate(-90 26 26)" />
      </svg>
      <div className="gauge-c"><div className="gauge-v"><AnimatedNumber value={v * 100} digits={v < 0.1 ? 1 : 0} /></div></div>
      {computing && <div className="gauge-spin" />}
    </div>
  );
}

function Badge({ ok, label, title }: { ok: boolean | null; label: string; title: string }) {
  const state = ok === null ? 'na' : ok ? 'ok' : 'bad';
  return (
    <div className={'test-pill ' + state} title={title}>
      <span className={'status-dot ' + (state === 'ok' ? 'dot-ok' : state === 'bad' ? 'dot-warn' : 'dot-na')} />
      <b>{label}</b>
      <span className="sr-only">{ok === null ? 'hesaplanıyor' : ok ? 'geçti' : 'geçmedi'}</span>
    </div>
  );
}

function Stat({ label, children, hint, diff }: { label: string; children: React.ReactNode; hint?: string; diff?: React.ReactNode }) {
  return (
    <div className="kpi-item">
      <div className="kpi-num">{children}{diff}</div>
      <div className="kpi-label">{label}{hint && <Info text={hint} />}</div>
    </div>
  );
}

export function KpiStrip() {
  const res = useStore((s) => s.result);
  const computing = useStore((s) => s.computing);
  if (!res) return <div className="kpi"><div className="kpi-loading">Model hesaplanıyor…</div></div>;
  const k = res.kpi;
  const worst = k.critical != null ? res.stations.find((s) => s.idx === k.critical!.id)?.name.replace(' (Hatay)', '') ?? null : null;
  const vp = verdictParts(k, worst);
  return (
    <div className="kpi" aria-live="polite">
      <div className="verdict-box">
        <Gauge value={k.mki} computing={computing} />
        <div className="verdict-text">
          <strong>{vp.strong}</strong>{vp.rest}
          <span className="diff-wrap"><DiffChip value={k.mki * 100} digits={1} /></span>
        </div>
      </div>
      <div className="tests-group" aria-label="Ağ testleri">
        <Badge ok={k.g1ok} label="Yol var" title="Her şehirden her şehre, batarya yedek payının altına düşmeden gidilebiliyor mu?" />
        <Badge ok={k.g2ok} label="Sıra kısa" title="Her istasyonda bekleme süresi kabul edilen sınırı aşmıyor mu?" />
        <Badge ok={k.g3ok} label="Yedek var" title="Herhangi bir istasyon kapansa bile her yere hâlâ gidilebiliyor mu?" />
      </div>
      <div className="kpi-figures">
        <Stat label="Hedefine ulaşan" hint="Şarj durağı bularak gideceği yere varabilen sürücülerin oranı."><AnimatedNumber value={k.g1 * 100} digits={1} suffix="%" /></Stat>
        <Stat label="Ort. / uzun bekleme" hint={`Şarj sırasında ortalama ve kötü durumda (yaklaşık her 20 sürücüden birinin) bekleme. Yalnızca kapasitesi aşılmayan istasyonlar sayılır.${k.overloadedStations > 0 ? ` ${k.overloadedStations} istasyonda talep kapasiteyi aşıyor (yaklaşık ${k.overflowFlow.toFixed(0)} araç/sa fazla); orada sıra sınırsız uzar ve bu değerlere dahil değildir.` : ''}`} diff={<DiffChip value={k.meanWait} digits={0} unit=" dk" />}>
          <AnimatedNumber value={k.meanWait} digits={0} /> / <AnimatedNumber value={k.p95Wait} digits={0} /> <small>dk</small>
        </Stat>
        <Stat label="Araç menzili" hint="Dolu bataryayla yaklaşık kaç km gidilebilir (soğuk hava dahil)."><AnimatedNumber value={k.rangeKm} digits={0} /> <small>km</small></Stat>
        <Stat label="İstasyon / cihaz" hint="Açık istasyon sayısı ve toplam şarj cihazı sayısı."><AnimatedNumber value={k.stations} /> / <AnimatedNumber value={k.devices} /></Stat>
        <Stat label="Yolculuk süresi" hint="Sürüş, şarj ve sırada bekleme süreleri toplamı (kapasitesi aşılan istasyondan geçen rotalar hariç)." diff={<DiffChip value={k.trip.total} digits={0} unit=" dk" />}>
          <AnimatedNumber value={k.trip.total / 60} digits={1} /> <small>sa</small>
        </Stat>
      </div>
    </div>
  );
}
