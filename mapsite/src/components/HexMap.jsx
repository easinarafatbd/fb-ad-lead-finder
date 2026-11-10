// The hero's map: Bangladesh drawn as ~800 hexagon tiles (about 8 km across), white where nobody advertises and
// violet → magenta → red where many businesses do, tilted in 3D, with floating cards on the busiest districts.
// No map tiles at all — only our district shapes and the teaser's coarse counts (no names) — so it loads at once.
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { compact, num } from '../lib/util';

const R = 8.2; // hexagon radius, km
const KM_LAT = 110.9;
const LAT0 = 23.7;
const KM_LNG = 111.3 * Math.cos((LAT0 * Math.PI) / 180);
const ORIGIN = [88.0, 20.5];
const toXY = (lng, lat) => [(lng - ORIGIN[0]) * KM_LNG, (lat - ORIGIN[1]) * KM_LAT];
const toLngLat = (x, y) => [ORIGIN[0] + x / KM_LNG, ORIGIN[1] + y / KM_LAT];
// pointy-top hexagons in axial coordinates (q, r)
const center = (q, r) => toLngLat(R * Math.sqrt(3) * (q + r / 2), R * 1.5 * r);
function hexOf(lng, lat) {
  const [x, y] = toXY(lng, lat);
  const q = ((Math.sqrt(3) / 3) * x - y / 3) / R;
  const r = ((2 / 3) * y) / R;
  // cube rounding
  let rx = Math.round(q);
  let rz = Math.round(r);
  const ry = Math.round(-q - r);
  const dx = Math.abs(rx - q);
  const dz = Math.abs(rz - r);
  const dy = Math.abs(ry + q + r);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dz > dy) rz = -rx - ry;
  return `${rx},${rz}`;
}
function ring(q, r, scale) {
  const [cx, cy] = toXY(...center(q, r));
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 30) * Math.PI) / 180;
    pts.push(toLngLat(cx + R * scale * Math.cos(a), cy + R * scale * Math.sin(a)));
  }
  pts.push(pts[0]);
  return [pts];
}
function inside([x, y], feature) {
  for (const poly of feature.geometry.coordinates) {
    let c = false;
    const ring0 = poly[0];
    for (let i = 0, j = ring0.length - 1; i < ring0.length; j = i++) {
      if ((ring0[i][1] > y) !== (ring0[j][1] > y) && x < ((ring0[j][0] - ring0[i][0]) * (y - ring0[i][1])) / (ring0[j][1] - ring0[i][1]) + ring0[i][0]) c = !c;
    }
    if (c) return true;
  }
  return false;
}

/** Every hexagon whose centre is in Bangladesh, with its district. */
function buildHexes(shapes) {
  const boxes = shapes.features.map((f) => {
    let w = 999, s = 999, e = -999, n = -999;
    for (const poly of f.geometry.coordinates) for (const [x, y] of poly[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    return { f, w, s, e, n };
  });
  const out = [];
  for (let r = -2; r < 60; r++) {
    for (let q = -40; q < 50; q++) {
      const c = center(q, r);
      if (c[0] < 87.9 || c[0] > 92.8 || c[1] < 20.5 || c[1] > 26.8) continue;
      const hit = boxes.find((b) => c[0] >= b.w && c[0] <= b.e && c[1] >= b.s && c[1] <= b.n && inside(c, b.f));
      if (hit) out.push({ q, r, key: `${q},${r}`, dist: hit.f.properties.id });
    }
  }
  return out;
}

const ICONS = [
  // a shop, a building, a bag, a storefront, a briefcase — simple outlines for the floating cards
  '<path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M9 20v-6h6v6" />',
  '<path d="M4 21V5l8-3 8 3v16M9 9h1M14 9h1M9 13h1M14 13h1M9 17h6" />',
  '<path d="M6 7h12l1 14H5L6 7zM9 7a3 3 0 016 0" />',
  '<path d="M3 10h18M5 10v10h14V10M7 6h10l2 4H5l2-4z" />',
  '<path d="M4 8h16v12H4zM9 8V5h6v3" />',
];
const TONES = ['#1A56F0', '#38BDF8', '#F59E0B', '#EC4899', '#10B981'];

export default function HexMap({ teaser, wide, zoom, cards }) {
  const box = useRef(null);

  useEffect(() => {
    let map;
    let alive = true;
    const markers = [];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (async () => {
      const shapes = await fetch('/geo/bd-districts.json').then((r) => r.json());
      if (!alive || !box.current) return;
      const hexes = buildHexes(shapes);
      const count = new Map();
      for (const [lng, lat, n] of teaser.grid) {
        const k = hexOf(lng, lat);
        count.set(k, (count.get(k) || 0) + n);
      }
      const max = Math.max(1, ...hexes.map((h) => count.get(h.key) || 0));
      const features = hexes.map((h) => {
        const n = count.get(h.key) || 0;
        return { type: 'Feature', properties: { n, t: n ? Math.log1p(n) / Math.log1p(max) : 0 }, geometry: { type: 'Polygon', coordinates: ring(h.q, h.r, 0.86) } };
      });

      map = new maplibregl.Map({
        container: box.current,
        style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': 'rgba(0,0,0,0)' } }] },
        center: [90.25, 23.75],
        zoom: zoom ?? (wide ? 6.6 : 5.9),
        pitch: wide ? 42 : 30,
        bearing: -6,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
      });
      map.on('load', () => {
        map.addSource('hex', { type: 'geojson', data: { type: 'FeatureCollection', features } });
        // the tiles: white, and from lavender to violet, magenta and red as more businesses advertise there
        map.addLayer({
          id: 'tiles',
          type: 'fill-extrusion',
          source: 'hex',
          paint: {
            'fill-extrusion-color': ['case', ['==', ['get', 'n'], 0], '#FFFFFF', ['interpolate', ['linear'], ['get', 't'], 0, '#DCE8FF', 0.3, '#A9C6FF', 0.5, '#6E9BFF', 0.68, '#3170FF', 0.82, '#1A56F0', 0.93, '#7C3AED', 1, '#F43F5E']],
            'fill-extrusion-height': 0,
            'fill-extrusion-height-transition': { duration: 1600, delay: 200 },
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 1,
            'fill-extrusion-vertical-gradient': true,
          },
        });
        requestAnimationFrame(() => map.setPaintProperty('tiles', 'fill-extrusion-height', ['case', ['==', ['get', 'n'], 0], 1800, ['+', 2600, ['*', ['^', ['get', 't'], 2.2], 26000]]]));

        // floating cards on the busiest districts
        // the busiest districts, skipping any too close to one already chosen, so no two cards overlap
        const top = [];
        for (const d of teaser.districts.map((x, i) => ({ ...x, i })).filter((x) => x.pages).sort((a, b) => b.pages - a.pages)) {
          if (top.every((o) => Math.hypot(o.lng - d.lng, o.lat - d.lat) > 1.05)) top.push(d);
          if (top.length === (cards ?? (wide ? 5 : 3))) break;
        }
        top.forEach((d, k) => {
          const el = document.createElement('div');
          // the map moves the marker element itself (transform), so the fade-in runs on an inner element
          el.innerHTML = `<div class="hexcard" style="animation-delay:${900 + k * 160}ms">
            <div class="hexcard-body">
              <span class="hexcard-icon" style="background:${TONES[k % TONES.length]}">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k % ICONS.length]}</svg>
              </span>
              <span><span class="hexcard-name"></span><span class="hexcard-num"></span></span>
            </div>
            <span class="hexcard-pin"></span></div>`;
          el.querySelector('.hexcard-name').textContent = d.en;
          el.querySelector('.hexcard-num').textContent = `${num(d.pages)}`;
          el.title = `${d.en}: ${num(d.pages)} businesses advertising${d.new7 ? ` · +${compact(d.new7)} this week` : ''}`;
          markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([d.lng, d.lat]).addTo(map));
        });

        // a slow sway, never a full turn — the cards stay readable
        if (!reduce) {
          let dir = 1;
          const sway = () => {
            dir = -dir;
            map.easeTo({ bearing: dir * 7, duration: 14000, easing: (x) => 0.5 - Math.cos(Math.PI * x) / 2 });
          };
          map.on('moveend', sway);
          sway();
        }
      });
    })();
    return () => {
      alive = false;
      markers.forEach((m) => m.remove());
      map?.remove();
    };
  }, [teaser, wide, zoom, cards]);

  return <div ref={box} className="absolute inset-0" aria-label="Map of Bangladesh: where businesses run Facebook ads" role="img" />;
}
