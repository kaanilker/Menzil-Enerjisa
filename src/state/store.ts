import { create } from 'zustand';
import { DEFAULT_DEVICES, DEFAULT_PARAMS, PRESETS } from '../data/presets';
import { defaultStations, type EvalResult } from '../model/engine';
import type { OptStep } from '../model/optimizer';
import type { Params, StationSpec } from '../model/types';
import { cancelOptimize, requestEval, startOptimize } from './engineClient';
import { decodeHash } from './urlState';

export type TabId = 'queue' | 'equilibrium' | 'opt' | 'n1' | 'formulas';

interface OptState {
  running: boolean;
  jobId: number | null;
  progress: number;
  msg: string;
  steps: OptStep[];
  history: number[];
  before: EvalResult | null;
  beforeStations: StationSpec[] | null;
  justAdded: string | null;
  compare: boolean;
  slider: number;
  error: string | null;
}

interface State {
  params: Params;
  stations: StationSpec[];
  presetId: string | null;
  result: EvalResult | null;
  computing: boolean;
  error: string | null;
  computeToken: number;

  selO: number | null;
  selD: number | null;
  ringCity: number | null;
  selStation: string | null;
  showCandidates: boolean;
  presentation: boolean;
  advanced: boolean;
  page: 'home' | 'how' | 'about';
  reduceMotion: boolean;
  tab: TabId;
  rightTab: 'stations' | 'journey';
  tour: number | null;
  opt: OptState;

  setParam: <K extends keyof Params>(k: K, v: Params[K]) => void;
  applyPreset: (id: string) => void;
  setScenario: (p: Params, s: StationSpec[]) => void;
  setStationDevices: (id: string, d: number) => void;
  toggleStation: (id: string) => void;
  addStation: (id: string) => void;
  removeStation: (id: string) => void;
  resetStations: () => void;
  recompute: () => void;
  set: (p: Partial<State>) => void;
  runOptimize: () => void;
  cancelOpt: () => void;
  setOptCompare: (on: boolean) => void;
}

const fromUrl = typeof location !== 'undefined' ? decodeHash(location.hash) : null;
const prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const emptyOpt = (): OptState => ({
  running: false, jobId: null, progress: 0, msg: '', steps: [], history: [], before: null, beforeStations: null,
  justAdded: null, compare: false, slider: 0.5, error: null,
});

export const useStore = create<State>((set, get) => ({
  params: fromUrl?.params ?? DEFAULT_PARAMS,
  stations: fromUrl?.stations.length ? fromUrl.stations : defaultStations(),
  presetId: fromUrl ? null : 'normal',
  result: null,
  computing: false,
  error: null,
  computeToken: 1,

  selO: null, selD: null, ringCity: null, selStation: null,
  showCandidates: false,
  presentation: false,
  advanced: false,
  page: 'home',
  reduceMotion: prefersReduced,
  tab: 'queue', rightTab: 'stations',
  tour: null,
  opt: emptyOpt(),

  set: (p) => set(p),

  setParam: (k, v) => set((s) => ({ params: { ...s.params, [k]: v }, presetId: null, computeToken: s.computeToken + 1, opt: s.opt.running ? s.opt : { ...s.opt, compare: false, before: null } })),

  applyPreset: (id) => {
    const pr = PRESETS.find((p) => p.id === id);
    if (!pr) return;
    set((s) => ({ params: { ...DEFAULT_PARAMS, budgetK: s.params.budgetK, deviceCost: s.params.deviceCost, deltaKm: s.params.deltaKm, seed: s.params.seed, ...pr.patch }, presetId: id, computeToken: s.computeToken + 1 }));
  },

  setScenario: (params, stations) => set((s) => ({ params, stations, presetId: null, computeToken: s.computeToken + 1, opt: emptyOpt() })),

  setStationDevices: (id, d) => set((s) => ({ stations: s.stations.map((x) => (x.id === id ? { ...x, devices: Math.max(1, Math.min(40, d)) } : x)), computeToken: s.computeToken + 1 })),
  toggleStation: (id) => set((s) => ({ stations: s.stations.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)), computeToken: s.computeToken + 1 })),
  addStation: (id) => set((s) => (s.stations.some((x) => x.id === id) ? s : { stations: [...s.stations, { id, devices: DEFAULT_DEVICES, enabled: true }], computeToken: s.computeToken + 1, selStation: id })),
  removeStation: (id) => set((s) => ({ stations: s.stations.filter((x) => x.id !== id), selStation: null, computeToken: s.computeToken + 1 })),
  resetStations: () => set((s) => ({ stations: defaultStations(), computeToken: s.computeToken + 1, opt: emptyOpt() })),

  recompute: () => {
    const { params, stations } = get();
    set({ computing: true, error: null });
    requestEval(params, stations, (result) => set({ result, computing: false }), (m) => set({ computing: false, error: m }));
  },

  runOptimize: () => {
    const st = get();
    if (st.opt.running) return;
    const startStations = st.stations.map((s) => ({ ...s }));
    const before = st.result;
    set({ opt: { ...emptyOpt(), running: true, before, beforeStations: startStations, compare: false } });
    const jobId = startOptimize(st.params, startStations, {
      optStep: (step, result) => set((s) => ({
        stations: step.stations, result,
        opt: { ...s.opt, steps: [...s.opt.steps, step], history: [...s.opt.history, step.J], justAdded: step.kind === 'add' ? step.stationId ?? null : s.opt.justAdded },
      })),
      optProgress: (progress, msg) => set((s) => ({ opt: { ...s.opt, progress, msg } })),
      optDone: (d) => set((s) => ({
        stations: d.stations, result: d.result,
        opt: {
          ...s.opt, running: false, jobId: null, progress: 1,
          msg: d.cancelled ? 'İptal edildi' : d.reverted ? 'Tam hesapta iyileşme doğrulanamadı; mevcut ağ korundu' : 'Tamamlandı',
          history: d.reverted ? [] : d.history, steps: d.reverted ? [] : s.opt.steps,
          compare: !d.reverted && s.opt.steps.some((x) => x.kind === 'add'), justAdded: null,
        },
      })),
      error: (m) => set((s) => ({ opt: { ...s.opt, running: false, jobId: null, error: m } })),
    });
    set((s) => ({ opt: { ...s.opt, jobId } }));
  },

  cancelOpt: () => { const id = get().opt.jobId; if (id != null) cancelOptimize(id); },
  setOptCompare: (on) => set((s) => ({ opt: { ...s.opt, compare: on } })),
}));
