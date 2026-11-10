// The full map (signed in): every business that advertises, on a real map of Bangladesh. Far away they gather into
// numbered bubbles, closer in each one is a dot in its category's colour; a click opens its card. Contacts arrive
// already masked from the server — the real ones never reach this page.
import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  ArrowLeft, ArrowRight, Calendar, ChevronUp, Globe, Layers, Loader2, LocateFixed, Lock, LogOut, Mail, MapPin, Megaphone, MessageCircle, Moon, Phone, Search, Sun, X,
} from 'lucide-react';
import { mapStyle } from '../lib/mapStyle';
import { api, bn, bnShort, catBn, categoryColors, cn } from '../lib/util';

const BD = { center: [90.35, 23.7], zoom: 6.4 };
const APP = 'https://specter.monster';
// the list (left) and the business card (right) cover parts of the map: aim the camera at the part still visible
const pad = (card) => (window.innerWidth >= 640 ? { left: 370, right: card ? 410 : 20, top: 120, bottom: 20 } : { left: 0, right: 0, top: 120, bottom: card ? 300 : 130 });

export default function MapApp({ me, onHome, onLogout }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [theme, setTheme] = useState('night');
  const [cat, setCat] = useState(-1);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null); // point index
  const [card, setCard] = useState(null);
  const [inView, setInView] = useState({ n: 0, top: [] });
  const [sheet, setSheet] = useState(false);
  const [ready, setReady] = useState(false);
  const catRef = useRef(-1); // the map's own events read the current filter from here
  catRef.current = cat;

  useEffect(() => {
    api('/map/data').then(setData).catch((e) => setErr(e.message));
  }, []);
  const colors = useMemo(() => (data ? categoryColors(data.categories.length) : []), [data]);
  const geojson = useMemo(() => {
    if (!data) return null;
    const p = data.points;
    const features = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      features.push({ type: 'Feature', id: i, properties: { i, c: p.cat[i], a: p.ads[i], on: p.flags[i] & 16 ? 1 : 0 }, geometry: { type: 'Point', coordinates: [p.lng[i], p.lat[i]] } });
    }
    return { type: 'FeatureCollection', features };
  }, [data, cat]);

  // ---------- the map (made once per theme)
  useEffect(() => {
    if (!data) return;
    let map;
    let alive = true;
    const keep = mapRef.current ? { center: mapRef.current.getCenter(), zoom: mapRef.current.getZoom(), pitch: mapRef.current.getPitch(), bearing: mapRef.current.getBearing() } : null;
    mapRef.current?.remove();
    setReady(false);
    mapStyle(theme).then((style) => {
      if (!alive) return;
      map = new maplibregl.Map({
        container: box.current,
        style,
        center: keep?.center || [89.2, 23.4],
        zoom: keep?.zoom ?? 5.4,
        pitch: keep?.pitch ?? 0,
        bearing: keep?.bearing ?? 0,
        maxBounds: [[85.5, 19.5], [95.5, 27.8]],
        attributionControl: { compact: true },
        dragRotate: true,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.on('load', () => {
        const colorExpr = ['match', ['get', 'c'], ...colors.flatMap((c, i) => [i, c]), '#9491aa'];
        map.addSource('biz', { type: 'geojson', data: geojson, cluster: true, clusterRadius: 46, clusterMaxZoom: 12, clusterProperties: { ads: ['+', ['get', 'a']] } });
        map.addLayer({
          id: 'heat',
          type: 'heatmap',
          source: 'biz',
          maxzoom: 9,
          paint: {
            'heatmap-weight': ['case', ['has', 'point_count'], ['min', 1, ['/', ['get', 'point_count'], 40]], 0.3],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 9, 2],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 18, 9, 40],
            'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, 'rgba(91,63,214,0.5)', 0.45, '#8b5cf6', 0.7, '#f472b6', 1, '#fbbf24'],
            'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 6.5, theme === 'night' ? 0.75 : 0.45, 9, 0],
          },
        });
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'biz',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': ['step', ['get', 'point_count'], '#7F63FB', 50, '#a855f7', 300, '#e879f9', 1500, '#fbbf24'],
            'circle-radius': ['step', ['get', 'point_count'], 15, 50, 20, 300, 27, 1500, 36],
            'circle-stroke-width': 6,
            'circle-stroke-color': ['step', ['get', 'point_count'], 'rgba(127,99,251,0.3)', 50, 'rgba(168,85,247,0.3)', 300, 'rgba(232,121,249,0.3)', 1500, 'rgba(251,191,36,0.3)'],
            'circle-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.75, 8, 0.95],
          },
        });
        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'biz',
          filter: ['has', 'point_count'],
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 },
          paint: { 'text-color': '#ffffff' },
        });
        map.addLayer({
          id: 'points',
          type: 'circle',
          source: 'biz',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': colorExpr,
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['+', 3, ['min', 5, ['/', ['get', 'a'], 12]]], 15, ['+', 6, ['min', 9, ['/', ['get', 'a'], 6]]]],
            'circle-stroke-width': ['case', ['boolean', ['feature-state', 'sel'], false], 4, ['==', ['get', 'on'], 1], 1.5, 0.8],
            'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#fbbf24', theme === 'night' ? 'rgba(255,255,255,0.85)' : 'rgba(24,22,42,0.6)'],
          },
        });
        map.addLayer({
          id: 'names',
          type: 'symbol',
          source: 'biz',
          minzoom: 13.5,
          filter: ['!', ['has', 'point_count']],
          layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-optional': true },
          paint: { 'text-color': theme === 'night' ? '#e9e3ff' : '#27253A', 'text-halo-color': theme === 'night' ? '#0B0A18' : '#fff', 'text-halo-width': 1.3 },
        });

        map.on('click', 'clusters', async (e) => {
          const f = e.features[0];
          const z = await map.getSource('biz').getClusterExpansionZoom(f.properties.cluster_id);
          map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.3, duration: 700 });
        });
        map.on('click', 'points', (e) => setSel(e.features[0].properties.i));
        for (const l of ['clusters', 'points']) {
          map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer'));
          map.on('mouseleave', l, () => (map.getCanvas().style.cursor = ''));
        }
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
        map.on('mousemove', 'points', (e) => {
          const i = e.features[0].properties.i;
          const el = document.createElement('div');
          el.style.font = '600 13px Inter, "Hind Siliguri", sans-serif';
          el.textContent = data.points.name[i];
          const sub = document.createElement('div');
          sub.style.cssText = 'font-weight:400;font-size:12px;opacity:.7;margin-top:2px';
          sub.textContent = `${catBn(data.categories[data.points.cat[i]])} · ${bn(data.points.ads[i])}টি বিজ্ঞাপন`;
          el.appendChild(sub);
          popup.setLngLat(e.features[0].geometry.coordinates).setDOMContent(el).addTo(map);
        });
        map.on('mouseleave', 'points', () => popup.remove());
        map.on('moveend', () => countInView(map));
        setReady(true);
        countInView(map);
        if (!keep) map.flyTo({ ...BD, pitch: 35, padding: pad(false), duration: 2400, essential: true });
      });
    });
    return () => {
      alive = false;
    };
  }, [data, theme]);

  // names on the points (for the closest zoom), and the filter
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map?.getSource('biz') || !geojson) return;
    for (const f of geojson.features) f.properties.n = data.points.name[f.properties.i];
    map.getSource('biz').setData(geojson);
    countInView(map);
  }, [geojson, ready]);

  // the selected point: highlighted, flown to, its card fetched
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.removeFeatureState({ source: 'biz' });
    setCard(null);
    if (sel == null) return;
    map.setFeatureState({ source: 'biz', id: sel }, { sel: true });
    const p = data.points;
    map.flyTo({ center: [p.lng[sel], p.lat[sel]], zoom: Math.max(14, map.getZoom()), pitch: 45, padding: pad(true), duration: 1400, essential: true });
    let gone = false;
    api(`/map/business/${sel}`)
      .then((c) => !gone && setCard(c))
      .catch((e) => !gone && setCard({ error: e.message }));
    return () => {
      gone = true;
    };
  }, [sel, ready]);

  function countInView(map) {
    if (!data) return;
    const b = map.getBounds();
    const p = data.points;
    const cat = catRef.current;
    let n = 0;
    const top = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      if (p.lng[i] < b._sw.lng || p.lng[i] > b._ne.lng || p.lat[i] < b._sw.lat || p.lat[i] > b._ne.lat) continue;
      n++;
      // points come biggest advertisers first, so the first 40 in view are the top 40
      if (top.length < 40) top.push(i);
    }
    setInView({ n, top });
  }
  useEffect(() => {
    if (mapRef.current && ready) countInView(mapRef.current);
  }, [cat]);

  // search by name
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!data || s.length < 2) return [];
    const out = [];
    const p = data.points;
    for (let i = 0; i < p.name.length && out.length < 8; i++) if (p.name[i].toLowerCase().includes(s)) out.push(i);
    return out;
  }, [q, data]);

  const nearMe = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => mapRef.current?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 13.5, pitch: 40, padding: pad(false), duration: 1800 }),
      () => alert('লোকেশন পাওয়া যায়নি — ব্রাউজারে লোকেশনের অনুমতি দিন।'),
    );

  const cats = useMemo(() => {
    if (!data) return [];
    const n = new Array(data.categories.length).fill(0);
    for (const c of data.points.cat) n[c]++;
    return data.categories.map((name, i) => ({ name, i, n: n[i] })).filter((c) => c.name !== 'Other').sort((a, b) => b.n - a.n).slice(0, 16);
  }, [data]);

  const dark = theme === 'night';
  const panel = dark ? 'bg-night-800/90 text-white ring-white/10' : 'bg-white/90 text-slate-900 ring-black/5';
  const p = data?.points;

  if (err) return <div className="grid h-screen place-items-center bg-night-900 p-6 text-center font-bn text-rose-200">{err}</div>;

  return (
    <div className={cn('fixed inset-0 font-bn', dark ? 'bg-night-900' : 'bg-[#F6F4FF]')}>
      <div ref={box} className="absolute inset-0" />
      {!data && (
        <div className="absolute inset-0 grid place-items-center text-brand-200">
          <span className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" /> ব্যবসাগুলো ম্যাপে বসানো হচ্ছে…</span>
        </div>
      )}

      {/* ---------- top: search + categories */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <button onClick={onHome} aria-label="হোম" className={cn('pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-lg ring-1 backdrop-blur-xl', panel)}>
            <img src="/favicon.png" alt="" className="h-7 w-7 rounded-[22%]" />
          </button>
          <div className="pointer-events-auto relative w-full max-w-md">
            <Search className={cn('pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2', dark ? 'text-white/45' : 'text-slate-400')} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={p ? `${bn(p.name.length)}টি ব্যবসার মধ্যে নাম খুঁজুন…` : 'নাম খুঁজুন…'}
              aria-label="ব্যবসার নাম খুঁজুন"
              className={cn('h-12 w-full rounded-2xl pl-11 pr-10 text-[15px] shadow-lg ring-1 backdrop-blur-xl focus:outline-none focus:ring-2 focus:ring-brand-400', panel, dark ? 'placeholder-white/40' : 'placeholder-slate-400')}
            />
            {q && (
              <button onClick={() => setQ('')} aria-label="মুছুন" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
            )}
            {results.length > 0 && (
              <ul className={cn('absolute inset-x-0 top-14 overflow-hidden rounded-2xl shadow-2xl ring-1 backdrop-blur-xl', panel)}>
                {results.map((i) => (
                  <li key={i}>
                    <button onClick={() => { setSel(i); setQ(''); }} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left', dark ? 'hover:bg-white/[0.06]' : 'hover:bg-brand-50')}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[p.cat[i]] }} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{p.name[i]}</span>
                        <span className="block truncate text-xs opacity-60">{catBn(data.categories[p.cat[i]])} · {placeOf(data, i)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="pointer-events-auto ml-auto flex gap-2">
            <IconBtn panel={panel} onClick={() => setTheme(dark ? 'day' : 'night')} label={dark ? 'দিনের ম্যাপ' : 'রাতের ম্যাপ'}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</IconBtn>
            <IconBtn panel={panel} onClick={nearMe} label="আমার কাছে"><LocateFixed className="h-5 w-5" /></IconBtn>
            <IconBtn panel={panel} onClick={onLogout} label="লগআউট"><LogOut className="h-5 w-5" /></IconBtn>
          </div>
        </div>
        <div className="pointer-events-auto mt-2.5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <Chip on={cat === -1} dark={dark} onClick={() => setCat(-1)}><Layers className="h-3.5 w-3.5" /> সব</Chip>
          {cats.map((c) => (
            <Chip key={c.i} on={cat === c.i} dark={dark} onClick={() => setCat(cat === c.i ? -1 : c.i)}>
              <span className="h-2 w-2 rounded-full" style={{ background: colors[c.i] }} /> {catBn(c.name)} <span className="opacity-50">{bnShort(c.n)}</span>
            </Chip>
          ))}
        </div>
      </div>

      {/* ---------- left / bottom: the biggest advertisers in view */}
      {data && (
        <aside
          className={cn(
            'absolute z-10 flex flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl transition-all',
            panel,
            'inset-x-0 bottom-0 rounded-t-[28px] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:top-[132px] sm:w-[340px] sm:rounded-[28px]',
            sheet ? 'max-h-[70svh]' : 'max-h-[118px] sm:max-h-none',
          )}
          aria-label="এই এলাকার ব্যবসা"
        >
          <button onClick={() => setSheet((s) => !s)} className="flex items-center justify-between px-5 pb-3 pt-4 text-left sm:pointer-events-none">
            <span>
              <span className="block text-xs font-semibold uppercase tracking-[0.12em] opacity-50">ম্যাপের এই অংশে</span>
              <span className="font-display text-2xl font-extrabold tabular-nums">{bn(inView.n)} <span className="text-base font-semibold opacity-60">ব্যবসা</span></span>
            </span>
            <ChevronUp className={cn('h-5 w-5 opacity-60 transition sm:hidden', sheet && 'rotate-180')} />
          </button>
          <ul className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
            {inView.top.map((i) => (
              <li key={i}>
                <button onClick={() => setSel(i)} className={cn('flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition', sel === i ? 'bg-amber-400/15 ring-1 ring-inset ring-amber-300/40' : dark ? 'hover:bg-white/[0.06]' : 'hover:bg-brand-50')}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-night-900" style={{ background: colors[p.cat[i]] }}>{initials(p.name[i])}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{p.name[i]}</span>
                    <span className="block truncate text-xs opacity-55">{catBn(data.categories[p.cat[i]])} · {placeOf(data, i)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-sm font-bold tabular-nums">{bn(p.ads[i])}</span>
                    <span className="block text-[10px] opacity-50">বিজ্ঞাপন</span>
                  </span>
                </button>
              </li>
            ))}
            {!inView.top.length && <li className="px-3 py-6 text-center text-sm opacity-60">এই অংশে কোনো ব্যবসা নেই — ম্যাপ সরিয়ে দেখুন</li>}
          </ul>
        </aside>
      )}

      {/* ---------- right: one business */}
      {sel != null && data && (
        <BusinessCard i={sel} data={data} card={card} colors={colors} dark={dark} panel={panel} onClose={() => setSel(null)} />
      )}
    </div>
  );
}

const initials = (s) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const placeOf = (data, i) => (data.points.area[i] >= 0 ? `${data.areas[data.points.area[i]]}, ` : '') + data.districts[data.points.dist[i]].en;

function IconBtn({ panel, onClick, label, children }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg ring-1 backdrop-blur-xl transition hover:scale-105', panel)}>
      {children}
    </button>
  );
}

function Chip({ on, dark, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold shadow-md ring-1 backdrop-blur-xl transition',
        on ? 'bg-brand-600 text-white ring-brand-400' : dark ? 'bg-night-800/85 text-white/85 ring-white/10 hover:bg-night-700' : 'bg-white/90 text-slate-700 ring-black/5 hover:bg-white',
      )}
    >
      {children}
    </button>
  );
}

function BusinessCard({ i, data, card, colors, dark, panel, onClose }) {
  const p = data.points;
  const color = colors[p.cat[i]];
  const contacts = card && !card.error
    ? [
        [Phone, 'ফোন', card.phone],
        [MessageCircle, 'WhatsApp', card.whatsapp],
        [Mail, 'ইমেইল', card.email],
        [Globe, 'ওয়েবসাইট', card.website],
      ].filter(([, , v]) => v)
    : [];
  return (
    <aside className={cn('absolute z-20 flex animate-fade-up flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl', panel, 'inset-x-0 bottom-0 max-h-[82svh] rounded-t-[28px] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-4 sm:max-h-none sm:w-[380px] sm:rounded-[28px]')} aria-label={p.name[i]}>
      <div className="relative p-6 pb-5" style={{ background: `linear-gradient(135deg, ${color}55, transparent 70%)` }}>
        <button onClick={onClose} aria-label="বন্ধ করুন" className="absolute right-4 top-4 rounded-full p-2 opacity-70 hover:bg-white/10 hover:opacity-100"><X className="h-5 w-5" /></button>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-night-900 shadow-lg" style={{ background: color }}>{initials(p.name[i])}</span>
        <h2 className="mt-4 pr-8 text-xl font-bold leading-snug">{p.name[i]}</h2>
        <p className="mt-1 text-sm opacity-70">{catBn(data.categories[p.cat[i]])}</p>
        <p className="mt-3 flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 text-brand-300" /> {placeOf(data, i)}</p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-6">
        <div className="grid grid-cols-2 gap-2.5">
          <Stat icon={Megaphone} label="বিজ্ঞাপন" value={bn(p.ads[i])} dark={dark} />
          <Stat icon={Calendar} label="বিজ্ঞাপন শুরু" value={p.since[i] >= 0 ? new Date(data.epoch + p.since[i] * 864e5).toLocaleDateString('bn-BD', { month: 'short', year: 'numeric' }) : '—'} dark={dark} />
        </div>
        {p.flags[i] & 16 ? <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> এখন বিজ্ঞাপন চলছে</p> : null}
        {!card && <div className="space-y-2">{[0, 1, 2].map((k) => <div key={k} className="h-11 animate-pulse rounded-xl bg-white/[0.06]" />)}</div>}
        {card?.error && <p className="text-sm text-rose-300">{card.error}</p>}
        {card?.hook && (
          <blockquote className={cn('rounded-2xl border-l-4 px-4 py-3 text-sm italic', dark ? 'border-brand-400 bg-white/[0.04] text-white/80' : 'border-brand-500 bg-brand-50 text-slate-700')}>“{card.hook}”</blockquote>
        )}
        {contacts.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">যোগাযোগ</p>
            <ul className="space-y-2">
              {contacts.map(([Icon, label, v]) => (
                <li key={label} className={cn('flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm', dark ? 'bg-white/[0.05]' : 'bg-slate-100')}>
                  <span className="flex items-center gap-2.5"><Icon className="h-4 w-4 opacity-60" /> <span className="select-none tabular-nums tracking-wide">{v}</span></span>
                  <Lock className="h-4 w-4 opacity-40" aria-label="লক করা" />
                </li>
              ))}
            </ul>
          </div>
        )}
        {card && !card.error && (
          <a href={`${APP}/login`} target="_blank" rel="noreferrer" className="btn-primary w-full">
            আসল নম্বর ও ইমেইল দেখুন <ArrowRight className="h-4 w-4" />
          </a>
        )}
        {card && !card.error && <p className="text-center text-xs opacity-55">একই অ্যাকাউন্ট দিয়ে FB Lead Finder-এ লগইন করুন — সেখানে সম্পূর্ণ যোগাযোগের তথ্য, এক্সপোর্ট আর আরও অনেক কিছু।</p>}
      </div>
    </aside>
  );
}

function Stat({ icon: Icon, label, value, dark }) {
  return (
    <div className={cn('rounded-2xl px-3.5 py-3', dark ? 'bg-white/[0.05]' : 'bg-slate-100')}>
      <p className="flex items-center gap-1.5 text-xs opacity-55"><Icon className="h-3.5 w-3.5" /> {label}</p>
      <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}
