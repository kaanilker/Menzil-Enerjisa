import { Car, Download, Eye, EyeOff, Link2, Mountain, PartyPopper, Play, Presentation, Route, Snowflake, TrendingUp, Upload, Zap } from 'lucide-react';
import { useRef, useState, type ReactElement } from 'react';
import { PRESETS } from '../../data/presets';
import { useStore } from '../../state/store';
import { encodeHash, parseScenarioJson, toScenario } from '../../state/urlState';

const ICONS: Record<string, ReactElement> = {
  car: <Car size={22} />, party: <PartyPopper size={22} />, snow: <Snowflake size={22} />,
  quake: <Mountain size={22} />, trend: <TrendingUp size={22} />, bolt: <Zap size={22} />,
};

export function PresetCards() {
  const presetId = useStore((s) => s.presetId);
  const applyPreset = useStore((s) => s.applyPreset);
  return (
    <div className="presets" role="group" aria-label="Senaryo ön ayarları">
      {PRESETS.map((p) => (
        <button key={p.id} className={'pcard ' + (presetId === p.id ? 'on' : '')} onClick={() => applyPreset(p.id)} title={p.subtitle}>
          <span className="pic">{ICONS[p.icon]}</span>
          <span className="ptx"><b>{p.title}</b><small>{p.subtitle}</small></span>
        </button>
      ))}
    </div>
  );
}

export function ToolbarActions() {
  const [toast, setToast] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const reduce = useStore((s) => s.reduceMotion);
  const set = useStore((s) => s.set);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  const share = async () => {
    const { params, stations } = useStore.getState();
    const url = location.origin + location.pathname + encodeHash(params, stations);
    history.replaceState(null, '', url);
    try { await navigator.clipboard.writeText(url); say('Bağlantı kopyalandı'); } catch { say('Bağlantı adres çubuğunda'); }
  };
  const exportJson = () => {
    const { params, stations } = useStore.getState();
    const blob = new Blob([JSON.stringify(toScenario(params, stations), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'menzil-senaryo.json'; a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try { const o = parseScenarioJson(await f.text()); useStore.getState().setScenario(o.params, o.stations); say('Senaryo açıldı'); }
    catch (err) { say('Dosya açılamadı: ' + (err as Error).message); }
  };

  const advanced = useStore((st) => st.advanced);
  return (
    <div className="actions">
      {advanced && <button className="btn primary" onClick={() => { set({ tab: 'opt' }); useStore.getState().runOptimize(); }} title="En uygun yerlere yeni istasyon ekler"><Play size={15} /> Ağı iyileştir</button>}
      {advanced && <button className="btn" onClick={() => set({ tour: 0 })}><Route size={15} /> Kısa tanıtım</button>}
      <button className="btn" onClick={() => set({ presentation: true })}><Presentation size={15} /> Sunum modu</button>
      <button className="btn icon" onClick={share} title="Bağlantıyı kopyala"><Link2 size={16} /></button>
      {advanced && <button className="btn icon" onClick={exportJson} title="Senaryoyu dosyaya kaydet"><Download size={16} /></button>}
      {advanced && <button className="btn icon" onClick={() => fileRef.current?.click()} title="Senaryoyu dosyadan aç"><Upload size={16} /></button>}
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { importJson(e.target.files?.[0]); e.target.value = ''; }} />
      <button className={'btn icon ' + (reduce ? 'on' : '')} onClick={() => set({ reduceMotion: !reduce })} title={reduce ? 'Animasyonları aç' : 'Animasyonları kapat'} aria-pressed={reduce}>{reduce ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
