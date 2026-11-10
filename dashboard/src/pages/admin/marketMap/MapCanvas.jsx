// The 3D map of Bangladesh (deck.gl, no map tiles: only the district shapes we ship in /geo).
// Four looks: districts rising as 3D blocks, hexagon columns, a heatmap, or every Page as a dot.
import { useEffect, useMemo, useRef, useState } from 'react';
import DeckGL from '@deck.gl/react';
import { FlyToInterpolator } from '@deck.gl/core';
import { GeoJsonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { HeatmapLayer, HexagonLayer } from '@deck.gl/aggregation-layers';
import { categoryColors, districtAt, scaleColor } from './compute';
import { formatNumber } from '../../../lib/utils';

const CENTER = { longitude: 90.3, latitude: 23.75 };
const HOME = { ...CENTER, zoom: 6.35, pitch: 50, bearing: -14 };
const HEX_RANGE = [[46, 30, 120], [91, 63, 214], [139, 92, 246], [192, 38, 211], [244, 114, 182], [251, 191, 36]];

/** The zoom that fits Bangladesh (≈ 6° of latitude) into the map's height. */
const fitZoom = (h) => Math.max(5.4, Math.min(7.4, Math.log2((h * 1.06) / (6.4 / 360) / 512)));

export default function MapCanvas({ data, shapes, view, mode, selected, onSelect, autoRotate, onStopRotate, resetKey }) {
  const box = useRef(null);
  const [vs, setVs] = useState({ ...CENTER, zoom: 5.6, pitch: 0, bearing: 0 });
  const [grow, setGrow] = useState(0); // 0 → 1 when the map first appears: the blocks rise
  const [pulse, setPulse] = useState(0);
  const home = useRef(HOME);
  const flyUntil = useRef(0); // no turning while a flight is under way
  const fly = (to, ms) => {
    flyUntil.current = performance.now() + ms + 100;
    setVs((v) => ({ ...v, ...to, transitionDuration: ms, transitionInterpolator: new FlyToInterpolator({ speed: 1.3 }) }));
  };
  const colors = useMemo(() => categoryColors(data.categories.length), [data.categories.length]);
  const p = data.points;

  // the intro: fit, tilt and turn into 3D, while the districts grow out of the ground
  useEffect(() => {
    const h = box.current?.clientHeight || 700;
    home.current = { ...HOME, zoom: fitZoom(h) };
    // no animation for people who turned motion off, or when the tab is in the background (it would never run)
    if (document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setVs(home.current);
      setGrow(1);
      return undefined;
    }
    const t = setTimeout(() => fly(home.current, 2600), 150);
    let raf;
    const start = performance.now() + 500;
    const tick = (now) => {
      const k = Math.max(0, Math.min(1, (now - start) / 1800));
      setGrow(1 - Math.pow(1 - k, 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, []);

  // "Reset view" from the toolbar
  useEffect(() => {
    if (resetKey) fly(home.current, 1600);
  }, [resetKey]);

  // a chosen district: fly to it
  useEffect(() => {
    if (selected == null) return;
    const d = data.districts[selected];
    const zoom = d.en === 'Dhaka' ? 9.6 : 8.6;
    // the district panel covers the right side on wide screens: aim a little to the right so the district sits left of it
    const shift = window.innerWidth >= 1024 ? (200 * 360) / (512 * 2 ** zoom) : 0;
    fly({ longitude: d.lng + shift, latitude: d.lat, zoom, pitch: 55, bearing: 0 }, 1800);
  }, [selected, data.districts]);

  // a slow turn while nobody touches the map, and the pulse on Pages found today
  useEffect(() => {
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = now - last;
      last = now;
      setPulse((now / 1400) % 1);
      if (autoRotate && now > flyUntil.current) setVs((v) => ({ ...v, bearing: v.bearing + dt * 0.0035, transitionDuration: 0 }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  const idx = view.idx;
  const fresh = useMemo(() => idx.filter((i) => p.day[i] >= data.today).slice(0, 400), [idx, p.day, data.today]);
  const max = view.maxDist;
  const tone = (pages) => (pages ? 0.12 + 0.88 * (Math.log1p(pages) / Math.log1p(max)) : 0);
  // block height: on a log scale, so small districts still rise next to Dhaka
  // zoomed into a district the blocks sink almost flat, and its Pages appear on top as dots
  const close = mode === 'districts' && vs.zoom > 7.4;
  const sink = vs.zoom <= 6.8 ? 1 : Math.max(0.035, 1 - (vs.zoom - 6.8) * 0.75);
  const elev = (pages) => (pages ? Math.pow(Math.log1p(pages) / Math.log1p(max), 2.2) * 62000 * grow * sink : 0);

  const layers = [];
  // the land: every district, flat (in the 3D-district look the blocks take its place)
  layers.push(
    new GeoJsonLayer({
      id: 'land',
      data: shapes.districts,
      filled: mode !== 'districts',
      stroked: true,
      getFillColor: [38, 30, 84, 255],
      getLineColor: [150, 130, 255, 70],
      lineWidthMinPixels: 0.6,
      pickable: mode === 'heat',
      updateTriggers: { filled: mode },
    }),
  );
  if (mode === 'districts') {
    layers.push(
      new GeoJsonLayer({
        id: 'blocks',
        data: shapes.districts,
        extruded: true,
        filled: true,
        stroked: false,
        pickable: true,
        autoHighlight: true,
        highlightColor: [255, 255, 255, 60],
        material: { ambient: 0.55, diffuse: 0.6, shininess: 40, specularColor: [200, 180, 255] },
        getElevation: (f) => elev(view.dist.pages[f.properties.id]) + 600,
        getFillColor: (f) => (f.properties.id === selected ? [251, 191, 36, 250] : scaleColor(tone(view.dist.pages[f.properties.id]), 238)),
        getLineColor: [255, 255, 255, 40],
        opacity: close ? 0.55 : 1,
        updateTriggers: { getElevation: [view, grow, sink], getFillColor: [view, selected] },
        transitions: { getElevation: 700, getFillColor: 500 },
      }),
    );
  }
  if (mode === 'hex') {
    layers.push(
      new HexagonLayer({
        id: 'hex',
        data: idx,
        getPosition: (i) => [p.lng[i], p.lat[i]],
        radius: vs.zoom > 9 ? 900 : vs.zoom > 7.5 ? 2500 : 5000,
        coverage: 0.86,
        extruded: true,
        elevationScale: 45 * grow * (vs.zoom > 9 ? 0.25 : vs.zoom > 7.5 ? 0.5 : 1),
        elevationRange: [0, 3000],
        colorRange: HEX_RANGE,
        upperPercentile: 99.5,
        gpuAggregation: false,
        pickable: true,
        autoHighlight: true,
        material: { ambient: 0.6, diffuse: 0.6, shininess: 32 },
        updateTriggers: { getPosition: idx },
      }),
    );
  }
  if (mode === 'heat') {
    layers.push(
      new HeatmapLayer({
        id: 'heat',
        data: idx,
        getPosition: (i) => [p.lng[i], p.lat[i]],
        getWeight: 1,
        radiusPixels: vs.zoom > 9 ? 26 : 38,
        intensity: 1.1,
        threshold: 0.03,
        colorRange: HEX_RANGE,
        updateTriggers: { getPosition: idx },
      }),
    );
  }
  if (mode === 'dots' || close) {
    layers.push(
      new ScatterplotLayer({
        id: 'dots',
        data: idx,
        getPosition: (i) => [p.lng[i], p.lat[i], close ? elev(view.dist.pages[p.dist[i]]) + 700 : 0],
        getRadius: (i) => 120 + Math.min(900, Math.sqrt(p.ads[i]) * 70),
        radiusMinPixels: 1.4,
        radiusMaxPixels: 9,
        getFillColor: (i) => [...colors[p.cat[i]], 205],
        pickable: true,
        opacity: 0.9,
        parameters: { depthTest: false },
        updateTriggers: { getPosition: [idx, close, sink], getFillColor: idx },
      }),
    );
  }
  // Pages found in the last day: a ring that keeps pulsing outwards
  if (fresh.length) {
    layers.push(
      new ScatterplotLayer({
        id: 'pulse',
        data: fresh,
        getPosition: (i) => [p.lng[i], p.lat[i], mode === 'districts' ? elev(view.dist.pages[p.dist[i]]) + 900 : 0],
        stroked: true,
        filled: false,
        getRadius: 300 + pulse * 2600,
        radiusMinPixels: 2,
        getLineColor: [52, 211, 153, Math.round(255 * (1 - pulse))],
        lineWidthMinPixels: 1.4,
        parameters: { depthTest: false },
        updateTriggers: { getRadius: pulse, getLineColor: pulse, getPosition: [idx, grow] },
      }),
    );
  }
  // division borders on top, then names
  layers.push(
    new GeoJsonLayer({ id: 'divisions', data: shapes.divisions, filled: false, stroked: true, getLineColor: [196, 181, 253, 150], lineWidthMinPixels: 1.4, parameters: { depthTest: false } }),
  );
  const labels = vs.zoom >= 7.3 ? data.districts.map((d, i) => ({ ...d, i, big: false })) : data.divisions.map((d) => ({ ...d, big: true }));
  layers.push(
    new TextLayer({
      id: 'labels',
      data: labels,
      getPosition: (d) => [d.lng, d.lat, mode === 'districts' ? (d.big ? 66000 * grow + 3000 : elev(view.dist.pages[d.i]) + 2500) : 3000],
      getText: (d) => d.en,
      getSize: (d) => (d.big ? 14 : 12),
      getColor: (d) => (d.i === selected ? [251, 191, 36, 255] : [255, 255, 255, d.big ? 235 : 205]),
      fontFamily: 'Inter, system-ui, sans-serif',
      fontWeight: 700,
      fontSettings: { sdf: true },
      outlineWidth: 3,
      outlineColor: [13, 12, 26, 220],
      billboard: true,
      parameters: { depthTest: false },
      updateTriggers: { getPosition: [view, grow, mode], getColor: selected },
    }),
  );

  const tooltip = ({ object, layer, coordinate }) => {
    if (!layer) return null;
    let html;
    const box = (title, rows) => `<div style="font:600 13px Inter,system-ui;margin-bottom:4px">${title}</div>${rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:18px;font:12px Inter,system-ui;opacity:.85"><span>${k}</span><b>${v}</b></div>`).join('')}`;
    if ((layer.id === 'blocks' || layer.id === 'land') && object) {
      const i = object.properties.id;
      html = box(`${object.properties.en} <span style="opacity:.6">· ${data.divisions[data.districts[i].div].en}</span>`, [
        ['Pages', formatNumber(view.dist.pages[i])],
        ['Ads', formatNumber(view.dist.ads[i])],
        ['With contact', formatNumber(view.dist.contact[i])],
      ]);
    } else if (layer.id === 'hex' && object) {
      const n = object.count ?? object.points?.length ?? object.elevationValue ?? 0;
      const d = coordinate ? districtAt(shapes.districts.features, coordinate) : null;
      html = box(d != null ? data.districts[d].en : 'This spot', [['Pages here', formatNumber(n)]]);
    } else if (layer.id === 'dots' && object != null) {
      const i = object;
      const a = p.area[i] >= 0 ? data.areas[p.area[i]].en : data.districts[p.dist[i]].en;
      html = box(data.categories[p.cat[i]], [['Where', a], ['Ads', formatNumber(p.ads[i])], ['Contact', p.flags[i] & 1 ? 'yes' : '—']]);
    } else return null;
    return { html, style: { background: 'rgba(13,12,26,0.92)', color: '#fff', borderRadius: '12px', padding: '10px 12px', border: '1px solid rgba(167,139,250,0.35)', boxShadow: '0 12px 30px rgba(0,0,0,0.35)' } };
  };

  const click = ({ object, layer, coordinate }) => {
    if (!layer) return onSelect(null);
    if ((layer.id === 'blocks' || layer.id === 'land') && object) return onSelect(object.properties.id);
    if (coordinate) {
      const d = districtAt(shapes.districts.features, coordinate);
      if (d != null) onSelect(d);
    }
  };

  return (
    <div ref={box} className="absolute inset-0">
      <DeckGL
        viewState={vs}
        onViewStateChange={({ viewState, interactionState }) => {
          const user = interactionState?.isDragging || interactionState?.isZooming || interactionState?.isPanning || interactionState?.isRotating;
          if (user) {
            onStopRotate();
            flyUntil.current = 0;
            return setVs({ ...viewState, transitionDuration: 0 });
          }
          // during a flight only the flight moves the camera (a click's own "stopped" update would cancel it)
          if (performance.now() < flyUntil.current && !viewState.transitionDuration) return;
          setVs(viewState);
        }}
        controller={{ dragRotate: true, touchRotate: true, inertia: 300 }}
        layers={layers}
        getTooltip={tooltip}
        onClick={click}
        getCursor={({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab')}
      />
    </div>
  );
}
