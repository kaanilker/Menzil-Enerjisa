import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ControlPanel } from './ui/Controls/ControlPanel';
import { KpiStrip } from './ui/KPI/KpiStrip';
import { MapView } from './ui/Map/MapView';
import { AnalysisTabs } from './ui/Panels/AnalysisTabs';
import { LensPanel } from './ui/Panels/LensPanel';
import { PresetCards, ToolbarActions } from './ui/Panels/Toolbar';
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
    <>
    <SiteNav />
    <div className={'app' + (advanced ? '' : ' simple') + (presentation ? ' present' : '') + (reduce ? ' reduce' : '')}>
      <header className="top">
        <PresetCards />
        <ToolbarActions />
      </header>
      {advanced && <KpiStrip />}
      <main className="main">
        {advanced && <aside className="left"><ControlPanel /></aside>}
        <section className="center">
          <MapView />
          {computing && <div className="busy">hesaplanıyor…</div>}
          {error && <div className="errbar">Hesaplama hatası: {error}</div>}
          {presentation && <button className="btn exit-present" onClick={() => set({ presentation: false })}><X size={14} /> Sunum modundan çık (Esc)</button>}
        </section>
        <aside className="right"><LensPanel /></aside>
      </main>
      {advanced && <section className="bottom"><AnalysisTabs /></section>}
      {advanced && <div className="mobile-bar">
        <button onClick={() => setDrawer(drawer === 'ctl' ? null : 'ctl')}><SlidersHorizontal size={16} /> Parametreler</button>
        <button onClick={() => setDrawer(drawer === 'lens' ? null : 'lens')}>Yolculuk</button>
      </div>}
      {drawer && <div className="drawer" onClick={() => setDrawer(null)}><div onClick={(e) => e.stopPropagation()}>{drawer === 'ctl' ? <ControlPanel /> : <LensPanel />}</div></div>}
      <Tour />
    </div>
    </>
  );
}
