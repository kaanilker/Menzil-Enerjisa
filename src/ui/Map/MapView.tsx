import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Minus, Plus, Power, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../state/store';
import { advanceParticles, drawCalm, drawFallbackGrid, drawResult, getScene } from './mapDraw';

const BOUNDS: L.LatLngBoundsExpression = [[39.5, 25.9], [41.9, 32.0]];

export function MapView({ calm = false }: { calm?: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const failedRef = useRef(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [, setTick] = useState(0);
  const [menu, setMenu] = useState<{ x: number; y: number; node: number | null } | null>(null);
  const dropRef = useRef(new Map<string, number>());
  const knownRef = useRef<Set<string> | null>(null);

  const selStation = useStore((s) => s.selStation);
  const result = useStore((s) => s.result);
  const optCompare = useStore((s) => s.opt.compare && !!s.opt.before);
  const slider = useStore((s) => s.opt.slider);

  // Harita kurulumu
  useEffect(() => {
    const map = L.map(hostRef.current!, {
      zoomControl: false, attributionControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
      zoomSnap: 0.25, minZoom: 6, maxZoom: 12, preferCanvas: true,
    });
    map.fitBounds(BOUNDS, { padding: [10, 10] });
    if (calm) { map.dragging.disable(); map.scrollWheelZoom.disable(); map.doubleClickZoom.disable(); map.touchZoom.disable(); map.keyboard.disable(); map.boxZoom.disable(); }
    // CARTO Dark Matter artık API anahtarı istiyor (filigranlı karo döndürüyor); OSM karoları CSS ile koyulaştırılır.
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 12, className: 'light-tiles', attribution: '© OpenStreetMap katkıda bulunanlar',
    }).addTo(map);
    tilesRef.current = tiles;
    let loads = 0, errors = 0;
    const fail = () => { if (!failedRef.current) { failedRef.current = true; setTilesFailed(true); tiles.setOpacity(0); } };
    tiles.on('tileload', () => { loads++; });
    tiles.on('tileerror', () => { errors++; if (loads === 0 && errors >= 6) fail(); });
    const timer = setTimeout(() => { if (loads === 0) fail(); }, 7000);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) fail();
    mapRef.current = map;

    let raf = 0;
    map.on('move zoom resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setTick((t) => t + 1)); });
    if (!calm) {
      map.on('click', (e) => { setMenu(null); onClick(e.containerPoint); });
      map.on('contextmenu', (e) => { onContext(e.containerPoint); });
    }
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(hostRef.current!);
    return () => { clearTimeout(timer); ro.disconnect(); map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function nearest<T>(pts: { p: L.Point; v: T }[], at: L.Point, maxPx: number): T | null {
    let best: T | null = null, bd = maxPx;
    for (const q of pts) { const d = Math.hypot(q.p.x - at.x, q.p.y - at.y); if (d < bd) { bd = d; best = q.v; } }
    return best;
  }

  function onClick(at: L.Point) {
    const map = mapRef.current!;
    const st = useStore.getState();
    const res = st.result;
    if (!res) return;
    const stationHit = nearest(res.stations.map((s) => ({ p: map.latLngToContainerPoint([s.lat, s.lon]), v: s.id })), at, 18);
    if (stationHit) { st.set({ selStation: stationHit }); return; }
    const cityHit = nearest(res.net.nodes.map((n, i) => ({ p: map.latLngToContainerPoint([n.lat, n.lon]), v: i, c: n.city })).filter((q, i) => res.net.nodes[i].city), at, 18);
    if (cityHit != null) {
      const isOd = res.net.nodes[cityHit].pop > 0;
      if (st.selO == null || st.selD != null || !isOd || cityHit === st.selO) st.set({ selO: isOd ? cityHit : null, selD: null, ringCity: cityHit, selStation: null });
      else st.set({ selD: cityHit, selStation: null });
      return;
    }
    st.set({ selStation: null });
  }

  function onContext(at: L.Point) {
    const map = mapRef.current!;
    const res = useStore.getState().result;
    if (!res) return;
    const have = new Set(res.stations.map((s) => s.idx));
    const cand = nearest(res.net.candidates.filter((c) => !have.has(c)).map((c) => ({ p: map.latLngToContainerPoint([res.net.nodes[c].lat, res.net.nodes[c].lon]), v: c })), at, 40);
    setMenu({ x: at.x, y: at.y, node: cand });
  }

  // Sunum moduna geçişte haritayı yeniden sığdır
  const presentation = useStore((s) => s.presentation);
  useEffect(() => {
    const t = setTimeout(() => { mapRef.current?.invalidateSize(); mapRef.current?.fitBounds(BOUNDS, { padding: [10, 10] }); }, 250);
    return () => clearTimeout(t);
  }, [presentation]);

  // Yeni istasyon "düşme" animasyonu için tanıma
  useEffect(() => {
    if (!result) return;
    const ids = new Set(result.stations.map((s) => s.id));
    if (knownRef.current) ids.forEach((id) => { if (!knownRef.current!.has(id)) dropRef.current.set(id, performance.now() / 1000); });
    knownRef.current = ids;
  }, [result]);

  // Çizim döngüsü
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const canvas = canvasRef.current, map = mapRef.current;
      if (!canvas || !map) return;
      const st = useStore.getState();
      const host = hostRef.current!;
      const w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (failedRef.current) drawFallbackGrid(ctx, map, w, h);
      const res = st.result;
      if (!res) return;
      if (calm) {
        drawCalm(ctx, map, res, new Set(st.opt.steps.filter((x) => x.kind === 'add' && x.stationId).map((x) => x.stationId as string)), now / 1000, st.reduceMotion);
        return;
      }
      const t = now / 1000;
      const reduce = st.reduceMotion;
      const selRoutes = st.selO != null && st.selD != null
        ? res.routes.filter((r) => r.o === st.selO && r.d === st.selD).sort((a, b) => b.flow - a.flow)
        : [];
      const common = { time: t, showCandidates: st.showCandidates, tilesFailed: failedRef.current, ringCity: st.ringCity, drop: dropRef.current, selStation: st.selStation, reduce };
      const sc = getScene(res);
      if (!reduce) advanceParticles(sc, dt);
      const before = st.opt.compare ? st.opt.before : null;
      if (before) {
        const sx = st.opt.slider * w;
        const sb = getScene(before);
        if (!reduce) advanceParticles(sb, dt);
        drawResult(ctx, map, before, sb, { ...common, selRoutes: [], clip: { x0: 0, x1: sx, h } });
        drawResult(ctx, map, res, sc, { ...common, selRoutes, clip: { x0: sx, x1: w, h } });
      } else {
        drawResult(ctx, map, res, sc, { ...common, selRoutes });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const map = mapRef.current;
  const station = useMemo(() => result?.stations.find((s) => s.id === selStation) ?? null, [result, selStation]);
  const sp = station && map ? map.latLngToContainerPoint([station.lat, station.lon]) : null;

  const showCand = useStore((s) => s.showCandidates);

  return (
    <div className="mapwrap">
      <div ref={hostRef} className="map" role="application" aria-label="Bölge haritası" />
      <canvas ref={canvasRef} className="map-canvas" />
      {tilesFailed && <div className="badge-offline">Çevrimdışı görünüm · harita karoları yüklenemedi</div>}
      {!calm && <div className="map-tools">
        <button onClick={() => mapRef.current?.zoomIn()} aria-label="Yakınlaştır"><Plus size={16} /></button>
        <button onClick={() => mapRef.current?.zoomOut()} aria-label="Uzaklaştır"><Minus size={16} /></button>
        <button className={showCand ? 'on' : ''} onClick={() => useStore.getState().set({ showCandidates: !useStore.getState().showCandidates })} title="Yeni istasyon için olası konumları göster">Konumlar</button>
      </div>}
      {!calm && <Legend />}
      {!calm && station && sp && <StationPopover id={station.id} x={sp.x} y={sp.y} />}
      {!calm && menu && (
        <div className="ctxmenu" style={{ left: menu.x, top: menu.y }} onClick={(e) => e.stopPropagation()}>
          {menu.node != null && result ? (
            <button onClick={() => { useStore.getState().addStation(result.net.nodes[menu.node!].id); setMenu(null); }}>
              <Plus size={14} /> Buraya istasyon ekle <small>{result.net.nodes[menu.node].name}</small>
            </button>
          ) : <span className="muted">Burası yola yakın değil</span>}
        </div>
      )}
      {!calm && optCompare && <CompareHandle value={slider} />}
    </div>
  );
}

function CompareHandle({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const el = ref.current!.parentElement!;
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      useStore.setState((s) => ({ opt: { ...s.opt, slider: Math.max(0.05, Math.min(0.95, (ev.clientX - r.left) / r.width)) } }));
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  return (
    <div ref={ref} className="cmp-handle" style={{ left: `${value * 100}%` }} onPointerDown={drag}>
      <span className="cmp-l">Önce</span><i /><span className="cmp-r">Sonra</span>
    </div>
  );
}

function StationPopover({ id, x, y }: { id: string; x: number; y: number }) {
  const s = useStore((st) => st.result?.stations.find((q) => q.id === id));
  const spec = useStore((st) => st.stations.find((q) => q.id === id));
  const { setStationDevices, toggleStation, removeStation } = useStore.getState();
  const p = useStore((st) => st.params);
  if (!s || !spec) return null;
  const q = s.stat;
  return (
    <div className="popover" style={{ left: Math.min(x + 18, (window.innerWidth) - 260), top: Math.max(6, y - 20) }} onClick={(e) => e.stopPropagation()}>
      <div className="pop-h">{s.name}{s.failed && <em className="tag bad">arızalı</em>}{!s.enabled && <em className="tag">kapalı</em>}</div>
      <div className="pop-row">
        <span>Şarj cihazı</span>
        <div className="stepper">
          <button onClick={() => setStationDevices(id, spec.devices - 1)} aria-label="Cihaz sayısını azalt"><Minus size={14} /></button>
          <b className="mono">{spec.devices}</b>
          <button onClick={() => setStationDevices(id, spec.devices + 1)} aria-label="Cihaz sayısını artır"><Plus size={14} /></button>
        </div>
      </div>
      {q && q.lambda > 0 && (
        <div className="pop-stats mono">
          <span>{q.lambda.toFixed(1)} araç/sa gelir</span><span>doluluk {q.rho.toFixed(2)}</span>
          <span>bekleme {q.overloaded ? 'çok uzun' : q.wqMin.toFixed(1) + ' dk'}</span>
          <span>{p.maxWait} dk’yı aşma: %{(q.pExceed * 100).toFixed(0)}</span>
        </div>
      )}
      <div className="pop-actions">
        <button onClick={() => toggleStation(id)}><Power size={14} /> {spec.enabled ? 'Kapat' : 'Aç'}</button>
        <button className="danger" onClick={() => removeStation(id)}><Trash2 size={14} /> Kaldır</button>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend">
      <div><i className="dot" style={{ background: '#1f5fbf' }} />rahat</div>
      <div><i className="dot" style={{ background: '#b26a00' }} />kalabalık</div>
      <div><i className="dot" style={{ background: '#c62828' }} />çok yoğun</div>
      <div><i className="dot" style={{ background: '#6b6b66' }} />kapalı</div>
      <div className="grad"><span>araç bataryası: boş → dolu</span><i /></div>
    </div>
  );
}
