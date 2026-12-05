# MENZİL — Menzil Kaygısız Şarj Ağı Tasarım Platformu

Gaziantep merkezli bölgede şehirlerarası elektrikli araç (EV) yolculuklarını modelleyen, tarayıcıda çalışan görsel demo ve deney platformu (TÜBİTAK lise araştırma projesi, Matematik alanı). Backend yoktur; tüm hesaplar bir Web Worker içinde çalışır.

> **Veriler yaklaşıktır; araştırma amaçlı senaryo modelidir.** Koordinatlar, nüfuslar, talep katsayıları ve fay hattı yaklaşıktır; gerçek istasyon verisi kullanılmamıştır.

## Kurulum

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # Vitest (Bölüm 9 testleri)
npm run build    # tsc + statik site (dist/)
```

Arayüz dili Türkçe, kod içi isimler İngilizcedir.

## Model (kısa)

Tüm model `src/model/` altında saf TypeScript'tir (UI'dan bağımsız, testli).

| Garanti | Tanım | Yöntem |
|---|---|---|
| G1 | Her şehir çiftine rezerv altına düşmeden rota var | Enerji katmanlı graf + Dijkstra (ikili yığın) |
| G2 | Her istasyonda P(W>T) ≤ ε | Erlang-C (M/M/c) |
| G3 | Tek istasyon kapansa da G1 sağlanır | N-1 analizi |

- **Enerji katmanlı graf** (`energyGraph.ts`): düğüm = (yol düğümü, batarya seviyesi). Sürüş kenarı enerjisi `e = ⌈d·c₀(1+kış)/B·100 / s⌉·s` — **her zaman yukarı yuvarlanır** (muhafazakâr; lemma, `tests/energyGraph.test.ts`'te 1000 rastgele örnekle sınanır). Şarj: durma kenarı (maliyet = istasyonun W'si, "kalabalık vergisi"), %80 üstünde 0.3·P'ye doğrusal yavaşlayan şarj adımları, çıkış kenarı. Yalnızca şehir ve açık istasyon düğümleri grafta tutulur; aralarındaki aday noktalar zincir olarak birleştirilir.
- **Erlang-C** (`erlang.ts`): Erlang-B özyinelemesi üzerinden C; ρ ≥ 1 ise ceza değeri (600 dk) ve "taşıyor" işareti, NaN/Infinity yok.
- **Talep** (`demand.ts`): çekim modeli `F_ij = K·P_i·P_j / d_ij²`, K Gaziantep–Şanlıurfa ≈ 15 000 araç/gün (iki yön toplamı) olacak şekilde kalibre; her yön F/2 alır.
- **Denge** (`equilibrium.ts`): `W ← 0`; her k için hep-ya-da-hiç atama, MSA ile ortalanan akışlardan Erlang-C ile W_yeni, `W ← W + (W_yeni − W)/k`, `max|ΔW| < 0.5 dk` ise dur (maks. 40).
- **Optimizasyon** (`optimizer.ts`): `J = M·uygunsuz + Σ akış×süre + λ_c·cihaz + M₂·ihlal eden istasyon`. Açgözlü yerleşim (ön elemeyle ≤ 40 aday, hızlı mod ≤ 10 iterasyon) + `P(W>T) ≤ ε` için en küçük cihaz boyutlandırma. Bir adım yalnızca J'yi azaltıyorsa kabul edilir; J'nin artmadığı kodda `assert` ile denetlenir. İptal edilebilir, ilerleme çubuğu ve adım geçmişi vardır.
- **Senaryo** (`scenario.ts`): tohumlu rastgele arıza ve fay hattına X km içindeki istasyonların p olasılıkla kapanması.

## Arayüz özeti

Üstte senaryo kartları ve KPI şeridi (Menzil Kaygısı İndeksi göstergesi, G1/G2/G3 rozetleri), solda katlanabilir parametre grupları (300 ms debounce ile otomatik yeniden hesaplama, her parametrede (i) ipucu), ortada harita (akışla kalınlaşan yollar, bataryaya göre renklenen araç parçacıkları, atan/taşan/kapalı istasyonlar, en kritik istasyon halkası, deprem bölgesi, menzil halkası), sağda Yolculuk Mercekleri (enerji katmanlı graf görünümü, batarya profili, süre kırılımı), altta analiz sekmeleri (Kuyruk, Denge yakınsaması, Optimizasyon, N-1, KaTeX Formüller). Ayrıca sunum modu, hikâye turu, animasyon kapatma (`prefers-reduced-motion` da dikkate alınır), URL ile paylaşım, JSON dışa/içe aktarma. Haritada istasyona tıklayınca cihaz ±/aç-kapat, boş noktaya sağ tıklayınca "Buraya istasyon ekle", iki şehre art arda tıklayınca OD seçimi.

## Varsayımlar ve sınırlamalar

- Koordinatlar, nüfuslar ve talep katsayıları yaklaşıktır; gerçek istasyon verisi yoktur. Mevcut istasyonlar düzenlenebilir bir **senaryodur**.
- M/M/c varsayımı (Poisson geliş, üstel hizmet) gerçek şarj sürelerini basitleştirir; hizmet süresi, durakta şarj edilen enerjiye göre hesaplanan ortalama şarj süresidir.
- Varış noktasında ve başlangıçta şarj modellenmez: her yolculuk `s₀` ile başlar ve varışta ≥ rezerv aranır (dönüş yolculuğu için hedefte şarj imkânı varsayılır).
- Yönlendirmede ρ → 1 civarındaki süreksizliği yumuşatmak için, **yalnızca sürücülerin rota seçimi** sırasında bekleme maliyeti ρ ∈ [0.95, 1.1] aralığında ceza değerine doğrusal tırmanır (`routingWait`); raporlanan W, ρ ve KPI'lar bu düzenlemeyi kullanmaz (ρ ≥ 1 → 600 dk ceza).
- Denge iterasyonunun tekil bir dengeye yakınsaması garanti değildir; yapısal olarak aşırı yüklü ağlarda (varsayılan "Mevcut durum" gibi) max|ΔW| 40 iterasyonda 0.5 dk'nın altına inmeyebilir — Denge sekmesi bunu açıkça gösterir. Raporlanan akışlar iterasyonların MSA ortalamasıdır.
- Opsiyonel "büyük OD akışlarını parçalara bölüp sırayla atama" uygulanmamıştır; salınım MSA akış ortalaması ile bastırılır.
- Açgözlü yerleşimin optimale yakınlığı garanti edilmez; k bütçesi dolmadan J düşmüyorsa algoritma durur. Küçük örneklerde kaba kuvvetle karşılaştırma ileride eklenebilir.
- `k = 0` iken optimizasyon ağı hiç değiştirmez (boyutlandırma da yapılmaz).
- **Harita karoları:** CARTO Dark Matter karoları artık API anahtarı gerektirdiğinden (filigranlı yer tutucu döndürüyor) OpenStreetMap karoları CSS ile koyulaştırılarak kullanılır. Karolar yüklenemezse koyu ızgaralı çevrimdışı görünüme düşülür; harita üstü katmanlar (yollar, istasyonlar, parçacıklar) aynı şekilde çalışır.
- G1 "evet" için tüm OD çiftlerinin uygun olması gerekir; G2 yük taşıyan istasyonlar üzerinden değerlendirilir; %95 bekleme durak karışımı (Σ Λ_v·C_v·e^{−(cμ−Λ)t}) üzerinden hesaplanır.

## Doğrulama

`npm test` Bölüm 9'daki testleri çalıştırır: Erlang-C bilinen değerleri ve monotonluk, oyuncak enerji grafı, yukarı yuvarlama lemması (1000 rastgele örnek), tek istasyonlu denge ve Erlang-C tutarlılığı, J'nin azalmaması ve k = 0, N-1 köprü istasyon örneği (G3 = ✗).

## Gelecek sürüm fikirleri

Open Charge Map / EPDK verisinden gerçek istasyon içe aktarma, OSRM ile gerçek yol mesafeleri, küçük örneklerde kaba kuvvet ile açgözlü karşılaştırması.
