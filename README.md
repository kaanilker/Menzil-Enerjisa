# MENZİL — Şarj istasyonu nereye kurulmalı?

İstanbul çevresindeki (Marmara) şehirler arası yollarda elektrikli araç şarj istasyonlarının yeterli olup olmadığını gösteren, tarayıcıda çalışan demo. Sürücülerin nerede sırada bekleyeceğini ve nerede yolda kalacağını hesaplar; yeni istasyonun en çok işe yarayacağı yeri önerir.

Backend yoktur; tüm hesaplar tarayıcıda, bir Web Worker içinde çalışır. Arayüz Türkçedir, kod içi isimler İngilizcedir.

> **Veriler örnek amaçlıdır.** Şehir konumları, nüfuslar, trafik yoğunluğu ve fay hattı yaklaşıktır; gerçek istasyon ya da trafik verisi kullanılmamıştır. Sonuçlar model varsayımlarına dayanır, gerçek dünyada doğrulanmamıştır.

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # Vitest (19 test)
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

- **Enerji katmanlı graf** (`energyGraph.ts`): düğüm = (yol düğümü, batarya seviyesi). Sürüş enerjisi her zaman yukarı yuvarlanır (muhafazakâr; `tests/energyGraph.test.ts`'te 1000 rastgele örnekle sınanır). Durma kenarının maliyeti istasyondaki bekleme süresidir.
- **Erlang-C** (`erlang.ts`): ρ ≥ 1 ise ceza değeri (600 dk) ve "taşıyor" işareti döner; NaN/Infinity üretilmez.
- **Talep** (`demand.ts`): çekim modeli `F_ij = K·P_i·P_j / d_ij²`. K, **İstanbul–Kocaeli arası günde 120 000 araç** olacak şekilde kalibre edilir. Bu değer gerçek veri değil, demonun anlamlı sonuç vermesi için seçilmiş bir varsayımdır (`CALIBRATION_REF`).
- **Denge** (`equilibrium.ts`): sürücüler en kısa toplam süreli rotayı seçer; MSA ile ortalanan akışlardan Erlang-C ile beklemeler güncellenir, `max|ΔW| < 0.5 dk` olunca durur (en fazla 40 iterasyon).
- **Optimizasyon** (`optimizer.ts`): `J = M·uygunsuz + Σ akış×süre + λ·cihaz + M₂·ihlal eden istasyon`. Açgözlü yerleşim, ardından bekleme sınırını sağlayan en küçük cihaz sayısı. Bir adım yalnızca J'yi azaltıyorsa kabul edilir.
- **Senaryo** (`scenario.ts`): tohumlu rastgele arıza ve fay hattına yakın istasyonların kapanması.

"Sorun yaşayan sürücü oranı" (`metrics.ts`): şehre varamayan akış ile bekleme sınırını aşan bir istasyondan geçen akışın toplam akışa oranıdır.

## Varsayımlar ve sınırlamalar

- Koordinatlar, nüfuslar ve talep katsayıları yaklaşıktır; mevcut istasyonlar düzenlenebilir bir senaryodur.
- M/M/c varsayımı (Poisson geliş, üstel hizmet) gerçek şarj sürelerini basitleştirir.
- Başlangıç ve varış noktasında şarj modellenmez; her yolculuk yüksek bir şarj düzeyiyle başlar.
- Denge iterasyonunun tekil bir dengeye yakınsaması garanti değildir; aşırı yüklü ağlarda 40 iterasyonda tam yakınsamayabilir ("Ayrıntılı" görünümdeki Denge sekmesi bunu gösterir).
- Açgözlü yerleşimin optimale yakınlığı garanti edilmez.
- **Harita:** OpenStreetMap karoları kullanılır, internet gerekir. Karolar yüklenmezse yollar ve istasyonlar yine çizilir.
- Bayram senaryosunun sonucu bazı ayarlarda normal günle aynı çıkabilir; nedeni ayrıca incelenmemiştir.

## Doğrulama

`npm test` şunları sınar: Erlang-C bilinen değerleri ve monotonluk, oyuncak enerji grafı, yukarı yuvarlama lemması, tek istasyonlu denge ve Erlang-C tutarlılığı, J'nin azalmaması ve `k = 0` durumu, köprü istasyonlu N-1 örneği.

## Sonraki adımlar

Gerçek istasyon ve trafik verisiyle ayarlama (Open Charge Map / EPDK), OSRM ile gerçek yol mesafeleri, tek koridorda pilot.
