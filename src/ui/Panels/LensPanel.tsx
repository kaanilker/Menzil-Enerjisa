import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../../state/store';
import { EnergyGraphView } from '../EnergyGraphView/EnergyGraphView';
import { fmtMin } from '../common/format';

export function LensPanel() {
  const res = useStore((s) => s.result);
  const selO = useStore((s) => s.selO);
  const selD = useStore((s) => s.selD);
  const set = useStore((s) => s.set);
  if (!res) return <div className="lens"><h3>Bir yolculuğu incele</h3><p className="muted">Hesaplanıyor…</p></div>;
  const nodes = res.net.nodes;
  const cities = res.net.odCities;
  const routes = selO != null && selD != null ? res.routes.filter((r) => r.o === selO && r.d === selD).sort((a, b) => b.flow - a.flow) : [];
  const od = res.ods.find((o) => o.o === selO && o.d === selD);
  const r = routes[0];

  return (
    <div className="lens">
      <h3>Bir yolculuğu incele</h3>
      <div className="od-pick">
        <select value={selO ?? ''} onChange={(e) => set({ selO: e.target.value === '' ? null : Number(e.target.value), ringCity: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Çıkış şehri">
          <option value="">Nereden…</option>
          {cities.map((c) => <option key={c} value={c}>{nodes[c].name}</option>)}
        </select>
        <span>→</span>
        <select value={selD ?? ''} onChange={(e) => set({ selD: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Varış şehri">
          <option value="">Nereye…</option>
          {cities.filter((c) => c !== selO).map((c) => <option key={c} value={c}>{nodes[c].name}</option>)}
        </select>
      </div>
      <p className="muted small">Haritada iki şehre art arda tıklayarak da seçebilirsiniz.</p>

      {selO == null || selD == null ? <div className="empty">İki şehir seçin; şarj planı, batarya durumu ve yolculuk süresi burada görünür.</div>
        : !od ? <div className="empty">Bu iki şehir arasında yolculuk yok.</div>
        : !r ? <div className="alert bad">Bu yolculuk <b>yapılamıyor</b>: yolda yeterli şarj istasyonu yok, batarya yedek payın altına düşüyor. Haritadaki kırmızı noktalar araçların kalacağı yerleri gösterir.</div>
        : (
          <>
            <div className="sect-t">Şarj planı {routes.length > 1 && <small>· en çok kullanılan rota (%{Math.round(r.share * 100)})</small>}</div>
            <EnergyGraphView res={res} route={r} />
            <div className="sect-t">Batarya yol boyunca (%)</div>
            <div className="chart-s">
              <ResponsiveContainer width="100%" height={130}>
                <LineChart data={r.profile} margin={{ top: 6, right: 10, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke="rgba(0,0,0,.08)" />
                  <XAxis type="number" dataKey="km" tick={{ fontSize: 9, fill: '#6b6b66' }} tickFormatter={(v) => Math.round(v) + ''} domain={[0, 'dataMax']} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#6b6b66' }} />
                  <Tooltip contentStyle={{ background: '#fff', border: '1px solid #d9d9d4', fontSize: 11 }} formatter={(v) => [`%${Math.round(Number(v))}`, 'Batarya']} labelFormatter={(l) => `${Math.round(Number(l))} km`} />
                  <ReferenceLine y={res.params.reserve} stroke="#c62828" strokeDasharray="5 4" />
                  <Line type="linear" dataKey="pct" stroke="#b26a00" strokeWidth={2.2} dot={false} isAnimationActive={false} />
                  {r.stops.map((s, i) => { const p = r.profile.find((q) => q.at === s.station && q.pct === s.toPct); return p ? <ReferenceDot key={i} x={p.km} y={p.pct} r={4} fill="#1f5fbf" stroke="none" /> : null; })}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="sect-t">Yolculuk süresi <small>· toplam {fmtMin(r.totalMin)}</small></div>
            <div className="stack" aria-label="Yolculuk süresi">
              {[['Sürüş', r.driveMin, '#1f5fbf'], ['Şarj', r.chargeMin, '#1f5fbf'], ['Bekleme', r.waitMin, '#b26a00']].map(([n, v, c]) => (
                <div key={n as string} style={{ flex: Math.max(0.0001, v as number), background: c as string }} title={`${n}: ${fmtMin(v as number)}`}>
                  {(v as number) > r.totalMin * 0.09 && <span>{n} {fmtMin(v as number)}</span>}
                </div>
              ))}
            </div>
            <div className="summary">
              {r.stops.length === 0 ? <>Şarj için durmaya gerek yok; {Math.round(r.distKm)} km yol, toplam <b>{fmtMin(r.totalMin)}</b>.</> : (
                <>
                  {r.stops.map((s, i) => (
                    <span key={i}><b>{nodes[s.station].name}</b> istasyonunda şarj %{s.fromPct} → %{s.toPct}, sırada {Math.round(s.waitMin)} dk bekleme{i < r.stops.length - 1 ? '; ' : ', '}</span>
                  ))}
                  toplam <b>{fmtMin(r.totalMin)}</b>.
                </>
              )}
            </div>
          </>
        )}
    </div>
  );
}
