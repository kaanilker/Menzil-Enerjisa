import { useStore } from '../../state/store';
import { fmtMin } from '../common/format';
import { LensPanel } from './LensPanel';

type Status = 'ok' | 'busy' | 'bad' | 'off';
const LABEL: Record<Status, string> = { ok: 'RAHAT', busy: 'KALABALIK', bad: 'SORUNLU', off: 'KAPALI' };

/** Sağ panel: İstasyonlar (sıralı liste) ve Yolculuk (mevcut inceleme paneli) sekmeleri. */
export function RightPanel() {
  const res = useStore((s) => s.result);
  const tab = useStore((s) => s.rightTab);
  const sel = useStore((s) => s.selStation);
  const opt = useStore((s) => s.opt);
  const set = useStore((s) => s.set);
  const added = new Set(opt.steps.filter((q) => q.kind === 'add' && q.stationId).map((q) => q.stationId as string));

  const rows = (res?.stations ?? []).filter((x) => x.stat || !x.open).map((x) => {
    const st = x.stat;
    const status: Status = !x.open ? 'off' : st && (st.violates || st.overloaded) ? 'bad' : st && st.rho >= 0.65 ? 'busy' : 'ok';
    const wait = st ? (st.overloaded ? Infinity : st.wqMin) : 0;
    return { x, st, status, wait };
  }).sort((a, b) => (a.status === 'off' ? 1 : 0) - (b.status === 'off' ? 1 : 0) || b.wait - a.wait);

  return (
    <div className="panel right-in">
      <div className="tabs-bar" role="tablist">
        <button role="tab" aria-selected={tab === 'stations'} className={'tab-btn' + (tab === 'stations' ? ' active' : '')} onClick={() => set({ rightTab: 'stations' })}>İstasyonlar</button>
        <button role="tab" aria-selected={tab === 'journey'} className={'tab-btn' + (tab === 'journey' ? ' active' : '')} onClick={() => set({ rightTab: 'journey' })}>Yolculuk</button>
      </div>
      {tab === 'journey' ? <div className="tab-content active"><LensPanel /></div> : (
        <div className="tab-content active" role="tabpanel">
          {!res && <p className="muted">Hesaplanıyor…</p>}
          {rows.map(({ x, st, status, wait }) => (
            <button key={x.id} className={'station-row' + (sel === x.id ? ' selected' : '')} onClick={() => set({ selStation: sel === x.id ? null : x.id })}>
              <span className={'st-ring ' + status}>{status === 'off' ? '×' : x.devices}</span>
              <span className="st-info">
                <span className="st-name">{x.name.replace(' (Hatay)', '')}{added.has(x.id) ? <span className="tag-new">yeni</span> : null}</span>
                <span className="st-meta">{status === 'off' ? 'Hizmet dışı' : `Doluluk %${Math.min(100, Math.round((st?.rho ?? 0) * 100))} · ${wait === Infinity ? 'çok uzun' : fmtMin(wait)}`}</span>
              </span>
              <span className={'st-status st-' + status}>{LABEL[status]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
