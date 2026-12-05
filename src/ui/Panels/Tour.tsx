import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../../state/store';

const STEPS = [
  { t: '1 · Sorun ne?', d: 'Elektrikli araçla şehirler arası yolculukta üç korku var: yolda şarj istasyonu bulamamak, istasyonda uzun sırada beklemek ve istasyon bozuk çıkınca yolda kalmak. Bu program, şarj istasyonlarının bu korkuları ne kadar azalttığını hesaplar. Üstteki yuvarlak göstergede sorun yaşayan sürücülerin yüzdesi var; 0’a ne kadar yakınsa o kadar iyi.' },
  { t: '2 · Bir yolculuk', d: 'Sağ panelde İstanbul’dan Eskişehir’e giden bir sürücüyü görüyorsunuz: nerede şarj ediyor, bataryası yolda ne kadar azalıyor, toplam ne kadar sürüyor. Hesap, her zaman biraz kötümser yapılır; yani gerçekte genelde daha iyi çıkar.' },
  { t: '3 · Sıralar', d: 'Çok araç gelen istasyonda sıra oluşur. Alttaki tablo her istasyonda kaç araç geldiğini ve ne kadar beklendiğini gösterir. Sağdaki grafik, cihaz sayısı artınca bekleme süresinin nasıl hızla düştüğünü gösterir.' },
  { t: '4 · Ağı iyileştirme', d: '“Ağı iyileştir” düğmesi, yeni istasyonları en çok işe yarayacak yerlere tek tek ekler ve gerekli cihaz sayısını ayarlar. Her adımda ağ biraz daha iyi hâle gelir; ilerlemeyi canlı izleyebilirsiniz.' },
  { t: '5 · Deprem', d: 'Kuzey Anadolu Fayı’na yakın istasyonlar kapanabilir. “Bir istasyon kapanırsa” sekmesi, hangi istasyonun kapanmasının en çok sürücüyü yolda bırakacağını gösterir.' },
];

export function Tour() {
  const step = useStore((s) => s.tour);
  const set = useStore((s) => s.set);
  if (step == null) return null;
  const go = (n: number) => {
    const st = useStore.getState();
    if (n < 0 || n >= STEPS.length) { set({ tour: null }); return; }
    set({ tour: n });
    if (n === 0) { st.applyPreset('normal'); set({ selO: null, selD: null, ringCity: null }); }
    if (n === 1) {
      const nodes = st.result?.net.nodes;
      const g = nodes?.findIndex((x) => x.id === 'IST') ?? -1;
      const m = nodes?.findIndex((x) => x.id === 'ESK') ?? -1;
      if (g >= 0 && m >= 0) set({ selO: g, selD: m, ringCity: g });
    }
    if (n === 2) set({ tab: 'queue', selStation: 'IST' });
    if (n === 3) set({ tab: 'opt' });
    if (n === 4) { st.applyPreset('quake'); set({ tab: 'n1' }); }
  };
  return (
    <AnimatePresence>
      <motion.div className="tour" key={step} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
        <div className="tour-h"><b>{STEPS[step].t}</b><span>{step + 1}/{STEPS.length}</span></div>
        <p>{STEPS[step].d}</p>
        <div className="tour-b">
          <button className="btn" onClick={() => set({ tour: null })}>Kapat</button>
          <span style={{ flex: 1 }} />
          <button className="btn" disabled={step === 0} onClick={() => go(step - 1)}>Geri</button>
          <button className="btn primary" onClick={() => go(step + 1)}>{step === STEPS.length - 1 ? 'Bitir' : 'İleri'}</button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
