import type { Params } from '../../model/types';

export type Def =
  | { kind: 'range'; key: keyof Params; label: string; min: number; max: number; step: number; unit: string; hint: string; group: string }
  | { kind: 'select'; key: keyof Params; label: string; options: { v: string | number; t: string }[]; hint: string; group: string; numeric?: boolean }
  | { kind: 'toggle'; key: keyof Params; label: string; hint: string; group: string };

const r = (group: string, key: keyof Params, label: string, min: number, max: number, step: number, unit: string, hint: string): Def =>
  ({ kind: 'range', group, key, label, min, max, step, unit, hint });

export const GROUPS = ['Araç', 'Hava ve yol', 'Trafik', 'İstasyon', 'Yeni istasyon', 'Hesap ayarı', 'Arıza ve deprem'] as const;

export const DEFS: Def[] = [
  r('Araç', 'batteryKWh', 'Batarya büyüklüğü', 30, 120, 1, 'kWh', 'Aracın bataryasının kapasitesi. Büyük batarya = daha uzun menzil.'),
  r('Araç', 'consumption', 'Enerji tüketimi', 12, 28, 0.5, 'kWh/100 km', 'Araç 100 km giderken ne kadar elektrik harcıyor. Düşük tüketim = daha uzun menzil.'),
  r('Araç', 'startSoc', 'Yola çıkarken şarj', 50, 100, 1, '%', 'Sürücü yola çıkarken bataryanın ne kadarı dolu.'),
  r('Araç', 'reserve', 'Yedek şarj payı', 5, 30, 1, '%', 'Sürücü bataryanın bu kadarını hiç kullanmak istemez; yolda kalmamak için ayrılan pay.'),
  r('Hava ve yol', 'winter', 'Soğuk hava etkisi', 0, 40, 1, '%', 'Soğukta araç daha çok elektrik harcar, menzil kısalır.'),
  r('Hava ve yol', 'speed', 'Ortalama hız', 60, 120, 1, 'km/sa', 'Yolda ortalama kaç km/saat gidiliyor.'),
  r('Hava ve yol', 'roadCoef', 'Yolun kıvrımlılığı', 1.05, 1.4, 0.01, '×', 'Gerçek yol, düz çizgiden kaç kat uzun. 1,2 = %20 daha uzun.'),
  r('Trafik', 'evShare', 'Elektrikli araç oranı', 1, 30, 1, '%', 'Yoldaki araçların yüzde kaçı elektrikli.'),
  r('Trafik', 'demandScale', 'Genel trafik yoğunluğu', 0.2, 5, 0.1, '×', 'Bütün şehirler arası trafiği birlikte artırır veya azaltır. 2 = iki katı.'),
  r('Trafik', 'holiday', 'Bayram yoğunluğu', 1, 5, 0.1, '×', 'Bayramda yollar normalden kaç kat kalabalık.'),
  r('Trafik', 'peakShare', 'En yoğun saatin payı', 5, 20, 1, '%', 'Günlük araçların yüzde kaçı en yoğun saatte yola çıkıyor. Hesap bu saate göre yapılır.'),
  r('İstasyon', 'powerKW', 'Şarj hızı', 50, 350, 10, 'kW', 'Şarj cihazının gücü. Yüksek = daha hızlı şarj. Batarya %80’i geçince şarj yavaşlar.'),
  r('İstasyon', 'maxWait', 'Kabul edilen en uzun bekleme', 5, 30, 1, 'dk', 'Sırada bu süreden fazla beklemek istemiyoruz.'),
  r('İstasyon', 'epsilon', 'Aşılmasına izin verilen oran', 1, 20, 1, '%', 'Sürücülerin en fazla bu kadarı, yukarıdaki süreden uzun bekleyebilir.'),
  r('Yeni istasyon', 'budgetK', 'En çok kaç istasyon eklensin', 0, 20, 1, 'adet', '“Ağı iyileştir” düğmesinin ekleyebileceği en fazla yeni istasyon sayısı.'),
  { kind: 'select', group: 'Yeni istasyon', key: 'deviceCost', label: 'Cihaz fiyatı', hint: 'Her ek şarj cihazı ne kadar pahalı sayılsın. Yüksekse sistem gereksiz cihaz eklemekten kaçınır.', options: [{ v: 'low', t: 'ucuz' }, { v: 'mid', t: 'orta' }, { v: 'high', t: 'pahalı' }] },
  r('Yeni istasyon', 'deltaKm', 'Olası konum aralığı', 5, 30, 1, 'km', 'Yeni istasyon için yol üzerinde kaç km’de bir konum denensin.'),
  { kind: 'select', group: 'Hesap ayarı', key: 'stepPct', numeric: true, label: 'Hesap inceliği', hint: 'Batarya seviyesi hesapta kaç puanlık adımlarla ilerlesin. Adım küçüldükçe yukarı yuvarlama kaynaklı yapay fazla tüketim (kenar başına ≤ adım kadar) azalır; hesap biraz yavaşlar.', options: [{ v: 1, t: '%1 çok ince' }, { v: 2, t: '%2 ince (önerilen)' }, { v: 5, t: '%5 orta' }, { v: 10, t: '%10 hızlı' }] },
  r('Arıza ve deprem', 'failureRate', 'Rastgele arıza oranı', 0, 50, 1, '%', 'İstasyonların yüzde kaçı rastgele bozulsun.'),
  r('Arıza ve deprem', 'seed', 'Rastgelelik numarası', 1, 99, 1, '', 'Hangi istasyonların bozulacağını belirler. Aynı numara her seferinde aynı sonucu verir.'),
  { kind: 'toggle', group: 'Arıza ve deprem', key: 'quakeOn', label: 'Deprem olsun', hint: 'Fay hattına yakın istasyonlar kapanabilir.' },
  r('Arıza ve deprem', 'quakeRadiusKm', 'Depremin etki mesafesi', 10, 80, 5, 'km', 'Fay hattına bu kadar yakın istasyonlar etkilenir.'),
  r('Arıza ve deprem', 'quakeProb', 'Kapanma ihtimali', 10, 100, 5, '%', 'Etkilenen bölgedeki her istasyonun kapanma ihtimali.'),
];
