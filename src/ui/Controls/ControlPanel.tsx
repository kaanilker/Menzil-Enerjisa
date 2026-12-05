import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../../state/store';
import type { Params } from '../../model/types';
import { Info } from '../common/Info';
import { DEFS, GROUPS } from './paramDefs';

function fmt(v: number, step: number) {
  return step < 1 ? v.toFixed(step < 0.1 ? 2 : 1) : String(Math.round(v));
}

export function ControlPanel() {
  const params = useStore((s) => s.params);
  const setParam = useStore((s) => s.setParam);
  const [open, setOpen] = useState<Record<string, boolean>>({ Araç: true, 'Hava ve yol': true, Trafik: true });

  return (
    <div className="controls">
      {GROUPS.map((g) => (
        <section key={g} className="cgroup">
          <button className="cgroup-h" onClick={() => setOpen((o) => ({ ...o, [g]: !o[g] }))} aria-expanded={!!open[g]}>
            <span>{g}</span>
            <ChevronDown size={16} className={open[g] ? 'rot' : ''} />
          </button>
          {open[g] && (
            <div className="cgroup-b">
              {DEFS.filter((d) => d.group === g).map((d) => {
                const val = params[d.key];
                return (
                  <div className="crow" key={d.key}>
                    <label>
                      <span>{d.label}<Info text={d.hint} /></span>
                      {d.kind === 'range' && <b className="mono">{fmt(val as number, d.step)} <small>{d.unit}</small></b>}
                    </label>
                    {d.kind === 'range' && (
                      <input type="range" min={d.min} max={d.max} step={d.step} value={val as number}
                        onChange={(e) => setParam(d.key, Number(e.target.value) as never)} aria-label={d.label} />
                    )}
                    {d.kind === 'select' && (
                      <div className="seg">
                        {d.options.map((o) => (
                          <button key={String(o.v)} className={String(val) === String(o.v) ? 'on' : ''}
                            onClick={() => setParam(d.key, (d.numeric ? Number(o.v) : o.v) as Params[keyof Params] as never)}>{o.t}</button>
                        ))}
                      </div>
                    )}
                    {d.kind === 'toggle' && (
                      <button className={'switch ' + (val ? 'on' : '')} onClick={() => setParam(d.key, !val as never)} role="switch" aria-checked={!!val}>
                        <i />{val ? 'açık' : 'kapalı'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
