import type { EvalResult } from '../model/engine';
import type { OptStep } from '../model/optimizer';
import type { Params, StationSpec } from '../model/types';
import type { WorkerIn, WorkerOut } from '../worker/engine.worker';

type Handlers = {
  eval?: (r: EvalResult) => void;
  optStep?: (s: OptStep, r: EvalResult) => void;
  optProgress?: (f: number, msg: string) => void;
  optDone?: (d: Extract<WorkerOut, { type: 'optDone' }>) => void;
  error?: (m: string) => void;
};

let worker: Worker | null = null;
let seq = 0;
const handlers = new Map<number, Handlers>();

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../worker/engine.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      const h = handlers.get(m.id);
      if (!h) return;
      if (m.type === 'eval') { h.eval?.(m.result); handlers.delete(m.id); }
      else if (m.type === 'optStep') h.optStep?.(m.step, m.result);
      else if (m.type === 'optProgress') h.optProgress?.(m.frac, m.msg);
      else if (m.type === 'optDone') { h.optDone?.(m); handlers.delete(m.id); }
      else if (m.type === 'error') { h.error?.(m.message); handlers.delete(m.id); }
    };
  }
  return worker;
}

/** Yeni bir hesaplama eskilerin sonucunu geçersiz kılar (son istek kazanır). */
let latestEval = 0;
export function requestEval(params: Params, stations: StationSpec[], onDone: (r: EvalResult) => void, onError: (m: string) => void) {
  const id = ++seq;
  latestEval = id;
  handlers.set(id, { eval: (r) => { if (id === latestEval) onDone(r); }, error: onError });
  get().postMessage({ type: 'eval', id, params, stations } satisfies WorkerIn);
}

export function startOptimize(params: Params, stations: StationSpec[], h: Handlers): number {
  const id = ++seq;
  handlers.set(id, h);
  get().postMessage({ type: 'opt', id, params, stations } satisfies WorkerIn);
  return id;
}

export function cancelOptimize(id: number) {
  get().postMessage({ type: 'cancel', id } satisfies WorkerIn);
}
