// The landing page's background: a real map of Bangladesh at night, tilted in 3D, slowly turning, with a glow where
// businesses advertise (a coarse grid — no names) and a pulse each time a new ad appears in the live feed.
// All motion is MapLibre's own (GPU), React does not redraw it — that is what keeps it smooth.
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { mapStyle } from '../lib/mapStyle';
import { catBn } from '../lib/util';

const HEAT = ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.15, '#3b2a8f', 0.35, '#6A47F0', 0.55, '#a855f7', 0.75, '#f472b6', 0.92, '#fbbf24', 1, '#fff7d6'];

export default function HeroMap({ teaser, onPulse }) {
  const box = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    let map;
    let alive = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mapStyle('night', { labels: false }).then((style) => {
      if (!alive || !box.current) return;
      const wide = box.current.clientWidth > 900;
      map = new maplibregl.Map({
        container: box.current,
        style,
        // Bangladesh sits in the right part of the screen (the headline is on the left): the padding moves the
        // map's centre, so the slow turn spins Bangladesh in place instead of swinging it across the screen
        center: [90.3, 23.75],
        zoom: wide ? 6.15 : 5.6,
        pitch: 52,
        bearing: -18,
        interactive: false,
        attributionControl: { compact: true },
        fadeDuration: 0,
      });
      mapRef.current = map;
      map.setPadding(wide ? { left: box.current.clientWidth * 0.5, top: 40, right: 0, bottom: box.current.clientHeight * 0.18 } : { top: box.current.clientHeight * 0.55, bottom: 0, left: 0, right: 0 });
      map.on('load', async () => {
        // the 64 districts as glowing 3D blocks: taller and warmer where more businesses advertise
        const shapes = await fetch('/geo/bd-districts.json').then((r) => r.json());
        const max = Math.max(1, ...teaser.districts.map((d) => d.pages));
        for (const f of shapes.features) f.properties.t = Math.log1p(teaser.districts[f.properties.id]?.pages || 0) / Math.log1p(max);
        if (!alive) return;
        map.addSource('bd', { type: 'geojson', data: shapes });
        map.addLayer({
          id: 'bd-blocks',
          type: 'fill-extrusion',
          source: 'bd',
          paint: {
            'fill-extrusion-color': ['interpolate', ['linear'], ['get', 't'], 0, '#4a36b8', 0.35, '#6d4cf5', 0.6, '#9b6bff', 0.8, '#e055f5', 0.92, '#ff7ac3', 1, '#ffc93c'],
            'fill-extrusion-height': 0,
            'fill-extrusion-height-transition': { duration: 2400, delay: 300 },
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.92,
            'fill-extrusion-vertical-gradient': true,
          },
        });
        map.addLayer({ id: 'bd-lines', type: 'line', source: 'bd', paint: { 'line-color': 'rgba(216,206,255,0.35)', 'line-width': 0.8 } });
        requestAnimationFrame(() => map.setPaintProperty('bd-blocks', 'fill-extrusion-height', ['+', 800, ['*', ['^', ['get', 't'], 2.4], 70000]]));
        map.addSource('grid', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: teaser.grid.map(([lng, lat, n]) => ({ type: 'Feature', properties: { n }, geometry: { type: 'Point', coordinates: [lng, lat] } })) },
        });
        map.addLayer({
          id: 'heat',
          type: 'heatmap',
          source: 'grid',
          paint: {
            'heatmap-weight': ['interpolate', ['linear'], ['get', 'n'], 1, 0.25, 50, 1],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 2, 8, 3.2],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 18, 8, 40],
            'heatmap-color': HEAT,
            'heatmap-opacity': 0,
            'heatmap-opacity-transition': { duration: 2200 },
          },
        });
        map.addLayer({
          id: 'sparks',
          type: 'circle',
          source: 'grid',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 1, 1.2, 200, 4],
            'circle-color': '#e9e3ff',
            'circle-opacity': 0,
            'circle-opacity-transition': { duration: 2600 },
            'circle-blur': 0.4,
          },
        });
        // fade the glow in, then turn slowly forever
        requestAnimationFrame(() => {
          map.setPaintProperty('heat', 'heatmap-opacity', 0.0);
          map.setPaintProperty('sparks', 'circle-opacity', 0.0);
        });
        if (!reduce) {
          const spin = () => map.rotateTo(map.getBearing() + 40, { duration: 60000, easing: (t) => t });
          map.on('moveend', spin);
          spin();
        }
      });
    });
    return () => {
      alive = false;
      map?.remove();
    };
  }, [teaser]);

  // a new ad in the live feed: a ring that pulses on its spot
  useEffect(() => {
    if (!onPulse) return;
    return onPulse((item) => {
      const map = mapRef.current;
      // phones: the headline covers the map, a label there would sit on the text
      if (!map || !item?.lng || window.innerWidth < 900) return;
      const el = document.createElement('div');
      el.className = 'relative';
      el.innerHTML = `<span class="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-emerald-400/90 animate-ping2"></span><span class="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-emerald-300 ring-2 ring-emerald-200/60"></span>
        <span class="absolute left-3 -top-3 whitespace-nowrap rounded-full bg-night-900/85 px-2 py-0.5 font-bn text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-300/30">${catBn(item.cat).replace(/[<>&]/g, '')}</span>`;
      const marker = new maplibregl.Marker({ element: el }).setLngLat([item.lng, item.lat]).addTo(map);
      setTimeout(() => marker.remove(), 4500);
    });
  }, [onPulse]);

  return <div ref={box} className="absolute inset-0" aria-hidden="true" />;
}
