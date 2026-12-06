import { useStore } from '../../state/store';
import { ModeSwitch } from '../SiteNav';
import { PresetCards, ToolbarActions } from './Toolbar';

/** Ayrıntılı görünümün üst çubuğu: marka, senaryo hapları, eylemler, görünüm anahtarı. */
export function AdvTopbar() {
  const set = useStore((s) => s.set);
  return (
    <header className="topbar">
      <button className="brand" onClick={() => { window.scrollTo(0, 0); set({ advanced: false, page: 'home' }); }} aria-label="MENZİL ana sayfa">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.5" stroke="#111827" strokeWidth="1.75" /><path d="M12 2.5A9.5 9.5 0 0 0 12 21.5Z" fill="#111827" /></svg>
        <span className="brand-name">MENZİL</span>
        <span className="demo-pill">Örnek veri</span>
      </button>
      <PresetCards />
      <div className="top-actions">
        <ToolbarActions />
        <ModeSwitch />
      </div>
    </header>
  );
}
