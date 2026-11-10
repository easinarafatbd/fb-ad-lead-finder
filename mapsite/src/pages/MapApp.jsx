// The full map (signed in): every business that advertises, on a real map of Bangladesh. Far away they gather into
// numbered bubbles, closer in each one is a dot in its category's colour; a click opens its card. Contacts arrive
// already masked from the server — the real ones never reach this page.
import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Calendar, ChevronUp, Clapperboard, ExternalLink, Globe, Layers, Loader2, LocateFixed, Lock, LogOut, Mail, MapPin, Megaphone, MessageCircle, MessagesSquare, Moon, Phone, Search, Share2, Sparkles, Sun, Tag, Wrench, X,
} from 'lucide-react';
import { mapStyle } from '../lib/mapStyle';
import { api, categoryColors, cn, compact, num } from '../lib/util';

const BD = { center: [90.35, 23.7], zoom: 6.4 };
const APP = 'https://specter.monster';
// opportunity signals (bits set by the server, geo/publicMap.js SIG) — what a business may need
const SIGNALS = [
  [32, 'No website', Globe, 'Pitch a website or online store'],
  [64, 'Messenger orders', MessagesSquare, 'Pitch a chatbot or auto-replies'],
  [128, 'WhatsApp orders', MessageCircle, 'Pitch WhatsApp automation'],
  [2048, 'Image ads only', Clapperboard, 'Pitch video ads and reels'],
  [256, 'WordPress / Woo', Wrench, 'Pitch speed, plugins and care plans'],
  [512, 'Shopify', Wrench, 'Pitch Shopify apps and design'],
  [16384, 'Advertising 6+ months', Calendar, 'A steady ad budget'],
  [32768, 'New this week', Sparkles, 'Just started advertising'],
  [4096, 'Runs discounts', Tag, 'Price-led seller'],
];
// the list (left) and the business card (right) cover parts of the map: aim the camera at the part still visible
const pad = (card) => (window.innerWidth >= 640 ? { left: 370, right: card ? 410 : 20, top: 120, bottom: 20 } : { left: 0, right: 0, top: 120, bottom: card ? 300 : 130 });

export default function MapApp({ me, onHome, onLogout, go }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [theme, setTheme] = useState('day');
  const [cat, setCat] = useState(-1);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null); // point index
  const [card, setCard] = useState(null);
  const [inView, setInView] = useState({ n: 0, top: [] });
  const [sheet, setSheet] = useState(false);
  const [ready, setReady] = useState(false);
  const [sig, setSig] = useState(0);
  const catRef = useRef(-1); // the map's own events read the current filters from here
  catRef.current = cat;
  const sigRef = useRef(0);
  sigRef.current = sig;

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
      if (sig && !(p.flags[i] & sig)) continue;
      features.push({ type: 'Feature', id: i, properties: { i, c: p.cat[i], a: p.ads[i], on: p.flags[i] & 16 ? 1 : 0 }, geometry: { type: 'Point', coordinates: [p.lng[i], p.lat[i]] } });
    }
    return { type: 'FeatureCollection', features };
  }, [data, cat, sig]);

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
        if (!data.locked) map.addLayer({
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
          sub.textContent = `${data.categories[data.points.cat[i]]} · ${num(data.points.ads[i])} ads`;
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
    const sig = sigRef.current;
    let n = 0;
    const top = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      if (sig && !(p.flags[i] & sig)) continue;
      if (p.lng[i] < b._sw.lng || p.lng[i] > b._ne.lng || p.lat[i] < b._sw.lat || p.lat[i] > b._ne.lat) continue;
      n++;
      // points come biggest advertisers first, so the first 40 in view are the top 40
      if (top.length < 40) top.push(i);
    }
    setInView({ n, top });
  }
  useEffect(() => {
    if (mapRef.current && ready) countInView(mapRef.current);
  }, [cat, sig]);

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
      () => alert('Could not get your location — allow location access in your browser.'),
    );

  const cats = useMemo(() => {
    if (!data) return [];
    const n = new Array(data.categories.length).fill(0);
    for (const c of data.points.cat) n[c]++;
    return data.categories.map((name, i) => ({ name, i, n: n[i] })).filter((c) => c.name !== 'Other').sort((a, b) => b.n - a.n).slice(0, 16);
  }, [data]);

  const sigCount = useMemo(() => {
    if (!data) return {};
    const out = {};
    for (const [bit] of SIGNALS) out[bit] = 0;
    for (const f of data.points.flags) for (const [bit] of SIGNALS) if (f & bit) out[bit]++;
    return out;
  }, [data]);

  const dark = theme === 'night';
  const panel = dark ? 'bg-night-800/90 text-white ring-white/10' : 'bg-white/90 text-slate-900 ring-black/5';
  const p = data?.points;

  if (err) return <div className="grid h-screen place-items-center bg-[#F7F6FF] p-6 text-center font-bn text-rose-600">{err}</div>;

  return (
    <div className={cn('fixed inset-0 font-bn', dark ? 'bg-night-900' : 'bg-[#F6F4FF]')}>
      <div ref={box} className="absolute inset-0" />
      {!data && (
        <div className="absolute inset-0 grid place-items-center text-brand-700">
          <span className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" /> Placing businesses on the map…</span>
        </div>
      )}

      {/* ---------- top: search + categories */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <button onClick={onHome} aria-label="Home" className={cn('pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-lg ring-1 backdrop-blur-xl', panel)}>
            <img src="/favicon.png" alt="" className="h-7 w-7 rounded-[22%]" />
          </button>
          <div className="pointer-events-auto relative w-full max-w-md">
            <Search className={cn('pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2', dark ? 'text-white/45' : 'text-slate-400')} />
            <input
              value={q}
              disabled={!!data?.locked}
              onChange={(e) => setQ(e.target.value)}
              placeholder={data?.locked ? 'Search by name — on paid plans' : p ? `Search ${num(p.name.length)} businesses by name…` : 'Search by name…'}
              aria-label="Search businesses by name"
              className={cn('h-12 w-full rounded-2xl pl-11 pr-10 text-[15px] shadow-lg ring-1 backdrop-blur-xl focus:outline-none focus:ring-2 focus:ring-brand-400', panel, dark ? 'placeholder-white/40' : 'placeholder-slate-400')}
            />
            {q && (
              <button onClick={() => setQ('')} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
            )}
            {results.length > 0 && (
              <ul className={cn('absolute inset-x-0 top-14 overflow-hidden rounded-2xl shadow-2xl ring-1 backdrop-blur-xl', panel)}>
                {results.map((i) => (
                  <li key={i}>
                    <button onClick={() => { setSel(i); setQ(''); }} className={cn('flex w-full items-center gap-3 px-4 py-3 text-left', dark ? 'hover:bg-white/[0.06]' : 'hover:bg-brand-50')}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[p.cat[i]] }} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{p.name[i]}</span>
                        <span className="block truncate text-xs opacity-60">{data.categories[p.cat[i]]} · {placeOf(data, i)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="pointer-events-auto ml-auto flex gap-2">
            <IconBtn panel={panel} onClick={() => setTheme(dark ? 'day' : 'night')} label={dark ? 'Day map' : 'Night map'}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</IconBtn>
            <IconBtn panel={panel} onClick={nearMe} label="Near me"><LocateFixed className="h-5 w-5" /></IconBtn>
            <IconBtn panel={panel} onClick={onLogout} label="Log out"><LogOut className="h-5 w-5" /></IconBtn>
          </div>
        </div>
        <div className="pointer-events-auto mt-2.5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <Chip on={cat === -1} dark={dark} onClick={() => setCat(-1)}><Layers className="h-3.5 w-3.5" /> All</Chip>
          {cats.map((c) => (
            <Chip key={c.i} on={cat === c.i} dark={dark} onClick={() => setCat(cat === c.i ? -1 : c.i)}>
              <span className="h-2 w-2 rounded-full" style={{ background: colors[c.i] }} /> {c.name} <span className="opacity-50">{compact(c.n)}</span>
            </Chip>
          ))}
        </div>
        <div className="pointer-events-auto mt-1.5 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider', dark ? 'bg-white/10 text-white/70' : 'bg-brand-50 text-brand-700')}>Opportunities</span>
          {SIGNALS.map(([bit, label, Icon]) => (
            <Chip key={bit} on={sig === bit} dark={dark} onClick={() => setSig(sig === bit ? 0 : bit)}>
              <Icon className="h-3.5 w-3.5" /> {label} <span className="opacity-50">{compact(sigCount[bit] || 0)}</span>
            </Chip>
          ))}
        </div>
        {data?.locked && (
          <a href={`${APP}/billing`} target="_blank" rel="noreferrer" className="pointer-events-auto mt-2 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-brand-500 py-1.5 pl-1.5 pr-4 text-[13px] font-semibold text-white shadow-glow">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20"><Lock className="h-3.5 w-3.5" /></span>
            Business names are hidden on the free plan — see who they are <ArrowRight className="h-4 w-4" />
          </a>
        )}
      </div>

      {/* ---------- left / bottom: the biggest advertisers in view */}
      {data && (
        <aside
          className={cn(
            'absolute z-10 flex flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl transition-all',
            panel,
            'inset-x-0 bottom-0 rounded-t-[28px] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[340px] sm:rounded-[28px]',
            data.locked ? 'sm:top-[226px]' : 'sm:top-[178px]',
            sheet ? 'max-h-[70svh]' : 'max-h-[118px] sm:max-h-none',
          )}
          aria-label="Businesses in this area"
        >
          <button onClick={() => setSheet((s) => !s)} className="flex items-center justify-between px-5 pb-3 pt-4 text-left sm:pointer-events-none">
            <span>
              <span className="block text-xs font-semibold uppercase tracking-[0.12em] opacity-50">In this part of the map</span>
              <span className="font-display text-2xl font-extrabold tabular-nums">{num(inView.n)} <span className="text-base font-semibold opacity-60">businesses</span></span>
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
                    <span className="block truncate text-xs opacity-55">{data.categories[p.cat[i]]} · {placeOf(data, i)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-display text-sm font-bold tabular-nums">{num(p.ads[i])}</span>
                    <span className="block text-[10px] opacity-50">ads</span>
                  </span>
                </button>
              </li>
            ))}
            {!inView.top.length && <li className="px-3 py-6 text-center text-sm opacity-60">No businesses here — move the map</li>}
          </ul>
        </aside>
      )}

      {/* ---------- right: one business */}
      {sel != null && data && (
        <BusinessCard i={sel} data={data} card={card} colors={colors} dark={dark} panel={panel} go={go} onClose={() => setSel(null)} />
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

function BusinessCard({ i, data, card, colors, dark, panel, go, onClose }) {
  const p = data.points;
  const color = colors[p.cat[i]];
  const contacts = card && !card.error
    ? [
        [Phone, 'Phone', card.phone],
        [MessageCircle, 'WhatsApp', card.whatsapp],
        [Mail, 'Email', card.email],
        [Globe, 'Website', card.website],
      ].filter(([, , v]) => v)
    : [];
  return (
    <aside className={cn('absolute z-20 flex animate-fade-up flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl', panel, 'inset-x-0 bottom-0 max-h-[82svh] rounded-t-[28px] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-4 sm:max-h-none sm:w-[380px] sm:rounded-[28px]')} aria-label={p.name[i]}>
      <div className="relative p-6 pb-5" style={{ background: `linear-gradient(135deg, ${color}55, transparent 70%)` }}>
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 opacity-70 hover:bg-white/10 hover:opacity-100"><X className="h-5 w-5" /></button>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-night-900 shadow-lg" style={{ background: color }}>{initials(p.name[i])}</span>
        <h2 className="mt-4 pr-8 text-xl font-bold leading-snug">{p.name[i]}</h2>
        <p className="mt-1 text-sm opacity-70">{data.categories[p.cat[i]]}</p>
        <p className="mt-3 flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 text-brand-300" /> {placeOf(data, i)}</p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-6">
        <div className="grid grid-cols-2 gap-2.5">
          <Stat icon={Megaphone} label="Ads" value={num(p.ads[i])} dark={dark} />
          <Stat icon={Calendar} label="Advertising since" value={p.since[i] >= 0 ? new Date(data.epoch + p.since[i] * 864e5).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—'} dark={dark} />
        </div>
        {p.flags[i] & 16 ? <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Running ads now</p> : null}
        {!card && <div className="space-y-2">{[0, 1, 2].map((k) => <div key={k} className="h-11 animate-pulse rounded-xl bg-white/[0.06]" />)}</div>}
        {card?.error && <p className="text-sm text-rose-300">{card.error}</p>}
        {/* what this business may need */}
        {SIGNALS.some(([bit]) => p.flags[i] & bit) && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Opportunity signals</p>
            <ul className="space-y-1.5">
              {SIGNALS.filter(([bit]) => p.flags[i] & bit).map(([bit, label, Icon, pitch]) => (
                <li key={bit} className={cn('flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm', dark ? 'bg-white/[0.05]' : 'bg-brand-50')}>
                  <Icon className="h-4 w-4 shrink-0 text-brand-600" />
                  <span className="font-semibold">{label}</span>
                  <span className="ml-auto truncate text-xs opacity-60">{pitch}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {card && !card.error && (card.offers?.length > 0 || card.orderVia?.length > 0 || card.formats?.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {[...(card.orderVia || []).map((x) => `Orders via ${x}`), ...(card.formats || []), ...(card.offers || [])].map((x) => (
              <span key={x} className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', dark ? 'bg-white/10' : 'bg-ink-100 text-ink-700')}>{x}</span>
            ))}
            {card.priceMin ? <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', dark ? 'bg-white/10' : 'bg-ink-100 text-ink-700')}>Prices ৳{card.priceMin}{card.priceMax && card.priceMax !== card.priceMin ? `–${card.priceMax}` : ''}</span> : null}
          </div>
        )}
        {card?.hook && (
          <blockquote className={cn('rounded-2xl border-l-4 px-4 py-3 text-sm italic', dark ? 'border-brand-400 bg-white/[0.04] text-white/80' : 'border-brand-500 bg-brand-50 text-slate-700')}>“{card.hook}”</blockquote>
        )}
        {contacts.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Contacts</p>
            <ul className="space-y-2">
              {contacts.map(([Icon, label, v]) => (
                <li key={label} className={cn('flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm', dark ? 'bg-white/[0.05]' : 'bg-slate-100')}>
                  <span className="flex items-center gap-2.5"><Icon className="h-4 w-4 opacity-60" /> <span className="select-none tabular-nums tracking-wide">{v}</span></span>
                  <Lock className="h-4 w-4 opacity-40" aria-label="Locked" />
                </li>
              ))}
            </ul>
          </div>
        )}
        {card?.locked && (
          <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-4 text-white">
            <p className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> Name hidden on the free plan</p>
            <p className="mt-1 text-sm text-white/80">Upgrade to see who this is — their name, their ad text, their Facebook Page and contacts.</p>
            <a href={`${APP}/billing`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-brand-700">See plans <ArrowRight className="h-4 w-4" /></a>
          </div>
        )}
        {card && !card.error && !card.locked && (
          <div className="grid grid-cols-2 gap-2">
            <a href={card.adLibrary} target="_blank" rel="noreferrer" className={cn('flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold ring-1', dark ? 'ring-white/15 hover:bg-white/10' : 'bg-white ring-ink-200 hover:text-brand-700')}>
              <BadgeCheck className="h-4 w-4" /> Verify on Meta <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
            {card.slug && (
              <button onClick={() => go(`/b/${card.slug}`)} className={cn('flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold ring-1', dark ? 'ring-white/15 hover:bg-white/10' : 'bg-white ring-ink-200 hover:text-brand-700')}>
                <Share2 className="h-4 w-4" /> Advertiser Card
              </button>
            )}
          </div>
        )}
        {card?.lastSeen && <p className="text-center text-[11px] opacity-50">Last seen advertising {new Date(card.lastSeen).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · data from Meta's Ad Library</p>}
        {card && !card.error && (
          <a href={`${APP}/login`} target="_blank" rel="noreferrer" className="btn-primary w-full">
            See the real numbers & emails <ArrowRight className="h-4 w-4" />
          </a>
        )}
        {card && !card.error && <p className="text-center text-xs opacity-55">Log in to FB Lead Finder with the same account — full contacts, exports and much more.</p>}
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
