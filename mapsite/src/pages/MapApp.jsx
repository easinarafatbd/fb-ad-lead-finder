// The full map (signed in): every business that advertises, on a real map of Bangladesh. Far away they gather into
// numbered bubbles, closer in each one is a dot in its category's colour; a click opens its card. Contacts arrive
// already masked from the server — the real ones never reach this page.
import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Calendar, Check, ChevronDown, ChevronUp, Clapperboard, Coins, Copy, Eye, Gift, SlidersHorizontal, ExternalLink, Globe, Layers, Loader2, LocateFixed, Lock, LogOut, Mail, MapPin, Megaphone, MessageCircle, MessagesSquare, Moon, Phone, Search, Share2, Sparkles, Sun, Tag, Wrench, X,
} from 'lucide-react';
import { mapStyle } from '../lib/mapStyle';
import { api, categoryColors, cn, compact, logEvent, num, track } from '../lib/util';
import EarnCredits from '../components/EarnCredits';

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
const pad = (card) => (window.innerWidth >= 1024 ? { left: 410, right: card ? 420 : 70, top: 30, bottom: 30 } : { left: 0, right: 0, top: 80, bottom: card ? 360 : 150 });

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
  const [filters, setFilters] = useState(false);
  const [here, setHere] = useState(null); // the visitor's own spot, after "Near me"
  const hereRef = useRef(null);
  hereRef.current = here;
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState('');
  const [ready, setReady] = useState(false);
  const [sig, setSig] = useState(0);
  const catRef = useRef(-1); // the map's own events read the current filters from here
  catRef.current = cat;
  const sigRef = useRef(0);
  sigRef.current = sig;

  // credits: each one opens one business ("View details"); 10 free for sharing our poster
  const [acct, setAcct] = useState(null);
  const [earn, setEarn] = useState(false);
  const [opened, setOpened] = useState(() => new Map()); // point index → real name, for businesses opened with a credit

  // back from "Connect Facebook / LinkedIn" (?connect=facebook&ok=1 or &error=…): open the credits list with the news
  const [connectMsg] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.get('connect')) return null;
    window.history.replaceState(null, '', window.location.pathname);
    return { provider: q.get('connect'), ok: q.get('ok') === '1', credits: Number(q.get('credits')) || 0, error: q.get('error') || '' };
  });
  useEffect(() => {
    if (connectMsg) setEarn(true);
  }, [connectMsg]);

  useEffect(() => {
    api('/map/data').then(setData).catch((e) => setErr(e.message));
    api('/map/me')
      .then((a) => {
        setAcct(a);
        setOpened(new Map(a.revealed.map((r) => [r.i, r.name])));
      })
      .catch(() => {});
  }, []);
  const nameOf = (i) => opened.get(i) || data.points.name[i];
  // filters and searches go to the activity list once the user stops changing them
  useEffect(() => {
    if (!data || (cat < 0 && !sig)) return;
    const t = setTimeout(() => logEvent('filter', { category: cat >= 0 ? data.categories[cat] : '', signal: SIGNALS.find(([b]) => b === sig)?.[1] || '' }), 1500);
    return () => clearTimeout(t);
  }, [cat, sig, data]);
  useEffect(() => {
    if (q.trim().length < 3) return;
    const t = setTimeout(() => logEvent('search', { q: q.trim().slice(0, 60) }), 1500);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (earn) logEvent('earn-open');
  }, [earn]);
  const reveal = async (i) => {
    const r = await api(`/map/reveal/${i}`, { method: 'POST' });
    setCard(r.card);
    setAcct((a) => ({ ...a, credits: r.credits }));
    setOpened((m) => new Map(m).set(i, r.card.name));
    track('reveal');
  };
  const colors = useMemo(() => (data ? categoryColors(data.categories.length) : []), [data]);
  const geojson = useMemo(() => {
    if (!data) return null;
    const p = data.points;
    const features = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat >= 0 && p.cat[i] !== cat) continue;
      if (sig && !(p.flags[i] & sig)) continue;
      const props = { i, c: p.cat[i], a: p.ads[i], on: p.flags[i] & 16 ? 1 : 0, x: p.acc?.[i] ?? 0 };
      if (!data.locked) props.n = p.name[i]; // names next to the dots up close (plans that show names)
      features.push({ type: 'Feature', id: i, properties: props, geometry: { type: 'Point', coordinates: [p.lng[i], p.lat[i]] } });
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
      if (window.innerWidth >= 1024) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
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
            'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, 'rgba(90,144,255,0.45)', 0.45, '#3170FF', 0.7, '#1A56F0', 1, '#F59E0B'],
            'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 6.5, theme === 'night' ? 0.75 : 0.45, 9, 0],
          },
        });
        // bubbles: brand blue → orange for the busiest, a soft glow ring around each
        const bubble = ['step', ['get', 'point_count'], '#4C86FF', 50, '#2F6BFF', 300, '#1A56F0', 1500, '#F59E0B'];
        const size = ['step', ['get', 'point_count'], 16, 50, 21, 300, 28, 1500, 37];
        map.addLayer({
          id: 'clusters-glow',
          type: 'circle',
          source: 'biz',
          filter: ['has', 'point_count'],
          paint: { 'circle-color': bubble, 'circle-radius': ['+', size, 9], 'circle-opacity': 0.18, 'circle-blur': 0.4 },
        });
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'biz',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': bubble,
            'circle-radius': size,
            'circle-stroke-width': 3,
            'circle-stroke-color': theme === 'night' ? 'rgba(255,255,255,0.35)' : '#ffffff',
            'circle-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.85, 8, 1],
          },
        });
        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'biz',
          filter: ['has', 'point_count'],
          layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': ['step', ['get', 'point_count'], 12, 300, 13, 1500, 15], 'text-allow-overlap': true },
          paint: { 'text-color': '#ffffff' },
        });
        // one business: a dot in its category's colour with a white edge and a soft shadow (bigger = more ads)
        // (MapLibre wants the zoom curve outermost: extra size goes inside each stop)
        const sel = ['case', ['boolean', ['feature-state', 'sel'], false], 1.5, 1];
        const radiusPlus = (extra, grow) => [
          'interpolate', ['linear'], ['zoom'],
          8, ['+', extra, ['*', grow, ['+', 3, ['min', 3, ['/', ['get', 'a'], 15]]]]],
          15, ['+', extra, ['*', grow, ['+', 5.5, ['min', 6, ['/', ['get', 'a'], 8]]]]],
          18, ['+', extra, ['*', grow, ['+', 8, ['min', 8, ['/', ['get', 'a'], 6]]]]],
        ];
        map.addLayer({
          id: 'points-shadow',
          type: 'circle',
          source: 'biz',
          filter: ['!', ['has', 'point_count']],
          paint: { 'circle-color': '#0f172a', 'circle-opacity': theme === 'night' ? 0.5 : 0.22, 'circle-radius': radiusPlus(2.5, 1), 'circle-blur': 0.9, 'circle-translate': [0, 1.5] },
        });
        map.addLayer({
          id: 'points',
          type: 'circle',
          source: 'biz',
          filter: ['!', ['has', 'point_count']],
          paint: {
            // hollow: the address names only the district, so the spot is approximate
            'circle-color': ['case', ['==', ['get', 'x'], 2], theme === 'night' ? '#1b1830' : '#ffffff', colorExpr],
            'circle-radius': radiusPlus(0, sel),
            'circle-stroke-width': ['case', ['boolean', ['feature-state', 'sel'], false], 4, ['==', ['get', 'x'], 2], 2.5, 2],
            'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#fbbf24', ['==', ['get', 'x'], 2], colorExpr, theme === 'night' ? 'rgba(255,255,255,0.9)' : '#ffffff'],
          },
        });
        if (!data.locked) map.addLayer({
          id: 'names',
          type: 'symbol',
          source: 'biz',
          minzoom: 15,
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
        // the opening flight over Bangladesh — unless the visitor already asked for their own location
        if (!keep && !hereRef.current) map.flyTo({ ...BD, pitch: 35, padding: pad(false), duration: 2400, essential: true });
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
    logEvent('view-business', { category: data.categories[p.cat[sel]] || '', district: data.districts[p.dist[sel]]?.en || '' });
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

  // search: places for everyone (like Google Maps), business names on plans that show names
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!data || data.locked || s.length < 2) return [];
    const out = [];
    const p = data.points;
    for (let i = 0; i < p.name.length && out.length < 5; i++) if (p.name[i].toLowerCase().includes(s)) out.push(i);
    return out;
  }, [q, data]);
  const [places, setPlaces] = useState([]);
  const [pin, setPin] = useState(null); // the place picked in the search: a pin on the map
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) return setPlaces([]);
    let gone = false;
    const t = setTimeout(() => {
      api(`/map/places?q=${encodeURIComponent(s)}`)
        .then((r) => !gone && setPlaces(r.results))
        .catch(() => {});
    }, 180);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [q]);
  const goPlace = (pl) => {
    setQ('');
    setPlaces([]);
    setSel(null);
    setPin(pl);
    setSheet(false);
    mapRef.current?.flyTo({ center: [pl.lng, pl.lat], zoom: pl.zoom, pitch: pl.zoom > 13 ? 50 : 30, padding: pad(false), duration: 1800, essential: true });
    logEvent('search', { place: pl.name, kind: pl.kind });
  };
  // the picked place's pin (again after the map is rebuilt for the day / night look)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !pin) return undefined;
    const el = document.createElement('div');
    el.className = 'place-pin';
    el.innerHTML = '<svg viewBox="0 0 24 34" width="30" height="42" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.4 12 34 12 34s12-13.6 12-22.3C24 5.2 18.6 0 12 0z" fill="#EA4335"/><circle cx="12" cy="11.5" r="4.6" fill="#7A1B13"/></svg><span class="place-label"></span>';
    el.querySelector('.place-label').textContent = pin.name;
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([pin.lng, pin.lat]).addTo(map);
    return () => marker.remove();
  }, [pin, ready]);

  // "Near me": find the visitor, fly there and mark the spot (a pulsing blue dot, "You are here", and how sure we are)
  const nearMe = () => {
    if (!navigator.geolocation) return setLocMsg('This browser cannot share your location.');
    logEvent('near-me');
    setLocating(true);
    setLocMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const h = { lng: pos.coords.longitude, lat: pos.coords.latitude, acc: Math.round(pos.coords.accuracy || 0) };
        setHere(h);
        const zoom = h.acc < 250 ? 15 : h.acc < 1500 ? 13.8 : 12.5;
        mapRef.current?.flyTo({ center: [h.lng, h.lat], zoom, pitch: 40, padding: pad(false), duration: 1800, essential: true });
      },
      (e) => {
        setLocating(false);
        setLocMsg(
          e.code === 1
            ? 'Location is blocked. Allow it in your browser (the lock icon next to the address), then try again.'
            : 'Could not find your location right now — try again in a moment.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };
  useEffect(() => {
    if (!locMsg) return undefined;
    const t = setTimeout(() => setLocMsg(''), 6000);
    return () => clearTimeout(t);
  }, [locMsg]);
  // draw the visitor's spot (again after the map is rebuilt for the day / night look)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !here) return undefined;
    const el = document.createElement('div');
    el.className = 'me-pin';
    el.innerHTML = `<span class="me-pulse"></span><span class="me-pulse me-pulse-2"></span><span class="me-dot"></span><span class="me-label">You are here${here.acc ? ` · ±${here.acc >= 1000 ? `${(here.acc / 1000).toFixed(1)} km` : `${here.acc} m`}` : ''}</span>`;
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([here.lng, here.lat]).addTo(map);
    // how sure the browser is: a soft circle of that radius
    const r = Math.min(3000, Math.max(25, here.acc || 25));
    const ring = [];
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * 2 * Math.PI;
      ring.push([here.lng + ((r / 111320) * Math.cos(a)) / Math.cos((here.lat * Math.PI) / 180), here.lat + (r / 110540) * Math.sin(a)]);
    }
    const area = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } };
    if (map.getSource('me-acc')) map.getSource('me-acc').setData(area);
    else {
      map.addSource('me-acc', { type: 'geojson', data: area });
      map.addLayer({ id: 'me-acc-fill', type: 'fill', source: 'me-acc', paint: { 'fill-color': '#1A56F0', 'fill-opacity': 0.1 } });
      map.addLayer({ id: 'me-acc-line', type: 'line', source: 'me-acc', paint: { 'line-color': '#1A56F0', 'line-opacity': 0.45, 'line-width': 1.5 } });
    }
    return () => marker.remove();
  }, [here, ready]);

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

  if (err) return <div className="grid h-screen place-items-center bg-ink-50 p-6 text-center text-rose-600">{err}</div>;

  const activeCount = (cat >= 0 ? 1 : 0) + (sig ? 1 : 0);
  const catName = cat >= 0 ? data?.categories[cat] : '';
  const sigItem = SIGNALS.find(([bit]) => bit === sig);
  const clearAll = () => {
    setCat(-1);
    setSig(0);
  };

  // ---- pieces shared by the desktop sidebar and the phone sheets
  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
      <input
        value={q}
        type="search"
        enterKeyHint="search"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && places[0]) goPlace(places[0]);
          else if (e.key === 'Enter' && results[0] != null) { setSel(results[0]); setQ(''); }
          else if (e.key === 'Escape') setQ('');
        }}
        placeholder={data?.locked ? 'Search a place — area, market, district' : 'Search a place or a business'}
        aria-label="Search places and businesses"
        autoComplete="off"
        className={cn('h-11 w-full rounded-2xl pl-11 pr-10 text-[15px] ring-1 focus:outline-none focus:ring-2 focus:ring-brand-400 [&::-webkit-search-cancel-button]:hidden', dark ? 'bg-white/5 text-white ring-white/10 placeholder-white/40' : 'bg-ink-50 ring-ink-200 placeholder-ink-400')}
      />
      {(q || pin) && (
        <button onClick={() => { setQ(''); setPin(null); }} aria-label={q ? 'Clear the search' : 'Remove the pin'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
      )}
      {(places.length > 0 || results.length > 0) && (
        <ul className={cn('absolute inset-x-0 top-12 z-30 max-h-[60vh] overflow-y-auto rounded-2xl py-1 shadow-2xl ring-1', panel)}>
          {places.map((pl) => (
            <li key={`${pl.name}|${pl.lat}`}>
              <button onClick={() => goPlace(pl)} className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left', dark ? 'hover:bg-white/[0.06]' : 'hover:bg-brand-50')}>
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', dark ? 'bg-white/10' : 'bg-ink-100')}><MapPin className="h-4 w-4 text-[#EA4335]" /></span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{pl.name}</span>
                  <span className="block truncate text-xs opacity-60">{pl.kind} · {pl.sub}</span>
                </span>
              </button>
            </li>
          ))}
          {results.length > 0 && places.length > 0 && <li aria-hidden="true" className={cn('mx-4 my-1 border-t', dark ? 'border-white/10' : 'border-ink-100')} />}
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
  );

  const filterSelects = (
    <div className="grid grid-cols-2 gap-2">
      <SelectBox label="Category" value={cat} onChange={setCat} dark={dark} options={[[-1, 'All categories'], ...cats.map((c) => [c.i, `${c.name} · ${compact(c.n)}`])]} icon={Layers} />
      <SelectBox label="Opportunity" value={sig} onChange={setSig} dark={dark} options={[[0, 'Any opportunity'], ...SIGNALS.map(([bit, l]) => [bit, `${l} · ${compact(sigCount[bit] || 0)}`])]} icon={Sparkles} />
    </div>
  );

  const activeChips = activeCount > 0 && (
    <div className="flex flex-wrap items-center gap-1.5">
      {cat >= 0 && <ActiveChip dark={dark} color={colors[cat]} label={catName} onClear={() => setCat(-1)} />}
      {sigItem && <ActiveChip dark={dark} label={sigItem[1]} onClear={() => setSig(0)} />}
      <button onClick={clearAll} className="ml-1 text-xs font-semibold text-brand-600 hover:underline">Clear all</button>
    </div>
  );

  // free plan: the credits and how to get more (up to 100 free: welcome, connect Facebook / LinkedIn, one post)
  const credits = acct?.credits || 0;
  const left = freeLeft(acct);
  const lockedNote = data?.locked && (
    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-600 to-brand-500 p-3 text-white shadow-glow">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20"><Coins className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold">{num(credits)} {credits === 1 ? 'credit' : 'credits'}</span>
        <span className="block text-xs text-white/80">1 credit = name, phone & email of one business</span>
      </span>
      {left > 0 ? (
        <button onClick={() => setEarn(true)} className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-bold text-brand-700 shadow-sm hover:bg-brand-50">
          <Gift className="h-3.5 w-3.5" /> Get {left} free
        </button>
      ) : (
        <a href={`${APP}/billing`} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-bold text-brand-700 shadow-sm hover:bg-brand-50">
          See plans <ArrowRight className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );

  const list = (
    <ul className="space-y-1">
      {inView.top.map((i) => (
        <li key={i}>
          <button onClick={() => setSel(i)} className={cn('flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition', sel === i ? 'bg-brand-50 ring-1 ring-inset ring-brand-200' : dark ? 'hover:bg-white/[0.06]' : 'hover:bg-ink-50')}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: colors[p.cat[i]] }}>{initials(nameOf(i))}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
                <span className="truncate">{nameOf(i)}</span>
                {data.locked && opened.has(i) && <Eye className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-label="Opened with a credit" />}
              </span>
              <span className="block truncate text-xs opacity-55">{data.categories[p.cat[i]]} · {placeOf(data, i)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-display text-sm font-bold tabular-nums">{num(p.ads[i])}</span>
              <span className="block text-[10px] opacity-50">ads</span>
            </span>
          </button>
        </li>
      ))}
      {!inView.top.length && <li className="px-3 py-8 text-center text-sm opacity-60">No businesses here — move the map or clear the filters</li>}
    </ul>
  );

  const countLine = (
    <div className="flex items-end justify-between gap-2">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-50">In view</p>
        <p className="font-display text-2xl font-extrabold leading-tight tabular-nums">{num(inView.n)} <span className="text-sm font-semibold opacity-55">businesses</span></p>
      </div>
      <p className="pb-1 text-xs opacity-50">Biggest advertisers first</p>
    </div>
  );

  return (
    <div className={cn('fixed inset-0 font-sans', dark ? 'bg-night-900 text-white' : 'bg-ink-50 text-ink-900')}>
      <div ref={box} className="absolute inset-0" />
      {!data && (
        <div className="absolute inset-0 grid place-items-center text-brand-700">
          <span className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" /> Placing businesses on the map…</span>
        </div>
      )}

      {/* ================= DESKTOP: one sidebar ================= */}
      {data && (
        <aside className={cn('absolute bottom-4 left-4 top-4 z-10 hidden w-[380px] flex-col overflow-hidden rounded-[28px] shadow-2xl ring-1 lg:flex', panel)} aria-label="Map filters and businesses">
          <div className="space-y-3 border-b p-4" style={{ borderColor: dark ? 'rgba(255,255,255,0.08)' : '#EDF1F7' }}>
            <div className="flex items-center gap-2.5">
              <button onClick={onHome} aria-label="Home" className="flex items-center gap-2.5">
                <img src="/favicon.png" alt="" className="h-8 w-8 rounded-[22%]" />
                <span className="font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
              </button>
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live</span>
              <div className="ml-auto flex gap-1">
                <SmallBtn dark={dark} onClick={() => setTheme(dark ? 'day' : 'night')} label={dark ? 'Day map' : 'Night map'}>{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</SmallBtn>
                <SmallBtn dark={dark} onClick={onLogout} label="Log out"><LogOut className="h-4 w-4" /></SmallBtn>
              </div>
            </div>
            {searchBox}
            {filterSelects}
            {activeChips}
            {lockedNote}
          </div>
          <div className="px-4 pb-2 pt-3">{countLine}</div>
          <div className="flex-1 overflow-y-auto px-2 pb-3">{list}</div>
        </aside>
      )}

      {/* ================= PHONE: top bar ================= */}
      {data && (
        <div className="absolute inset-x-0 top-0 z-10 p-3 lg:hidden">
          <div className="flex items-center gap-2">
            <button onClick={onHome} aria-label="Home" className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg ring-1', panel)}>
              <img src="/favicon.png" alt="" className="h-7 w-7 rounded-[22%]" />
            </button>
            <div className={cn('min-w-0 flex-1 rounded-2xl shadow-lg', panel)}>{searchBox}</div>
            <button onClick={() => setFilters(true)} aria-label="Filters" className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg ring-1', activeCount ? 'bg-brand-600 text-white ring-brand-500' : panel)}>
              <SlidersHorizontal className="h-5 w-5" />
              {activeCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-brand-700 ring-2 ring-brand-600">{activeCount}</span>}
            </button>
          </div>
          {activeCount > 0 && <div className={cn('mt-2 inline-flex rounded-2xl px-2 py-1.5 shadow-lg', panel)}>{activeChips}</div>}
        </div>
      )}

      {/* ================= map buttons (both) ================= */}
      {data && (
        <div className="absolute right-3 top-[72px] z-10 flex flex-col gap-2 lg:right-4 lg:top-4">
          <SmallBtn dark={dark} big onClick={nearMe} label="Show my location" className={here ? '!bg-brand-600 !text-white !ring-brand-500' : ''}>
            {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          </SmallBtn>
          <SmallBtn dark={dark} big className="lg:hidden" onClick={() => setTheme(dark ? 'day' : 'night')} label={dark ? 'Day map' : 'Night map'}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</SmallBtn>
        </div>
      )}

      {/* ================= PHONE: the list as a bottom sheet ================= */}
      {data && sel == null && (
        <div className={cn('absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-[28px] shadow-2xl ring-1 transition-[max-height] duration-300 lg:hidden', panel, sheet ? 'max-h-[72svh]' : data.locked ? 'max-h-[196px]' : 'max-h-[132px]')}>
          <button onClick={() => setSheet((s) => !s)} className="px-5 pb-2 pt-2.5 text-left" aria-expanded={sheet}>
            <span className="mx-auto mb-2 block h-1.5 w-10 rounded-full bg-ink-300/70" />
            <span className="flex items-center justify-between gap-2">
              <span>{countLine}</span>
              <ChevronUp className={cn('h-5 w-5 shrink-0 opacity-60 transition', sheet && 'rotate-180')} />
            </span>
          </button>
          {data.locked && <div className="px-4 pb-2">{lockedNote}</div>}
          <div className="flex-1 overflow-y-auto px-2 pb-4">{list}</div>
        </div>
      )}

      {/* ================= PHONE: filters sheet ================= */}
      {filters && (
        <div className="fixed inset-0 z-40 flex items-end bg-ink-900/40 backdrop-blur-sm lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setFilters(false)} role="dialog" aria-modal="true" aria-label="Filters">
          <div className={cn('max-h-[85svh] w-full overflow-y-auto rounded-t-[28px] p-5 pb-6 shadow-2xl', dark ? 'bg-night-800 text-white' : 'bg-white')}>
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-lg font-bold">Filters</p>
              <div className="flex items-center gap-3">
                {activeCount > 0 && <button onClick={clearAll} className="text-sm font-semibold text-brand-600">Clear all</button>}
                <button onClick={() => setFilters(false)} aria-label="Close" className="rounded-full p-1.5 opacity-60 hover:opacity-100"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Opportunity</p>
            <div className="flex flex-wrap gap-2">
              {SIGNALS.map(([bit, label, Icon]) => (
                <Chip key={bit} on={sig === bit} dark={dark} onClick={() => setSig(sig === bit ? 0 : bit)}>
                  <Icon className="h-3.5 w-3.5" /> {label} <span className="opacity-50">{compact(sigCount[bit] || 0)}</span>
                </Chip>
              ))}
            </div>
            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Category</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={cat === -1} dark={dark} onClick={() => setCat(-1)}>All</Chip>
              {cats.map((c) => (
                <Chip key={c.i} on={cat === c.i} dark={dark} onClick={() => setCat(cat === c.i ? -1 : c.i)}>
                  <span className="h-2 w-2 rounded-full" style={{ background: colors[c.i] }} /> {c.name} <span className="opacity-50">{compact(c.n)}</span>
                </Chip>
              ))}
            </div>
            <button onClick={() => setFilters(false)} className="btn-primary mt-6 w-full">Show {num(inView.n)} businesses</button>
          </div>
        </div>
      )}

      {/* location messages: searching, or why it failed */}
      {(locating || locMsg) && (
        <div role="status" className="absolute left-1/2 top-20 z-30 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-2xl bg-ink-900 px-4 py-2.5 text-sm font-medium text-white shadow-2xl lg:top-6">
          {locating ? <><Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Finding your location…</> : <><LocateFixed className="h-4 w-4 shrink-0 text-amber-300" /> {locMsg}</>}
        </div>
      )}

      {/* ================= one business ================= */}
      {sel != null && data && (
        <BusinessCard i={sel} name={nameOf(sel)} data={data} card={card} colors={colors} dark={dark} panel={panel} go={go} acct={acct} onReveal={reveal} onEarn={() => setEarn(true)} onClose={() => setSel(null)} />
      )}

      {earn && (
        <EarnCredits
          acct={acct}
          districts={data?.districts || []}
          total={data?.points.name.length || 0}
          dark={dark}
          onClose={() => setEarn(false)}
          notice={connectMsg}
          onClaimed={(c) => setAcct((a) => ({ ...a, credits: c, shareClaimed: true, bonus: a?.bonus && { ...a.bonus, post: { ...a.bonus.post, done: true } } }))}
        />
      )}
    </div>
  );
}

function SelectBox({ label, value, onChange, options, dark, icon: Icon }) {
  return (
    <label className={cn('relative block rounded-2xl px-3 pb-1.5 pt-2 ring-1 transition focus-within:ring-2 focus-within:ring-brand-400', dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-ink-200 hover:ring-ink-300')}>
      <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider opacity-50"><Icon className="h-3 w-3" /> {label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full cursor-pointer appearance-none truncate bg-transparent pr-5 text-[13px] font-semibold focus:outline-none">
        {options.map(([v, l]) => (
          <option key={v} value={v} className="text-ink-900">{l}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute bottom-2 right-2.5 h-4 w-4 opacity-50" aria-hidden="true" />
    </label>
  );
}

function ActiveChip({ label, color, onClear, dark }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-xs font-semibold', dark ? 'bg-white/10' : 'bg-brand-50 text-brand-800')}>
      {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
      <span className="max-w-[150px] truncate">{label}</span>
      <button onClick={onClear} aria-label={`Remove ${label}`} className="rounded-full p-0.5 hover:bg-black/10"><X className="h-3.5 w-3.5" /></button>
    </span>
  );
}

function SmallBtn({ onClick, label, children, dark, big, className }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex items-center justify-center rounded-xl transition', big ? 'h-11 w-11 rounded-2xl shadow-lg ring-1' : 'h-8 w-8', big ? (dark ? 'bg-night-800/90 text-white ring-white/10' : 'bg-white text-ink-700 ring-black/5') : dark ? 'hover:bg-white/10' : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900', className)}>
      {children}
    </button>
  );
}

const initials = (s) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const placeOf = (data, i) => (data.points.area[i] >= 0 ? `${data.areas[data.points.area[i]]}, ` : '') + data.districts[data.points.dist[i]].en;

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

function BusinessCard({ i, name, data, card, colors, dark, panel, go, acct, onReveal, onEarn, onClose }) {
  const p = data.points;
  const color = colors[p.cat[i]];
  const [busy, setBusy] = useState(false);
  const [rerr, setRerr] = useState('');
  useEffect(() => setRerr(''), [i]);
  const credits = acct?.credits || 0;
  const open = async () => {
    setBusy(true);
    setRerr('');
    try {
      await onReveal(i);
    } catch (e) {
      setRerr(e.status === 402 ? 'You have no credits left.' : e.message);
    } finally {
      setBusy(false);
    }
  };
  const title = card && !card.error && !card.locked ? card.name : name;
  const unlocked = !!card && !card.error && !card.locked;
  const contacts = card && !card.error ? contactRows(card, unlocked) : [];
  return (
    <aside className={cn('absolute z-20 flex animate-fade-up flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl', panel, 'inset-x-0 bottom-0 max-h-[78svh] rounded-t-[28px] lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-4 lg:max-h-none lg:w-[380px] lg:rounded-[28px]')} aria-label={title}>
      <div className="relative p-6 pb-5" style={{ background: `linear-gradient(135deg, ${color}55, transparent 70%)` }}>
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 opacity-70 hover:bg-white/10 hover:opacity-100"><X className="h-5 w-5" /></button>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-night-900 shadow-lg" style={{ background: color }}>{initials(title)}</span>
        <h2 className="mt-4 pr-8 text-xl font-bold leading-snug">{title}</h2>
        <p className="mt-1 text-sm opacity-70">{data.categories[p.cat[i]]}</p>
        <p className="mt-3 flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 text-brand-300" /> {placeOf(data, i)}</p>
        {p.acc?.[i] === 2 && <p className="mt-1 text-xs opacity-60">Approximate spot — the business's address names only {data.districts[p.dist[i]].en}.</p>}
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
              {contacts.map(({ Icon, label, v, href, act }) => (
                <li key={`${label}${v}`} className={cn('flex items-center gap-2 rounded-xl py-1.5 pl-3.5 pr-1.5 text-sm', dark ? 'bg-white/[0.05]' : 'bg-slate-100')}>
                  <Icon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                  <span className="sr-only">{label}: </span>
                  <span className={cn('min-w-0 flex-1 py-1 tabular-nums', unlocked ? 'select-all [overflow-wrap:anywhere]' : 'select-none tracking-wide')}>{v}</span>
                  {unlocked ? (
                    <>
                      <CopyBtn text={v} dark={dark} label={label} />
                      <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" onClick={() => track(`contact-${label.toLowerCase()}`)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 text-xs font-bold text-white hover:bg-brand-700">
                        {act}
                      </a>
                    </>
                  ) : (
                    <Lock className="mr-2 h-4 w-4 shrink-0 opacity-40" aria-label="Locked" />
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {card?.locked && (
          <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-4 text-white">
            <p className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> Details hidden</p>
            <p className="mt-1 text-sm text-white/80">1 credit shows everything: name, phone, WhatsApp, email, website and Facebook Page.</p>
            {credits > 0 ? (
              <>
                <button onClick={open} disabled={busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-60">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} View details — 1 credit
                </button>
                <p className="mt-2 text-center text-xs text-white/75">You have {num(credits)} {credits === 1 ? 'credit' : 'credits'}</p>
              </>
            ) : (
              <div className="mt-3 grid gap-2">
                {freeLeft(acct) > 0 && (
                  <button onClick={onEarn} className="flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50">
                    <Gift className="h-4 w-4" /> Get {freeLeft(acct)} free credits
                  </button>
                )}
                <a href={`${APP}/billing`} target="_blank" rel="noreferrer" className={cn('inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-bold', freeLeft(acct) > 0 ? 'text-white ring-1 ring-white/40 hover:bg-white/10' : 'bg-white text-brand-700')}>
                  See plans <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            )}
            {rerr && <p role="alert" className="mt-2 text-center text-xs font-semibold text-amber-200">{rerr}</p>}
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
        {unlocked && (
          <a href={`${APP}/login`} target="_blank" rel="noreferrer" className={cn('flex w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold ring-1', dark ? 'ring-white/15 hover:bg-white/10' : 'bg-white ring-ink-200 hover:text-brand-700')}>
            Exports and much more in FB Lead Finder <ArrowRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </aside>
  );
}

/** Free credits this account can still earn (steps that are open now; "coming soon" ones don't count). */
export function freeLeft(acct) {
  const b = acct?.bonus;
  if (!b) return acct && !acct.shareClaimed ? acct.shareCredits || 0 : 0;
  return ['welcome', 'facebook', 'linkedin', 'post'].reduce((n, k) => n + (b[k] && !b[k].done && b[k].ready !== false ? b[k].credits : 0), 0);
}

const digitsOf = (s) => String(s || '').replace(/\D/g, '');
/** The card's contacts as rows: masked (locked) or real with an action (call, WhatsApp, email, open). */
function contactRows(card, unlocked) {
  const many = (list, one) => (unlocked && list?.length ? list : one ? [one] : []);
  return [
    ...many(card.phones, card.phone).map((v) => ({ Icon: Phone, label: 'Phone', v, href: `tel:${v.replace(/[^\d+]/g, '')}`, act: 'Call' })),
    ...many(card.whatsapps, card.whatsapp).map((v) => ({ Icon: MessageCircle, label: 'WhatsApp', v, href: `https://wa.me/${digitsOf(v).replace(/^0/, '880')}`, act: 'Chat' })),
    ...many(card.emails, card.email).map((v) => ({ Icon: Mail, label: 'Email', v, href: `mailto:${v}`, act: 'Email' })),
    ...(card.website ? [{ Icon: Globe, label: 'Website', v: card.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: card.website, act: 'Open' }] : []),
  ];
}

function CopyBtn({ text, label, dark }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      /* the text can be selected by hand */
    }
  };
  return (
    <button onClick={copy} aria-label={done ? `${label} copied` : `Copy ${label.toLowerCase()}`} className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition', dark ? 'hover:bg-white/10' : 'hover:bg-white')}>
      {done ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4 opacity-60" />}
    </button>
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
