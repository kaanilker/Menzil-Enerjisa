import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ControlPanel } from './ui/Controls/ControlPanel';
import { KpiStrip } from './ui/KPI/KpiStrip';
import { MapView } from './ui/Map/MapView';
import { AnalysisTabs } from './ui/Panels/AnalysisTabs';
import { LensPanel } from './ui/Panels/LensPanel';
import { AdvTopbar } from './ui/Panels/AdvTopbar';
import { RightPanel } from './ui/Panels/RightPanel';
import { SiteNav } from './ui/SiteNav';
import { SimplePage } from './ui/Panels/SimplePage';
import { Tour } from './ui/Panels/Tour';
import { useStore } from './state/store';
import { encodeHash } from './state/urlState';

export function App() {
  const token = useStore((s) => s.computeToken);
  const presentation = useStore((s) => s.presentation);
  const reduce = useStore((s) => s.reduceMotion);
  const error = useStore((s) => s.error);
  const computing = useStore((s) => s.computing);
  const advanced = useStore((s) => s.advanced);
  const set = useStore((s) => s.set);
  const [drawer, setDrawer] = useState<'ctl' | 'lens' | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const presetId = useStore((s) => s.presetId);
  const applyPreset = useStore((s) => s.applyPreset);

  // 300 ms debounce ile otomatik yeniden hesaplama (ilk açılışta hemen)
  useEffect(() => {
    const first = useStore.getState().result === null;
    const t = setTimeout(() => { if (!useStore.getState().opt.running) useStore.getState().recompute(); }, first ? 0 : 300);
    return () => clearTimeout(t);
  }, [token]);

  // URL'yi senaryoyla senkron tut
  useEffect(() => {
    const t = setTimeout(() => {
      const { params, stations } = useStore.getState();
      history.replaceState(null, '', encodeHash(params, stations));
    }, 600);
    return () => clearTimeout(t);
  }, [token]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' && useStore.getState().presentation) set({ presentation: false }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [set]);

  if (!advanced) return <><SiteNav /><SimplePage /></>;

  return (
    <div className={'app' + (presentation ? ' present' : '') + (reduce ? ' reduce' : '') + (collapsed ? ' collapsed' : '')}>
      <AdvTopbar />
      <KpiStrip />
      <main className="main">
        <aside className="left panel" aria-label="Parametreler">
          <div className="panel-header">
            <h2 className="panel-title">Parametreler</h2>
            <button className="text-link" onClick={() => applyPreset(presetId ?? 'normal')}>Sıfırla</button>
          </div>
          <ControlPanel />
        </aside>
        <div className="center-col">
          <section className="center" aria-label="Marmara şarj ağı haritası">
            <MapView />
            {computing && <div className="busy">hesaplanıyor…</div>}
            {error && <div className="errbar">Hesaplama hatası: {error}</div>}
            {presentation && <button className="btn exit-present" onClick={() => set({ presentation: false })}><X size={14} /> Sunum modundan çık (Esc)</button>}
          </section>
          <section className="bottom panel">
            <button className="collapse-btn" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} aria-label={collapsed ? 'Analizi aç' : 'Analizi küçült'}><ChevronDown size={16} className={collapsed ? 'rot' : ''} /></button>
            {!collapsed && <AnalysisTabs />}
            {collapsed && <button className="collapsed-t" onClick={() => setCollapsed(false)}>Analiz tabloları ve grafikler</button>}
          </section>
        </div>
        <aside className="right"><RightPanel /></aside>
      </main>
      <div className="mobile-bar">
        <button onClick={() => setDrawer(drawer === 'ctl' ? null : 'ctl')}><SlidersHorizontal size={16} /> Parametreler</button>
        <button onClick={() => setDrawer(drawer === 'lens' ? null : 'lens')}>Yolculuk</button>
      </div>
      {drawer && <div className="drawer" onClick={() => setDrawer(null)}><div onClick={(e) => e.stopPropagation()}>{drawer === 'ctl' ? <ControlPanel /> : <LensPanel />}</div></div>}
      <Tour />
    </div>
  );
}
