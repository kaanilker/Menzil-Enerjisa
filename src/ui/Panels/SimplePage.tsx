import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../state/store';
import { MapView } from '../Map/MapView';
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
    if (k.mki < 0.02 && k.g1ok) answer = 'Neredeyse herkes yolculuğunu rahatça yapabiliyor.';
    else if (!k.g1ok) answer = 'Bazı şehirlere şarj edilerek gidilemiyor.';
    else answer = `Her 100 sürücüden yaklaşık ${pct(k.mki)}’i şarj yüzünden yolda sorun yaşıyor.` + (hard ? ` En çok zorlanan yer: ${hard}.` : '');
  }
  const added = opt.steps.filter((s) => s.kind === 'add').length;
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
      <section className="hero wrap hero2">
        <span className="pill">Şarj ağı planlama aracı</span>
        <h1>Yeni şarj istasyonu nereye kurulmalı? Kurmadan önce görün.</h1>
        <p>MENZİL, şehirler arası yollarda sürücülerin nerede sırada bekleyeceğini ve nerede yolda kalacağını hesaplar; yeni istasyonun en çok işe yarayacağı yeri önerir.</p>
        <div className="hero-btns">
          <button className="nbtn blue" onClick={() => go('demo')}>Canlı denemeye geç</button>
          <button className="nbtn" onClick={() => { window.scrollTo(0, 0); set({ advanced: true }); }}>Modeli incele</button>
        </div>
      </section>

      <Sec id="demo" cls="demo">
        <h2>Kendiniz deneyin.</h2>
        <div className="mock">
          <div className="choices" role="group" aria-label="Durum seç">
            {CHOICES.map((c) => <button key={c.id} className={presetId === c.id ? 'on' : ''} onClick={() => { if (!opt.running) { resetStations(); applyPreset(c.id); } }}>{c.t}</button>)}
          </div>
          <p className="answer" key={answer} aria-live="polite">{answer}</p>
          {res && (
            <div className="bignums">
              <div><b><CountUp value={res.kpi.mki * 100} fmt={(v) => v.toFixed(v < 10 ? 1 : 0).replace('.', ',') + '%'} /></b><span>sorun yaşayan sürücü</span></div>
              <div><b><CountUp value={res.kpi.meanWait} fmt={(v) => fmtMin(v)} /></b><span>ortalama sıra bekleme</span></div>
              <div><b>{open.length} / {devs}</b><span>açık istasyon / şarj cihazı</span></div>
            </div>
          )}
          <div className="mapbox"><MapView calm /></div>
          <div className="mock-foot">
            <p className="legend-line"><i className="d g" /> rahat <i className="d o" /> kalabalık <i className="d b" /> akan araçlar</p>
            {!opt.running
              ? <button className="nbtn blue" onClick={runOptimize}>İstasyon ekle</button>
              : <button className="nbtn" onClick={cancelOpt}>Aranıyor… (durdur)</button>}
          </div>
          {done && (
            <div className="after2">
              <b>Önce %{pct(opt.before!.kpi.mki)} → Sonra %{pct(res!.kpi.mki)}</b>
              <span>{added > 0 ? `+${added} istasyon (haritada “yeni” yazanlar)` : 'Eklemeye değer yeni bir istasyon bulunamadı'}</span>
              <button className="link" onClick={resetStations}>İlk haline dön</button>
            </div>
          )}
        </div>
      </Sec>

      <Sec id="kontrol" cls="checks band">
        <h2>Ağ üç testi geçiyor mu?</h2>
        <div className="feats">
          {checks.map((c) => (
            <div key={c.t} className="feat">
              <h3>{c.t}</h3>
              <p>{c.d}</p>
              {c.ok == null ? <b className="w">Hesaplanıyor…</b> : <b className={c.ok ? 'y' : 'n'}>{c.ok ? c.yes : c.no}</b>}
            </div>
          ))}
        </div>
        {res && (
          <div className="tdet in2">
            <h3 className="tt">İstasyonlar tek tek</h3>
            <div className="tcard">
              <table>
                <thead><tr><th>İstasyon</th><th>Cihaz</th><th>Doluluk</th><th>Ortalama bekleme</th></tr></thead>
                <tbody>
                  {[...res.stations].filter((x) => x.stat).sort((a, b) => b.stat!.wqMin - a.stat!.wqMin).map((x) => (
                    <tr key={x.id}>
                      <td>{x.name.replace(' (Hatay)', '')}{!x.open && <em> (kapalı)</em>}</td>
                      <td>{x.devices}</td>
                      <td>%{Math.min(100, Math.round(x.stat!.rho * 100))}</td>
                      <td><b className={x.stat!.violates || x.stat!.overloaded ? 'n' : 'y'}>{x.stat!.overloaded ? 'çok uzun' : fmtMin(x.stat!.wqMin)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Sec>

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
          <div className="feat"><span className="num">2</span><h3>Sıralar ve denge</h3><p>Herkes aynı istasyonu seçince sıra uzar. Sürücüler boş olanı seçince denge kurulur; sonucu bu denge belirler.</p></div>
          <div className="feat"><span className="num">3</span><h3>En iyi yer önerisi</h3><p>Ağa tek tek istasyon denenir, sorunu en çok azaltan yer tutulur. “İstasyon ekle” bunu yapar.</p></div>
        </div>
      </Sec>

      <Sec id="dayanak" cls="band">
        <h2>Model neye dayanıyor?</h2>
        <p className="lead2">Kuyruk hesabı (Erlang), sürücülerin boş istasyonu seçtiği denge ve “bir istasyon kapanırsa” testi. “Sorun yaşayan sürücü”, şehre varamayan ya da bekleme sınırını aşan bir istasyondan geçen sürücülerin payıdır. Bu demodaki talep ve ağ verisi örnek amaçlıdır; gerçek veriyle ayarlama sıradaki adımdır.</p>
      </Sec>

      </>}
      {page === 'about' && <>
      <section className="hero wrap page-head"><h1>Proje ve yol haritası</h1></section>
      <Sec id="kimin" cls="who">
        <h2>Kimin işine yarar?</h2>
        <div className="feats">
          <div className="feat"><h3>Şarj ağı işletmecisi</h3><p>Bütçeyle kaç istasyon ve hangi şehirde kurulacağına karar verirken.</p></div>
          <div className="feat"><h3>Yol ve bölge planlayıcısı</h3><p>Bayram ve kış gibi yoğun dönemlere hazırlanırken.</p></div>
          <div className="feat"><h3>Filo işletmesi</h3><p>Araçlarının hangi güzergâhta nerede şarj edeceğini planlarken.</p></div>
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
