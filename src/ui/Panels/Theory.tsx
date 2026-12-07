import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

type Item = { n: number; t: string; p: string; k: string; note: string };

const ITEMS: Item[] = [
  { n: 1, t: 'Talep: çekim modeli', p: 'İki şehir arasındaki günlük araç akışı, nüfusların çarpımıyla artar, aradaki uzaklığın karesiyle azalır. K katsayısı tek bir referans çiftine (İstanbul–Kocaeli) göre ayarlanır.', k: 'F_{ij} = K\\,\\dfrac{P_i\\,P_j}{d_{ij}^{2}}', note: 'Referans akış gerçek veri değil, senaryo varsayımıdır.' },
  { n: 2, t: 'Menzil: enerji katmanlı graf', p: 'Her düğüm “hangi şehirde, bataryanın yüzde kaçıyla” çiftidir. Kenar tüketimi her zaman yukarı yuvarlanır; model gerçekte olduğundan kötümser kalır, “varılıyor” dediği yere gerçekten varılır.', k: 'e = \\left\\lceil \\dfrac{d\\,c}{B\\,s} \\right\\rceil s \;\\ge\; \\dfrac{d\\,c}{B}', note: 'Yuvarlama lemması rastgele testlerle sınanır.' },
  { n: 3, t: 'Sıra: Erlang-C kuyruğu', p: 'Bir istasyon, c şarj cihazlı ve tek sıralı bir kuyruk olarak ele alınır. Doluluk ρ, ortalama bekleme W_q ve “T dakikadan uzun bekleme olasılığı” bu formüllerden çıkar.', k: 'C(c,a)=\\dfrac{B(c,a)}{1-\\rho\\,(1-B(c,a))},\\quad W_q=\\dfrac{C(c,a)}{c\\mu-\\lambda}', note: 'ρ = λ / (cμ) ≥ 1 ise sıra sonsuza gider; model bunu 600 dk ceza olarak raporlar.' },
  { n: 4, t: 'Seçim: kalabalık dengesi', p: 'Sürücüler en kısa sürede varacakları yolu seçer; herkes aynı istasyona yönelince sıra uzar ve yol maliyetli hale gelir. Hesap, kimsenin rotasını değiştirerek kazanmayacağı bir dengeye kadar yinelenir (ardışık ortalamalar yöntemi).', k: 'W \\leftarrow W + \\dfrac{W_{\\text{yeni}}-W}{k}', note: 'Yönlendirmede ρ→1 sıçraması doğrusal yumuşatılır; raporlanan değerler yumuşatılmamıştır.' },
  { n: 5, t: 'Güvenlik: bir istasyon kapanırsa', p: 'Her açık istasyon tek tek kapatılır ve “her şehre varılıyor mu?” testi yeniden yapılır. Ağ, tek bir arızada bile yollarını koruyorsa üçüncü testi geçer.', k: 'G_3 = \\bigwedge_{s\\in S} G_1\\!\\left(S\\setminus\\{s\\}\\right)', note: 'Uygunluk bekleme süresinden bağımsız olduğundan bu kontrol hızlıdır.' },
  { n: 6, t: 'Öneri: açgözlü yerleşim', p: 'Sorunlu noktalara yakın adaylar denenir; amaç fonksiyonunu en çok düşüren istasyon eklenir, düşürmüyorsa ekleme durur. Cihaz sayısı, uzun bekleme olasılığı sınırı aşmayacak en küçük değerle seçilir.', k: 'J = M\\,\\Phi_{\\text{uygunsuz}} + \\sum \\text{akış}\\times\\text{süre} + \\lambda_c\\,N_{\\text{cihaz}} + M_2\\,n_{G2}', note: 'Her adımda J monoton azalır; sonuç tohumla tekrar üretilebilir.' },
];

const LIMITS = [
  'Talep, tek bir kalibrasyon çiftine dayanan çekim modelinden gelir; gerçek trafik sayımı değildir.',
  'Tüketim sabittir; sıcaklık yalnızca kış senaryosunda tüketim çarpanı olarak girer. Şarj gücü %80’e kadar sabit, sonrasında doğrusal düşer.',
  'Batarya seviyesi adımlarla (varsayılan %2) hesaplanır ve tüketim yukarı yuvarlanır; rota boyunca küçük bir fazla tüketim birikir, sonuçlar güvenli tarafta kalır.',
  'Talep bir istasyonun kapasitesini aşarsa kuyruk kararlı olmaz: bekleme sınırsızdır, denge tanımsızdır ve ortalama bekleme yalnızca taşmayan rotalar için hesaplanır.',
  'Kuyruk M/M/c varsayar (Poisson gelişler, üstel şarj süresi). Gerçek şarj süreleri daha düzenli olabilir.',
  'Açgözlü yerleşim küresel en iyiyi garanti etmez; her adımda amaç fonksiyonunun düştüğünü garanti eder.',
];

export function Theory() {
  const html = useMemo(() => ITEMS.map((i) => katex.renderToString(i.k, { displayMode: true, throwOnError: false })), []);
  return (
    <>
      <div className="th-grid">
        {ITEMS.map((i, x) => (
          <article key={i.n} className="th-card">
            <span className="num">{i.n}</span>
            <h3>{i.t}</h3>
            <p>{i.p}</p>
            <div className="th-f" dangerouslySetInnerHTML={{ __html: html[x] }} />
            <small>{i.note}</small>
          </article>
        ))}
      </div>
      <div className="th-limits">
        <h3>Sınırlar ve varsayımlar</h3>
        <ul>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
    </>
  );
}
