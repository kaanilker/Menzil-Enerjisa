import { useStore } from '../state/store';

const PAGES: ['home' | 'how' | 'about', string][] = [['home', 'Ana sayfa'], ['how', 'Nasıl çalışır'], ['about', 'Proje']];

export function ModeSwitch() {
  const advanced = useStore((s) => s.advanced);
  const set = useStore((s) => s.set);
  const pick = (adv: boolean) => { if (adv === advanced) return; window.scrollTo(0, 0); set({ advanced: adv }); };
  return (
    <div className="seg2" role="radiogroup" aria-label="Görünüm">
      <button role="radio" aria-checked={!advanced} className={!advanced ? 'on' : ''} onClick={() => pick(false)}>Basit</button>
      <button role="radio" aria-checked={advanced} className={advanced ? 'on' : ''} onClick={() => pick(true)}>Ayrıntılı</button>
    </div>
  );
}

export function SiteNav() {
  const page = useStore((s) => s.page);
  const advanced = useStore((s) => s.advanced);
  const presentation = useStore((s) => s.presentation);
  const set = useStore((s) => s.set);
  if (presentation) return null;
  const pick = (adv: boolean) => { if (adv === advanced) return; window.scrollTo(0, 0); set({ advanced: adv }); };
  return (
    <header className="site-nav">
      <div className="site-nav-in">
        <button className="logo" onClick={() => { window.scrollTo(0, 0); set({ advanced: false, page: 'home' }); }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.5" stroke="#111827" strokeWidth="1.75" /><path d="M12 2.5A9.5 9.5 0 0 0 12 21.5Z" fill="#111827" /></svg> MENZİL</button>
        {!advanced && (
          <nav className="anchors" aria-label="Sayfalar">
            {PAGES.map(([id, t]) => (
              <button key={id} className={page === id ? 'on' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => { window.scrollTo(0, 0); set({ page: id }); }}>{t}</button>
            ))}
          </nav>
        )}
        <div className="seg2" role="radiogroup" aria-label="Görünüm">
          <button role="radio" aria-checked={!advanced} className={!advanced ? 'on' : ''} onClick={() => pick(false)}>Basit</button>
          <button role="radio" aria-checked={advanced} className={advanced ? 'on' : ''} onClick={() => pick(true)}>Ayrıntılı</button>
        </div>
      </div>
    </header>
  );
}
