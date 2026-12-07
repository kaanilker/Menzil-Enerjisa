# MENZİL — Şarj istasyonu nereye kurulmalı?

İstanbul çevresindeki (Marmara) şehirler arası yollarda elektrikli araç şarj istasyonlarının yeterli olup olmadığını gösteren, tarayıcıda çalışan demo. Sürücülerin nerede sırada bekleyeceğini ve nerede yolda kalacağını hesaplar; yeni istasyonun en çok işe yarayacağı yeri önerir.

Backend yoktur; tüm hesaplar tarayıcıda, bir Web Worker içinde çalışır. Arayüz Türkçedir, kod içi isimler İngilizcedir.

> **Veriler örnek amaçlıdır.** Şehir konumları, nüfuslar, trafik yoğunluğu ve fay hattı yaklaşıktır; gerçek istasyon ya da trafik verisi kullanılmamıştır. Sonuçlar model varsayımlarına dayanır, gerçek dünyada doğrulanmamıştır.

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # Vitest (29 test)
npm run build    # tsc + statik site (dist/)
```

Yayınlamak için `dist/` klasörünün içindekileri statik bir sunucuya (ör. cPanel `public_html/`) yüklemek yeterlidir. Yollar görecelidir, ek sunucu ayarı gerekmez.

## Ne gösteriyor?

İki görünüm vardır, üstteki menüden değiştirilir:

- **Basit** (varsayılan): üç sayfa. *Ana sayfa* (harita ve deneme), *Nasıl çalışır*, *Proje*.
  - Sıradan gün, Bayram ve Soğuk kış arasında seçim yapılır.
  - Üç sayı gösterilir: sorun yaşayan sürücü oranı, ortalama sıra beklemesi, açık istasyon ve cihaz sayısı.
  - **İstasyon ekle** düğmesi yeni istasyonları önerir ve "önce → sonra" farkını gösterir.
  - Haritadaki akan noktalar araçlardır. Turuncu istasyon kalabalık, yeşil rahat demektir.
- **Ayrıntılı**: parametre ayarları, ek senaryolar (deprem, 2030, ultra hızlı şarj), yolculuk incelemesi, kuyruk ve denge grafikleri, "bir istasyon kapanırsa" analizi, formüller, sunum modu, hikâye turu, URL ile paylaşım ve JSON dışa/içe aktarma.

Senaryo: 11 şehirde istasyon (İstanbul, Kocaeli, Sakarya, Düzce, Bolu, Eskişehir, Bursa, Balıkesir, Çanakkale, Tekirdağ, Edirne) ve aralarındaki 16 yol bağlantısı. Deprem senaryosu Kuzey Anadolu Fayı'nın Marmara koluna yakın istasyonları kapatır. Vapur ve köprü geçişleri ayrıca modellenmemiştir.

## Model (kısa)

Model `src/model/` altında saf TypeScript'tir (arayüzden bağımsız, testli).

| Soru | Karşılığı | Yöntem |
|---|---|---|
| Her şehre gidilebiliyor mu? | Her şehir çiftine yedek şarj altına düşmeden rota var | Enerji katmanlı graf + Dijkstra |
| Şarj sırası kısa mı? | Her istasyonda bekleme sınırını aşma olasılığı ≤ ε | Erlang-C (M/M/c) |
| Biri bozulursa ne olur? | Tek istasyon kapansa da herkes varabiliyor | N-1 analizi |

- **Enerji katmanlı graf** (`energyGraph.ts`): düğüm = (yol düğümü, batarya seviyesi). Sürüş enerjisi her zaman yukarı yuvarlanır (muhafazakâr; `tests/energyGraph.test.ts`'te 1000 rastgele örnekle sınanır). Yuvarlama kenar başına en çok bir adım (varsayılan %2) fazla tüketim ekler; rota boyunca birikir (varsayılan ağda en kötü rotada ölçülen ≈ 8,8 puan, adım %5 iken 33,9 puandı). Bu yüzden varsayılan adım %2'dir; sonuçlar bu yönde (güvenli tarafta) yanlıdır.
- **Şarj süresi** (`chargeMinutesBetween`): %80 üstünde güç doğrusal düşer; süre bu düşüşün kapalı çözümlü integraliyle hesaplanır (adım boyutundan bağımsız, `tests/audit-fixes.test.ts`). Durma kenarının maliyeti istasyondaki bekleme süresidir.
- **Erlang-C** (`erlang.ts`): ρ ≥ 1 ise ceza değeri (600 dk) ve "taşıyor" işareti döner; NaN/Infinity üretilmez. Bu 600 dk gerçek bir bekleme değildir (taşan kuyrukta bekleme sınırsızdır); **ortalama bekleme ve %95 bekleme yalnızca kararlı (ρ<1) istasyonlardan hesaplanır**, taşma ayrıca `taşan istasyon sayısı` ve `kapasiteyi aşan akış (EV/sa)` olarak raporlanır. Ceza yalnızca optimizasyonda taşan istasyonu pahalı kılmak için kullanılır.
- **Talep** (`demand.ts`): çekim modeli `F_ij = K·P_i·P_j / d_ij²`. K, **İstanbul–Kocaeli arası günde 120 000 araç** olacak şekilde kalibre edilir. Bu değer gerçek veri değil, demonun anlamlı sonuç vermesi için seçilmiş bir varsayımdır (`CALIBRATION_REF`).
- **Denge** (`equilibrium.ts`): sürücüler en kısa toplam süreli rotayı seçer; MSA ile ortalanan akışlardan Erlang-C ile beklemeler güncellenir. Durma ölçütü bağıl **Wardrop açığı** < %1'dir (Σ akış·(ortalama rota maliyeti − en kısa rota maliyeti) / Σ akış·en kısa maliyet); en fazla 40 iterasyon. Bir istasyon ρ ≥ 1,1 ise ağ **doygun** sayılır ve "denge bulundu" denmez (W tavanda kilitlenmesi denge değildir).
- **Optimizasyon** (`optimizer.ts`): `J = M·uygunsuz + Σ akış×süre + λ·cihaz + M₂·ihlal eden istasyon`. Açgözlü yerleşim, ardından bekleme sınırını sağlayan en küçük cihaz sayısı. Bir adım yalnızca J'yi azaltıyorsa kabul edilir. Arama hızlı (20 turluk) değerlendirmeyle yapılır; sonuç tam (40 turluk) değerlendirmede doğrulanır ve tam J başlangıçtan kötüyse başlangıç ağı korunur.
- **Senaryo** (`scenario.ts`): tohumlu rastgele arıza ve fay hattına yakın istasyonların kapanması.

"Sorun yaşayan sürücü oranı" (`metrics.ts`): (şehre varamayan akış + Σ akış·P(en az bir durakta W>T)) / toplam akış. Yalnızca bekleme sınırını (ε) aşan istasyonlar sayılır; her sürücü için olasılık, o istasyonların P(W>T) değerlerinden (duraklar bağımsız varsayımıyla) hesaplanır, taşan istasyonda 1 alınır. Talep arttıkça taşan istasyon sayısı ve olasılıklar yükseldiği için senaryolar ayırt edilir; ancak taşan istasyondan geçen herkes "sorunlu" sayıldığından oran doygunlukta tavana yaklaşır — şiddeti `kapasiteyi aşan akış` gösterir.

## Varsayımlar ve sınırlamalar

- Koordinatlar, nüfuslar ve talep katsayıları yaklaşıktır; mevcut istasyonlar düzenlenebilir bir senaryodur.
- M/M/c varsayımı (Poisson geliş, üstel hizmet) gerçek şarj sürelerini basitleştirir.
- Başlangıç ve varış noktasında şarj modellenmez (kodda da başlangıç şehrinde durma kenarı yoktur); her yolculuk yüksek bir şarj düzeyiyle başlar.
- Denge iterasyonunun tekil bir dengeye yakınsaması garanti değildir; 40 iterasyonda Wardrop açığı %1'in altına inmeyebilir ya da ağ doygun olabilir ("Ayrıntılı" görünümdeki Denge sekmesi hangisi olduğunu gösterir).
- Talepte (çekim modeli) kuş uçuşu mesafe kullanılır; yol katsayısı tüm çiftlerde aynı oranda ölçeklediği ve K aynı mesafeyle kalibre edildiği için etkisi sıfırdır.
- Duraklar arası bekleme olayları bağımsız varsayılır; M/M/c (sabit şarj süresi yerine üstel hizmet) gerçek şarj süresi dağılımını basitleştirir.
- Varsayılan cihaz sayısı istasyon başına 10'dur (normal gün: taşan istasyon yok ama 2 istasyon bekleme sınırını aşar; Bayram ve 2030'da taşar). Bu sayı varsayımdır, ölçüm değildir.
- Açgözlü yerleşimin optimale yakınlığı garanti edilmez.
- **Harita:** OpenStreetMap karoları kullanılır, internet gerekir. Karolar yüklenmezse yollar ve istasyonlar yine çizilir.
- Önceki sürümde Bayram/2030 senaryoları normal günle aynı "sorun yaşayan" oranını veriyordu (ikili ölçüt, ölçekten bağımsız); ölçüt şiddete duyarlı hale getirildi ve `tests/audit-fixes.test.ts` senaryoların ayrışmasını sınar.

## Doğrulama

`npm test` şunları sınar (29 test; `tests/audit-fixes.test.ts` matematik denetiminden doğan düzeltmeleri kapsar: şarj integrali, yuvarlama sınırı, başlangıçta şarj yok, doygunlukta yakınsama bayrağı, senaryo ayrışması, optimizasyonun tam J'de kötüleşmemesi): Erlang-C bilinen değerleri ve monotonluk, oyuncak enerji grafı, yukarı yuvarlama lemması, tek istasyonlu denge ve Erlang-C tutarlılığı, J'nin azalmaması ve `k = 0` durumu, köprü istasyonlu N-1 örneği.

## Sonraki adımlar

Gerçek istasyon ve trafik verisiyle ayarlama (Open Charge Map / EPDK), OSRM ile gerçek yol mesafeleri, tek koridorda pilot.

## Tasarım taslakları

`tasarim-taslaklari/` altındaki HTML dosyaları statik arayüz taslaklarıdır; sayıları elle yazılmıştır, model çıktısı değildir (bkz. klasördeki README).
