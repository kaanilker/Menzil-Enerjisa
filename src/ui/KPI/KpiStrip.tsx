import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { useStore } from '../../state/store';
import { AnimatedNumber, DiffChip } from '../common/AnimatedNumber';
import { Info } from '../common/Info';

function gaugeColor(v: number) {
  if (v < 0.02) return '#2e7d32';
  if (v < 0.1) return '#6a8f1a';
  if (v < 0.25) return '#b26a00';
  return '#c62828';
}

function Gauge({ value, computing }: { value: number; computing: boolean }) {
  const R = 54, C = 2 * Math.PI * R;
  const v = Math.max(0, Math.min(1, value));
  const col = gaugeColor(v);
  return (
    <div className="gauge" aria-label="Sorun yaşayan sürücü oranı">
      <svg viewBox="0 0 140 140" width="100%" height="100%">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#e4e2dc" strokeWidth="10" />
        <motion.circle cx="70" cy="70" r={R} fill="none" stroke={col} strokeWidth="10" strokeLinecap="butt"
          strokeDasharray={C} animate={{ strokeDashoffset: C * (1 - Math.max(v, 0.012)) , stroke: col }} transition={{ duration: 0.8 }}
          transform="rotate(-90 70 70)" />
      </svg>
      <div className="gauge-c">
        <div className="gauge-v" style={{ color: col }}><AnimatedNumber value={v * 100} digits={1} /></div>
        <div className="gauge-l">sorun</div>
      </div>
      {computing && <div className="gauge-spin" />}
    </div>
  );
}

function Badge({ ok, label, title }: { ok: boolean | null; label: string; title: string }) {
  const state = ok === null ? 'na' : ok ? 'ok' : 'bad';
  return (
    <motion.div key={state} className={'badge ' + state} initial={{ scale: 1.5, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }} title={title}>
      <span className="burst" />
      <b>{label}</b>
      {ok === null ? '…' : ok ? <Check size={16} /> : <X size={16} />}
    </motion.div>
  );
}

function Stat({ label, children, hint, diff }: { label: string; children: React.ReactNode; hint?: string; diff?: React.ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-l">{label}{hint && <Info text={hint} />}</div>
      <div className="stat-v">{children}</div>
      <div className="stat-d">{diff}</div>
    </div>
  );
}

export function KpiStrip() {
  const res = useStore((s) => s.result);
  const computing = useStore((s) => s.computing);
  if (!res) return <div className="kpi"><div className="kpi-loading">Model hesaplanıyor…</div></div>;
  const k = res.kpi;
  return (
    <div className="kpi">
      <div className="kpi-main">
        <Gauge value={k.mki} computing={computing} />
        <div className="kpi-main-t">
          <div className="kpi-title">Yolda sorun yaşayan sürücüler<Info text="Şarj istasyonuna ulaşamayan veya çok kalabalık bir istasyonda uzun süre bekleyen sürücülerin yüzdesi. 0 = kimse sorun yaşamıyor." /></div>
          <DiffChip value={k.mki * 100} digits={1} />
          <div className="badges">
            <Badge ok={k.g1ok} label="Yol var" title="Her şehirden her şehre, batarya yedek payının altına düşmeden gidilebiliyor mu?" />
            <Badge ok={k.g2ok} label="Sıra kısa" title="Her istasyonda bekleme süresi kabul edilen sınırı aşmıyor mu?" />
            <Badge ok={k.g3ok} label="Yedek var" title="Herhangi bir istasyon kapansa bile her yere hâlâ gidilebiliyor mu?" />
          </div>
        </div>
      </div>
      <Stat label="Hedefine ulaşabilen sürücüler" hint="Şarj durağı bularak gideceği yere varabilen sürücülerin oranı."><AnimatedNumber value={k.g1 * 100} digits={1} suffix="%" /></Stat>
      <Stat label="Sırada bekleme: ortalama / uzun" hint="Bir sürücünün şarj sırasında ortalama ne kadar beklediği ve kötü durumda (yaklaşık her 20 sürücüden birinin) ne kadar beklediği." diff={<DiffChip value={k.meanWait} digits={0} unit=" dk" />}>
        <AnimatedNumber value={k.meanWait} digits={0} /> / <AnimatedNumber value={k.p95Wait} digits={0} /> <small>dk</small>
      </Stat>
      <Stat label="Aracın menzili" hint="Dolu bataryayla yaklaşık kaç km gidilebilir (soğuk hava dahil)."><AnimatedNumber value={k.rangeKm} digits={0} /> <small>km</small></Stat>
      <Stat label="İstasyon / şarj cihazı" hint="Açık istasyon sayısı ve toplam şarj cihazı sayısı."><AnimatedNumber value={k.stations} /> / <AnimatedNumber value={k.devices} /></Stat>
      <Stat label="Ortalama yolculuk süresi" hint="Sürüş, şarj ve sırada bekleme süreleri toplamı." diff={<DiffChip value={k.trip.total} digits={0} unit=" dk" />}>
        <AnimatedNumber value={k.trip.total / 60} digits={1} /> <small>sa</small>
      </Stat>
    </div>
  );
}
