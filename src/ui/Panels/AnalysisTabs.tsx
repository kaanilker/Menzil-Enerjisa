import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Play, Square } from 'lucide-react';
import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { queueStats } from '../../model/erlang';
import { useStore, type TabId } from '../../state/store';
import { fmtMin } from '../common/format';

const TABS: { id: TabId; t: string }[] = [
  { id: 'queue', t: 'İstasyon sıraları' },
  { id: 'equilibrium', t: 'Sürücülerin tercihi' },
  { id: 'opt', t: 'Ağı iyileştirme' },
  { id: 'n1', t: 'Bir istasyon kapanırsa' },
  { id: 'formulas', t: 'Formüller (ileri düzey)' },
];

const axis = { fontSize: 10, fill: '#6b6b66' };
const tip = { contentStyle: { background: '#fff', border: '1px solid #d9d9d4', fontSize: 11 } };

export function AnalysisTabs() {
  const tab = useStore((s) => s.tab);
  const set = useStore((s) => s.set);
  return (
    <div className="tabs">
      <div className="tabbar" role="tablist">
        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => set({ tab: t.id })}>{t.t}</button>)}
      </div>
      <div className="tabbody">
        {tab === 'queue' && <QueueTab />}
        {tab === 'equilibrium' && <EquilibriumTab />}
        {tab === 'opt' && <OptTab />}
        {tab === 'n1' && <N1Tab />}
        {tab === 'formulas' && <FormulasTab />}
      </div>
    </div>
  );
}

function QueueTab() {
  const res = useStore((s) => s.result);
  const selStation = useStore((s) => s.selStation);
  const set = useStore((s) => s.set);
  const rows = useMemo(() => (res?.stations ?? []).filter((s) => s.open && s.stat).map((s) => ({ ...s.stat!, name: s.name.replace(' (Hatay)', ''), id: s.id })), [res]);
  const chosen = rows.find((r) => r.id === selStation) ?? [...rows].sort((a, b) => b.lambda - a.lambda)[0];
  const curve = useMemo(() => {
    if (!chosen || chosen.lambda <= 0 || chosen.mu <= 0 || !res) return [];
    return Array.from({ length: 20 }, (_, i) => { const c = i + 1; const q = queueStats(c, chosen.lambda, chosen.mu, res.params.maxWait); return { c, w: q.overloaded ? null : Math.round(q.wqMin * 10) / 10, p: q.overloaded ? 100 : Math.round(q.pExceed * 1000) / 10 }; });
  }, [chosen, res]);
  if (!res) return null;
  const T = res.params.maxWait;
  return (
    <div className="grid3">
      <div className="tbl-wrap">
        <table className="tbl mono">
          <thead><tr><th>İstasyon</th><th>Cihaz</th><th>Gelen araç/sa</th><th>Doluluk</th><th>Bekleme (dk)</th><th>Sınırı aşma</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={(r.id === chosen?.id ? 'sel ' : '') + (r.overloaded ? 'over' : r.violates ? 'warn' : '')} onClick={() => set({ selStation: r.id })}>
                <td>{r.name}</td><td>{r.devices}</td><td>{r.lambda.toFixed(1)}</td><td>{r.rho.toFixed(2)}</td>
                <td>{r.overloaded ? 'çok uzun' : r.wqMin.toFixed(1)}</td><td>{(r.pExceed * 100).toFixed(0)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="chart-b">
        <div className="chart-t">Cihazların doluluğu (1’i geçerse sıra hiç bitmez)</div>
        <ResponsiveContainer width="100%" height="88%">
          <BarChart data={rows} margin={{ left: -15, right: 8, top: 4 }}>
            <CartesianGrid stroke="rgba(0,0,0,.08)" vertical={false} />
            <XAxis dataKey="name" tick={{ ...axis, fontSize: 8 }} interval={0} angle={-35} textAnchor="end" height={48} />
            <YAxis tick={axis} domain={[0, 'auto']} />
            <Tooltip {...tip} formatter={(v) => Number(v).toFixed(2)} />
            <ReferenceLine y={1} stroke="#c62828" strokeDasharray="4 3" />
            <Bar dataKey="rho" isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.id} fill={r.overloaded ? '#c62828' : r.violates ? '#b26a00' : '#1f5fbf'} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-b">
        <div className="chart-t">{chosen ? `${chosen.name}: cihaz sayısı arttıkça bekleme` : 'Tablodan bir istasyon seçin'}</div>
        {curve.length > 0 ? (
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={curve} margin={{ left: -15, right: 8, top: 4 }}>
              <CartesianGrid stroke="rgba(0,0,0,.08)" />
              <XAxis dataKey="c" tick={axis} label={{ value: 'cihaz sayısı', fill: '#6b6b66', fontSize: 10, position: 'insideBottomRight', offset: -2 }} />
              <YAxis tick={axis} />
              <Tooltip {...tip} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <ReferenceLine y={T} stroke="#c62828" strokeDasharray="4 3" label={{ value: 'sınır', fill: '#c62828', fontSize: 10 }} />
              <Line dataKey="w" name="Ortalama bekleme (dk)" stroke="#b26a00" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} connectNulls={false} />
              <Line dataKey="p" name="Sınırı aşma ihtimali (%)" stroke="#1f5fbf" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <div className="empty">Bu istasyondan geçen akış yok.</div>}
      </div>
    </div>
  );
}

function EquilibriumTab() {
  const res = useStore((s) => s.result);
  if (!res) return null;
  const data = res.convergence.map((v, i) => ({ k: i + 1, v: Math.round(v * 10) / 10 }));
  return (
    <div className="chart-full">
      <div className="chart-t">
        Sürücüler kalabalık istasyonlardan kaçıp başka yollara yöneliyor; bu hesap her turda tekrarlanır. Grafik, bekleme sürelerinin her turda ne kadar değiştiğini (dk) gösterir; 0’a inmesi “denge bulundu” demektir. ·{' '}
        <b className={res.converged ? 'okc' : 'warnc'}>{res.converged ? `denge bulundu (${res.iterations} tur, rota maliyet açığı %${(res.gap * 100).toFixed(2)})` : res.saturated ? `ağ doygun: talep bazı istasyonların kapasitesini aşıyor; bu durumda denge tanımsızdır, bekleme sonsuza gider` : `${res.iterations} turda tam denge bulunamadı (rota maliyet açığı %${(res.gap * 100).toFixed(1)}); sonuç yaklaşıktır`}</b>
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <LineChart data={data} margin={{ left: -10, right: 16, top: 6 }}>
          <CartesianGrid stroke="rgba(0,0,0,.08)" />
          <XAxis dataKey="k" tick={axis} label={{ value: 'tur', fill: '#6b6b66', fontSize: 10, position: 'insideBottomRight', offset: -2 }} />
          <YAxis tick={axis} scale="sqrt" domain={[0, 'auto']} />
          <Tooltip {...tip} formatter={(v) => [`${v} dk`, 'En büyük değişim']} />
          <ReferenceLine y={0.5} stroke="#2e7d32" strokeDasharray="4 3" label={{ value: 'yeterince yakın', fill: '#2e7d32', fontSize: 10 }} />
          <Line dataKey="v" stroke="#1f5fbf" strokeWidth={2.2} dot={{ r: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function OptTab() {
  const res = useStore((s) => s.result);
  const opt = useStore((s) => s.opt);
  const k = useStore((s) => s.params.budgetK);
  const { runOptimize, cancelOpt, setOptCompare, resetStations } = useStore.getState();
  const hist = opt.history.map((j, i) => ({ i, J: Math.round(j) }));
  return (
    <div className="grid3 opt">
      <div className="opt-ctl">
        <div className="btnrow">
          {!opt.running ? <button className="btn primary" onClick={runOptimize}><Play size={15} /> Ağı iyileştir (en çok {k} istasyon)</button>
            : <button className="btn danger" onClick={cancelOpt}><Square size={15} /> İptal</button>}
          <button className="btn" onClick={resetStations} disabled={opt.running}>Mevcut duruma dön</button>
        </div>
        <div className="progress"><i style={{ width: `${Math.round(opt.progress * 100)}%` }} /></div>
        <div className="muted small">{opt.running ? opt.msg : opt.msg || 'Yeni istasyonları en çok işe yarayacak yerlere tek tek ekler ve bekleme sınırı için gereken cihaz sayısını ayarlar.'}</div>
        {k === 0 && <div className="alert">Eklenecek istasyon sayısı 0 seçili: ağ değişmez.</div>}
        {opt.error && <div className="alert bad">{opt.error}</div>}
        {opt.before && opt.steps.some((s) => s.kind === 'add') && (
          <label className="chk"><input type="checkbox" checked={opt.compare} onChange={(e) => setOptCompare(e.target.checked)} /> Önce / sonra karşılaştır (haritada kaydırıcı çıkar)</label>
        )}
        {opt.before && res && (
          <div className="ba mono">
            <div>Sorun yaşayan sürücü % <b>{(opt.before.kpi.mki * 100).toFixed(1)}</b> → <b className="okc">{(res.kpi.mki * 100).toFixed(1)}</b></div>
            <div>Ortalama bekleme <b>{fmtMin(opt.before.kpi.meanWait)}</b> → <b className="okc">{fmtMin(res.kpi.meanWait)}</b></div>
            <div>İstasyon / cihaz <b>{opt.before.kpi.stations}/{opt.before.kpi.devices}</b> → <b>{res.kpi.stations}/{res.kpi.devices}</b></div>
          </div>
        )}
      </div>
      <div className="chart-b">
        <div className="chart-t">Ağın kötülük puanı (her adımda düşer, düştükçe iyi)</div>
        {hist.length > 0 ? (
          <ResponsiveContainer width="100%" height="88%">
            <LineChart data={hist} margin={{ left: 0, right: 10, top: 6 }}>
              <CartesianGrid stroke="rgba(0,0,0,.08)" />
              <XAxis dataKey="i" tick={axis} />
              <YAxis tick={axis} tickFormatter={(v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : v)} domain={['auto', 'auto']} />
              <Tooltip {...tip} />
              <Line type="stepAfter" dataKey="J" stroke="#2e7d32" strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : <div className="empty">Henüz optimizasyon çalıştırılmadı.</div>}
      </div>
      <div className="steps">
        <div className="chart-t">Adım geçmişi</div>
        {opt.steps.length === 0 && <div className="muted small">—</div>}
        <ol className="timeline">
          {opt.steps.map((s, i) => (
            <li key={i} className={s.kind}>
              <b>{i + 1}.</b> {s.kind === 'add' ? <>+ <span>{s.stationName}</span></> : <>cihaz sayısı ayarlandı</>}
              <span className="mono dj">puan {Math.round(s.dJ).toLocaleString('tr-TR')}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function N1Tab() {
  const res = useStore((s) => s.result);
  if (!res) return null;
  const total = res.kpi.totalFlow || 1;
  const data = res.n1.map((x) => ({ name: x.name.replace(' (Hatay)', ''), v: Math.round((x.lostFlow / total) * 1000) / 10, ods: x.lostODs }));
  return (
    <div className="chart-full">
      <div className="chart-t">
        Tek bir istasyon kapanırsa yolda kalacak sürücülerin oranı · {res.kpi.g3ok ? <b className="okc">✓ Hiçbir istasyonun kapanması sorun çıkarmaz</b> : <b className="warnc">✗ Bazı istasyonların kapanması sorun çıkarır</b>}
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <BarChart data={data} margin={{ left: -10, right: 10, top: 4 }}>
          <CartesianGrid stroke="rgba(0,0,0,.08)" vertical={false} />
          <XAxis dataKey="name" tick={{ ...axis, fontSize: 9 }} interval={0} angle={-30} textAnchor="end" height={50} />
          <YAxis tick={axis} unit="%" />
          <Tooltip {...tip} formatter={(v, _n, p) => [`%${v} (${(p as { payload: { ods: number } }).payload.ods} şehir çifti)`, 'Yolda kalan sürücü']} />
          <Bar dataKey="v" isAnimationActive={false}>{data.map((d, i) => <Cell key={i} fill={d.v > 0 ? (i === 0 ? '#c62828' : '#b26a00') : '#2e7d32'} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const F = [
  { t: 'Bir yolda harcanan batarya (hep yukarı yuvarlanır)', k: 'e(u,v)=\\left\\lceil \\frac{d(u,v)\\,c_0(1+\\kappa)/B\\cdot 100}{s} \\right\\rceil s,\\qquad (u,\\ell)\\to(v,\\ell-e)\\ \\text{eğer}\\ \\ell-e\\ge r' },
  { t: 'Aracın menzili', k: '\\text{Menzil}=\\frac{B}{c_0(1+\\kappa)}\\cdot 100\\ \\text{km}' },
  { t: 'Şarj hızı (%80’den sonra yavaşlar)', k: 'P_{\\mathrm{eff}}(\\ell)=\\begin{cases}P & \\ell<80\\\\ P\\left(1-0.7\\,\\frac{\\ell-80}{20}\\right) & 80\\le\\ell\\le100\\end{cases}\\qquad \\Delta t=\\frac{(s/100)\\,B}{P_{\\mathrm{eff}}(\\ell)}\\cdot 60' },
  { t: 'Sıra hesabı (Erlang-C)', k: 'B_0=1,\\ B_k=\\frac{aB_{k-1}}{k+aB_{k-1}};\\qquad C(c,a)=\\frac{B_c}{1-\\rho\\,(1-B_c)},\\ \\rho=\\frac{a}{c}<1,\\ a=\\frac{\\Lambda}{\\mu}' },
  { t: 'Sırada bekleme süresi', k: 'W_q=\\frac{C(c,a)}{c\\mu-\\Lambda},\\qquad P(W>t)=C(c,a)\\,e^{-(c\\mu-\\Lambda)\\,t}' },
  { t: 'İki şehir arası trafik (büyük ve yakın şehirler arasında daha çok)', k: 'F_{ij}=K\\,\\frac{P_iP_j}{d_{ij}^{2}}' },
  { t: 'Sürücülerin kalabalıktan kaçınma hesabı', k: 'W_v^{(k)}=W_v^{(k-1)}+\\frac{W_v^{\\mathrm{yeni}}-W_v^{(k-1)}}{k},\\qquad \\max_v\\left|W_v^{\\mathrm{yeni}}-W_v\\right|<0.5\\ \\text{dk}' },
  { t: 'Ağın kötülük puanı', k: 'J=M\\cdot F_{\\mathrm{uygunsuz}}+\\sum_{od} f_{od}\\,T_{od}+\\lambda_c\\sum_v c_v+M_2\\cdot\\#\\{v:\\ P(W_v>T)>\\varepsilon\\}' },
];

function FormulasTab() {
  const html = useMemo(() => F.map((f) => ({ t: f.t, h: katex.renderToString(f.k, { displayMode: true, throwOnError: false }) })), []);
  return (
    <div className="formulas">
      {html.map((f) => <div key={f.t} className="formula"><div className="chart-t">{f.t}</div><div dangerouslySetInnerHTML={{ __html: f.h }} /></div>)}
      <div className="formula lemma">
        <div className="chart-t">Neden güvenli tarafta kalıyoruz?</div>
        <p>Gerçek tüketim yüzdesi <i>x = d·c₀(1+κ)/B·100</i> iken modelde <i>e = ⌈x/s⌉·s ≥ x</i> kullanılır. Model seviyesi gerçek seviyeyi hiçbir zaman aşmaz
          (şarj hedef seviyeye ulaşır, sürüşte gerçek ≥ model). Bu yüzden modelde <i>ℓ − e ≥ r</i> sağlayan her rotada gerçek batarya da her noktada <i>≥ r</i>'dir. (Doğrulama: <span className="mono">tests/energyGraph.test.ts</span>, 1000 rastgele örnek.)</p>
        <p className="muted small">Optimizasyon: açgözlü adımlar yalnızca J'yi azaltıyorsa kabul edilir ⇒ J monoton azalan ve sınırlı (J ≥ 0) olduğundan dizi yakınsar; optimale yakınlık garanti edilmez.</p>
      </div>
    </div>
  );
}
