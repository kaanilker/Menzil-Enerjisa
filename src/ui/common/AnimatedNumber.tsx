import { animate } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../state/store';

/** Değer değiştikçe sayarak güncellenen sayaç. */
export function AnimatedNumber({ value, digits = 0, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const reduce = useStore((s) => s.reduceMotion);
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduce) { setShown(value); from.current = value; return; }
    const c = animate(from.current, value, { duration: 0.7, ease: 'easeOut', onUpdate: (v) => { from.current = v; setShown(v); } });
    return () => c.stop();
  }, [value, reduce]);
  return <span className="mono">{shown.toFixed(digits)}{suffix}</span>;
}

/** Eski → yeni değer farkını kısa süre gösteren etiket (yeşil ok = iyileşme). */
export function DiffChip({ value, digits = 0, unit = '', lowerIsBetter = true }: { value: number; digits?: number; unit?: string; lowerIsBetter?: boolean }) {
  const prev = useRef(value);
  const [diff, setDiff] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (Math.abs(prev.current - value) > Math.pow(10, -digits) / 2) {
      setDiff({ from: prev.current, to: value });
      const t = setTimeout(() => setDiff(null), 4000);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value, digits]);
  if (!diff) return null;
  const better = lowerIsBetter ? diff.to < diff.from : diff.to > diff.from;
  return (
    <span className={'diff ' + (better ? 'good' : 'bad')}>
      {diff.from.toFixed(digits)} → {diff.to.toFixed(digits)}{unit} {diff.to < diff.from ? '▼' : '▲'}
    </span>
  );
}
