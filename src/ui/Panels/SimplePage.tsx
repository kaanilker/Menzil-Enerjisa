import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Info, X, Zap } from 'lucide-react';
import { useStore } from '../../state/store';
import { MapView } from '../Map/MapView';
import { Theory } from './Theory';
import { fmtMin } from '../common/format';

const CHOICES = [
  { id: 'normal', t: 'Sıradan gün' },
  { id: 'holiday', t: 'Bayram' },
  { id: 'winter', t: 'Soğuk kış' },
];

function pct(x: number): string {
  const v = x * 100;
  return v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v));
}

/** Ekrana girince bir kez 'in' sınıfı ekler (hareket yalnızca görünürken çalışsın). */
function useReveal() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('in'); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { el.classList.add('in'); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return ref;
}

/** Sayıya 400 ms'lik yumuşak geçiş. */
function CountUp({ value, fmt }: { value: number; fmt: (v: number) => string }) {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const reduce = useStore.getState().reduceMotion;
    if (reduce) { setV(value); from.current = value; return; }
    const a = from.current, t0 = performance.now(); let raf = 0;
    const tick = (n: number) => { const k = Math.min(1, (n - t0) / 400); setV(a + (value - a) * k); if (k < 1) raf = requestAnimationFrame(tick); else from.current = value; };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmt(v)}</>;
}

const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function Sec({ id, cls = '', children }: { id?: string; cls?: string; children: React.ReactNode }) {
  const r = useReveal();
  return <section id={id} ref={r} className={`sec reveal ${cls}`}><div className="wrap">{children}</div></section>;
}

export function SimplePage() {
  const res = useStore((s) => s.result);
  const presetId = useStore((s) => s.presetId);
  const opt = useStore((s) => s.opt);
  const applyPreset = useStore((s) => s.applyPreset);
  const set = useStore((s) => s.set);
  const page = useStore((s) => s.page);
  const goPage = (id: 'home' | 'how' | 'about') => { window.scrollTo(0, 0); set({ page: id }); };
  const { runOptimize, cancelOpt, resetStations } = useStore.getState();

  let answer = 'Hesaplanıyor…';
  if (res) {
    const k = res.kpi;
    const hard = k.critical != null ? res.stations.find((s) => s.idx === k.critical!.id)?.name.replace(' (Hatay)', '') : null;
    if (k.mki < 0.02 && k.g1ok && k.g2ok) answer = 'Neredeyse herkes yolculuğunu rahatça yapabiliyor.';
    else if (!k.g1ok) answer = 'Bazı şehirlere şarj edilerek gidilemiyor.';
    else if (k.overloadedStations > 0) answer = `${k.overloadedStations} istasyonda talep kapasiteyi aşıyor; sıralar uzayıp gidiyor. Her 100 sürücüden yaklaşık ${pct(k.mki)}’i şarj yüzünden yolda sorun yaşıyor.` + (hard ? ` En çok zorlanan yer: ${hard}.` : '');
    else answer = `Her 100 sürücüden yaklaşık ${pct(k.mki)}’i şarj yüzünden yolda sorun yaşıyor.` + (hard ? ` En çok zorlanan yer: ${hard}.` : '');
  }
  const added = opt.steps.filter((s) => s.kind === 'add').length;
  const newIds = new Set(opt.steps.filter((q) => q.kind === 'add' && q.stationId).map((q) => q.stationId as string));
  const done = opt.before && !opt.running && res;
  const checks = res ? [
    { t: 'Her şehre gidilebiliyor mu?', d: 'Sürücü, bataryası bitmeden her şehre varabiliyor mu?', ok: res.kpi.g1ok as boolean | null, yes: 'Evet, her yere varılıyor', no: 'Bazı yerlere varılamıyor' },
    { t: 'Şarj sırası kısa mı?', d: 'İstasyonlarda beklenen süre makul sınırın altında mı?', ok: res.kpi.g2ok as boolean | null, yes: 'Evet, sıralar kısa', no: 'Bazı istasyonlarda uzun sıra var' },
    { t: 'Biri bozulursa ne olur?', d: 'Bir istasyon kapansa bile yollar açık kalıyor mu?', ok: res.kpi.g3ok as boolean | null, yes: 'Yollar açık kalıyor', no: 'Bazı sürücüler yolda kalır' },
  ] : [];
  const open = res ? res.stations.filter((x) => x.open) : [];
  const devs = open.reduce((n, x) => n + x.devices, 0);
  const pctNum = (x: number) => (x * 100).toFixed(x * 100 < 10 ? 1 : 0).replace('.', ',');

  return (
    <main className="page">
      {page === 'home' && <>
      <section className="ws-intro" aria-label="MENZİL ne işe yarar">
        <h1>Şarj ağınız en kalabalık günde yeter mi?</h1>
        <p>MENZİL, Marmara koridorundaki elektrikli araç şarj ağının Bayram, soğuk kış ya da 2030 gibi yoğun günlerde yetip yetmediğini gösterir ve yeni istasyonun nereye kurulması gerektiğini önerir.</p>
        <p className="ws-for"><b>Kimin için:</b> şarj ağı işletmecileri (nereye kaç istasyon), yol ve bölge planlayıcıları (yoğun dönem hazırlığı) ve filo işletmeleri (şarj ağı güzergâhlarına yeter mi). Bireysel sürücü rota uygulaması değildir.</p>
      </section>
      <div className="ws">
        <div className="ws-toolbar">
          <div className="ws-chips" role="group" aria-label="Senaryo seçimi">
            {CHOICES.map((c) => <button key={c.id} className={`ws-chip${presetId === c.id ? ' active' : ''}`} disabled={opt.running} onClick={() => { if (!opt.running) { resetStations(); applyPreset(c.id); } }}>{c.t}</button>)}
          </div>
          <span className="ws-sample"><Info size={14} strokeWidth={1.75} aria-hidden /> Veriler örnek amaçlıdır</span>
        </div>
        <section className="ws-wrap" aria-label="Canlı ağ benzetimi">
          <div className="ws-mock">
            <div className="ws-left">
              <p className={`ws-verdict${res ? '' : ' loading'}`} key={answer} aria-live="polite">{opt.running ? 'En uygun yeni istasyon yerleri hesaplanıyor…' : answer}</p>
              {res && (
                <div className="ws-nums">
                  <div className="ws-stat"><span className={`ws-val ${res.kpi.mki >= 0.1 ? 'warn' : 'ok'}`}><CountUp value={res.kpi.mki * 100} fmt={(v) => '%' + v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} /></span><span className="ws-cap">sorun yaşayan sürücü</span></div>
                  <div className="ws-stat"><span className={`ws-val ${res.kpi.meanWait >= 12 ? 'warn' : ''}`}><CountUp value={res.kpi.meanWait} fmt={(v) => fmtMin(v)} /></span><span className="ws-cap">{res.kpi.overloadedStations > 0 ? `ortalama sıra bekleme · ${res.kpi.overloadedStations} istasyon kapasitesini aşıyor (sonsuz sıra, ortalamaya dahil değil)` : 'ortalama sıra bekleme'}</span></div>
                  <div className="ws-stat"><span className="ws-val">{open.length} / {devs}</span><span className="ws-cap">açık istasyon / cihaz</span></div>
                </div>
              )}
              <div className="ws-action">
                {!opt.running
                  ? <button className="ws-primary" onClick={runOptimize}>İstasyon ekle <ArrowRight size={15} strokeWidth={1.75} aria-hidden /></button>
                  : <button className="ws-primary" onClick={cancelOpt}>Aranıyor… (durdur)</button>}
                {done && (
                  <div className="ws-after" aria-live="polite">
                    <div className="ws-after-h">Önce %{pct(opt.before!.kpi.mki)} → Sonra %{pct(res!.kpi.mki)}</div>
                    <div className="ws-after-d">{added > 0 ? `+${added} istasyon (haritada “yeni” yazanlar)` : 'Eklemeye değer yeni bir istasyon bulunamadı'}</div>
                    <button className="ws-link" onClick={resetStations}>İlk haline dön</button>
                  </div>
                )}
              </div>
            </div>
            <div className="ws-right">
              <div className="ws-map"><MapView calm /></div>
              <div className="ws-mapbar">
                <div className="ws-legend">
                  <span><i className="d g" />rahat</span>
                  <span><i className="d o" />kalabalık</span>
                  <span><i className="d x" />kapalı</span>
                  <span><i className="d b" />akan araçlar</span>
                </div>
                <span className="ws-note">Marmara koridoru</span>
              </div>
            </div>
          </div>
        </section>
        <section className="ws-lower" aria-label="Ağ testleri ve istasyon listesi">
          <div>
            <h2 className="ws-title">Ağ üç testi geçiyor mu?</h2>
            <div className="ws-tests">
              {checks.map((c) => (
                <div key={c.t} className="ws-test">
                  <p className="ws-q">{c.t}</p>
                  {c.ok == null ? <span className="ws-badge">Hesaplanıyor…</span> : <span className={`ws-badge ${c.ok ? 'ok' : 'warn'}`}>{c.ok ? <Check size={13} strokeWidth={2} aria-hidden /> : <X size={13} strokeWidth={2} aria-hidden />}{c.ok ? c.yes : c.no}</span>}
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="ws-title">İstasyonlar tek tek</h2>
            <div className="ws-tcard">
              <table>
                <thead><tr><th>İstasyon</th><th>Cihaz</th><th>Doluluk</th><th>Ortalama bekleme</th></tr></thead>
                <tbody>
                  {res && [...res.stations].filter((x) => x.stat).sort((a, b) => b.stat!.wqMin - a.stat!.wqMin).slice(0, 8).map((x) => {
                    const occ = Math.min(100, Math.round(x.stat!.rho * 100));
                    const bad = x.stat!.violates || x.stat!.overloaded;
                    const isNew = newIds.has(x.id);
                    return (
                      <tr key={x.id}>
                        <td><span className="ws-st"><Zap size={14} strokeWidth={1.75} color={!x.open ? '#6b7280' : isNew ? '#2563eb' : '#16a34a'} aria-hidden />{x.name.replace(' (Hatay)', '')}{!x.open && <span className="ws-closed">(kapalı)</span>}{isNew && <span className="ws-new">yeni</span>}</span></td>
                        <td>{x.devices}</td>
                        <td><span className="ws-occ"><span className="ws-bar"><span className={occ >= 75 ? 'high' : ''} style={{ width: `${occ}%` }} /></span>%{occ}</span></td>
                        <td className={bad ? 'ws-warnt' : ''}>{x.stat!.overloaded ? 'çok uzun' : fmtMin(x.stat!.wqMin)}{bad && !x.stat!.overloaded ? ' · çok uzun' : ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <Sec cls="more-sec">
        <div className="more">
          <button className="nbtn" onClick={() => goPage('how')}>Nasıl çalışır? →</button>
          <button className="nbtn" onClick={() => goPage('about')}>Kimin işine yarar? →</button>
        </div>
      </Sec>
      </>}
      {page === 'how' && <>
      <section className="hero wrap page-head"><h1>Nasıl çalışır?</h1></section>
      <Sec id="sorun" cls="band">
        <h2>Bugün yeterli görünen ağ, en kalabalık günde yetmeyebilir.</h2>
        <p className="lead2">Bayramda yollar dolar, soğukta menzil kısalır. İstasyon yeri bu günler hesaba katılmadan seçilirse sürücü sırada ya da yolda kalır.</p>
        <div className="feats">
          <div className="feat"><h3>Sıradan gün</h3><p>Her şey olağan akışında. Ağın temel durumu.</p></div>
          <div className="feat"><h3>Bayram</h3><p>Yollar 3,5 kat kalabalık. <small>Model varsayımı</small></p></div>
          <div className="feat"><h3>Soğuk kış</h3><p>Soğukta tüketim %30 artar, menzil kısalır. <small>Model varsayımı</small></p></div>
        </div>
      </Sec>

      <Sec id="nasil" cls="how">
        <h2>Üç adımda öneri.</h2>
        <div className="feats">
          <div className="feat"><span className="num">1</span><h3>Yol ağı ve talep</h3><p>{res ? res.net.nodes.filter((n) => n.pop > 0).length : 11} şehirdeki istasyonlar ve aralarındaki ana yollar tanımlı. Şehirler arasında her gün binlerce elektrikli araç yola çıkıyor.</p></div>
          <div className="feat"><span className="num">2</span><h3>Sıralar ve denge</h3><p>Herkes aynı istasyonu seçince sıra uzar. Sürücüler boş olanı seçince denge kurulur; sonucu bu denge belirler. Talep kapasiteyi aşıyorsa denge kurulamaz ve ağ “doygun” sayılır.</p></div>
          <div className="feat"><span className="num">3</span><h3>En iyi yer önerisi</h3><p>Ağa tek tek istasyon denenir, sorunu en çok azaltan yer tutulur. “İstasyon ekle” bunu yapar.</p></div>
        </div>
      </Sec>

      <Sec id="dayanak" cls="band">
        <h2>Model neye dayanıyor?</h2>
        <p className="lead2">Kuyruk hesabı (Erlang), sürücülerin boş istasyonu seçtiği denge ve “bir istasyon kapanırsa” testi. “Sorun yaşayan sürücü”, şehre varamayan sürücülerle, bekleme sınırını aşan istasyonlarda sınırdan uzun beklemesi beklenen sürücülerin toplam içindeki payıdır (olasılık ağırlıklı). Bir istasyonda talep kapasiteyi aşarsa orada sıra sınırsız uzar; bu durum ortalamaya katılmaz, ayrıca uyarı olarak gösterilir. Bu demodaki talep ve ağ verisi örnek amaçlıdır; gerçek veriyle ayarlama sıradaki adımdır.</p>
      </Sec>

      </>}
      {page === 'about' && <>
      <section className="hero wrap page-head"><h1>Proje ve yol haritası</h1></section>
      <Sec id="teori" cls="band theory">
        <h2>Kuramsal altyapı</h2>
        <p className="lead2">MENZİL altı bileşenden oluşur. Her biri ayrı testlerle sınanır (npm test) ve sonuç, adımların birleşiminden çıkar.</p>
        <Theory />
      </Sec>

      <Sec id="kimin" cls="who">
        <h2>Kimin işine yarar?</h2>
        <div className="feats">
          <div className="feat"><h3>Şarj ağı işletmecisi</h3><p>Kaç yeni istasyon ve hangi noktada kurulacağına karar verirken.</p></div>
          <div className="feat"><h3>Yol ve bölge planlayıcısı</h3><p>Bayram ve kış gibi yoğun dönemlere hazırlanırken.</p></div>
          <div className="feat"><h3>Filo işletmesi</h3><p>Mevcut şarj ağının kendi güzergâhlarına ve yoğun günlere yetip yetmediğini görürken.</p></div>
        </div>
        <p className="note">İş modeli hipotezi: koridor başına analiz raporu veya yıllık lisans (doğrulanmadı).</p>
      </Sec>

      <Sec id="yol" cls="road">
        <h2>Sırada ne var?</h2>
        <div className="steps">
          <div><span className="num">1</span><p>Gerçek istasyon ve trafik verisiyle ayarlama</p></div>
          <div><span className="num">2</span><p>Tek koridorda pilot</p></div>
          <div><span className="num">3</span><p>Karar için rapor çıktısı</p></div>
        </div>
        <div className="hero-btns"><button className="nbtn blue" onClick={() => goPage('home')}>Denemeye geri dön</button></div>
        <p className="note">Bu bir demodur; sayılar model varsayımlarına dayanır.</p>
      </Sec>
      </>}
    </main>
  );
}
