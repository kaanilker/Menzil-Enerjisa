/// <reference lib="webworker" />
import { evaluate, type EvalResult } from '../model/engine';
import { optimize, type OptStep } from '../model/optimizer';
import type { Params, StationSpec } from '../model/types';

export type WorkerIn =
  | { type: 'eval'; id: number; params: Params; stations: StationSpec[] }
  | { type: 'opt'; id: number; params: Params; stations: StationSpec[] }
  | { type: 'cancel'; id: number };

export type WorkerOut =
  | { type: 'eval'; id: number; result: EvalResult }
  | { type: 'optStep'; id: number; step: OptStep; result: EvalResult }
  | { type: 'optProgress'; id: number; frac: number; msg: string }
  | { type: 'optDone'; id: number; stations: StationSpec[]; history: number[]; cancelled: boolean; reverted: boolean; result: EvalResult }
  | { type: 'error'; id: number; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const cancelled = new Set<number>();

ctx.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  const post = (o: WorkerOut) => ctx.postMessage(o);
  try {
    if (m.type === 'cancel') { cancelled.add(m.id); return; }
    if (m.type === 'eval') {
      post({ type: 'eval', id: m.id, result: evaluate(m.params, m.stations) });
    } else if (m.type === 'opt') {
      const r = await optimize(m.params, m.stations, {
        onStep: (step, result) => post({ type: 'optStep', id: m.id, step, result }),
        onProgress: (frac, msg) => post({ type: 'optProgress', id: m.id, frac, msg }),
        shouldCancel: () => cancelled.has(m.id),
        yieldFn: () => new Promise<void>((res) => setTimeout(res, 0)),
      });
      post({ type: 'optDone', id: m.id, stations: r.stations, history: r.history, cancelled: r.cancelled, reverted: r.fullJ?.reverted ?? false, result: evaluate(m.params, r.stations) });
      cancelled.delete(m.id);
    }
  } catch (err) {
    post({ type: 'error', id: m.id, message: String((err as Error)?.message ?? err) });
  }
};
