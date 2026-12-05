import { useStore } from '../state/store';

const PAGES: ['home' | 'how' | 'about', string][] = [['home', 'Ana sayfa'], ['how', 'Nasıl çalışır'], ['about', 'Proje']];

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
        <button className="logo" onClick={() => { window.scrollTo(0, 0); set({ advanced: false, page: 'home' }); }}><i /> MENZİL</button>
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
