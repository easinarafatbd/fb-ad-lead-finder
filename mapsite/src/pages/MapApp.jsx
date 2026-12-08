// The full map (signed in): every business that advertises, on a real map of Bangladesh. Far away they gather into
// numbered bubbles, closer in each one is a dot in its category's colour; a click opens its card. Contacts arrive
// already masked from the server — the real ones never reach this page.
import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  ArrowRight, BadgeCheck, BadgePercent, Box, Briefcase, Building2, Calendar, CalendarCheck, Check, ChevronDown, ChevronUp, Coins, Copy, ExternalLink, Gift, Globe,
  GraduationCap, House as Home, Image as ImageIcon, LayoutTemplate, Loader2, LocateFixed, Lock, LockOpen, LogOut, Mail, Map as MapIcon, MapPin, Maximize, Megaphone,
  MessageCircle, MessagesSquare, Minus, Moon, Phone, Plus, Search, Share2, ShoppingBag, Shirt, SlidersHorizontal, Smartphone, Sofa, Sparkle, Sparkles, Stethoscope,
  Store, Sun, User, Utensils, X, Clock, PanelLeftClose, PanelLeftOpen, Maximize2, Minimize2, ChevronsRight, ChevronsLeft,
} from 'lucide-react';
import { mapStyle } from '../lib/mapStyle';
import { FAMILIES, OTHER_FAMILY, about, api, categoryColors, cn, compact, familyOf, logEvent, num, track } from '../lib/util';
import EarnCredits from '../components/EarnCredits';

const BD = { center: [90.35, 23.7], zoom: 6.4 };
// what 1 credit gives — the same sentence on the map, the unlock bar, the credits window and the landing page
export const UNLOCK_LINE = '1 credit unlocks one business: name, phone, WhatsApp, email, website and Facebook Page.';
const APP = 'https://specter.monster';
// opportunity signals (bits set by the server, geo/publicMap.js SIG) — what a business may need
const SIGNALS = [
  [32, 'No website', Globe, 'Pitch a website or online store'],
  [64, 'Messenger orders', MessagesSquare, 'Pitch a chatbot or auto-replies'],
  [128, 'WhatsApp orders', MessageCircle, 'Pitch WhatsApp automation'],
  [2048, 'Image ads only', ImageIcon, 'Pitch video ads and reels'],
  [256, 'WordPress / Woo', LayoutTemplate, 'Pitch speed, plugins and care plans'],
  [512, 'Shopify', ShoppingBag, 'Pitch Shopify apps and design'],
  [16384, 'Advertising 6+ months', CalendarCheck, 'A steady ad budget — a good client for retainers'],
  [32768, 'New this week', Sparkle, 'Just started advertising — reach them early'],
  [4096, 'Runs discounts', BadgePercent, 'Price-led seller — pitch offers and promos'],
];
// the home page links to the map with a signal on: its name (geo/publicMap.js SIG) → its bit
const SIGNAL_KEYS = { noWebsite: 32, messenger: 64, whatsappOrders: 128, wordpress: 256, shopify: 512, imageOnly: 2048, discount: 4096, longRunning: 16384, newThisWeek: 32768 };
// the list (left) and the business card (right) cover parts of the map: aim the camera at the part still visible
// the sidebar can be folded away (desktop): the camera then uses the whole width
let sideOpen = (() => {
  try {
    return localStorage.getItem('bdmap:side') !== 'closed';
  } catch {
    return true;
  }
})();
// the business card (desktop): normal or wide, or folded to a slim tab — the camera keeps the business in the clear part
let cardRight = 420;
const pad = (card) => (window.innerWidth >= 1024 ? { left: sideOpen ? 410 : 96, right: card ? cardRight : 70, top: 30, bottom: 30 } : { left: 0, right: 0, top: 80, bottom: card ? 360 : 150 });
// short names for the signal tiles in the sidebar
const SIG_SHORT = { 32: 'No website', 64: 'Messenger', 128: 'WhatsApp', 2048: 'Image only', 256: 'WordPress', 512: 'Shopify', 16384: '6+ months', 32768: 'New', 4096: 'Discounts' };
const SORTS = [['ads', 'Most ads'], ['newest', 'Newest'], ['longest', 'Longest'], ['near', 'Nearest']];

export default function MapApp({ me, onHome, onLogout, go }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [theme, setTheme] = useState('day');
  const [cats, setCats] = useState(() => new Set()); // chosen categories (empty = all)
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null); // point index
  const [card, setCard] = useState(null);
  const [inView, setInView] = useState({ n: 0, top: [], live: 0, reach: 0 });
  const [side, setSide] = useState(sideOpen); // desktop sidebar open or folded
  const [cardW, setCardW] = useState(420); // the business card's room on the right (desktop)
  const [sigOpen, setSigOpen] = useState(false); // the signal tiles start folded: a click opens them
  const searchRef = useRef(null);
  const [sheet, setSheet] = useState(false);
  const [filters, setFilters] = useState(false);
  const [here, setHere] = useState(null); // the visitor's own spot, after "Near me"
  const hereRef = useRef(null);
  hereRef.current = here;
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState('');
  const [ready, setReady] = useState(false);
  // chosen signals as bits — a business must have every one of them. The home page's signal cards open the map with
  // one already on (/map?signal=noWebsite)
  const [sig, setSig] = useState(() => SIGNAL_KEYS[new URLSearchParams(window.location.search).get('signal')] || 0);
  useEffect(() => {
    if (data?.locked && sig) setSig(0); // free accounts: signals are a plan feature
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sort, setSort] = useState('ads');
  const sortRef = useRef('ads');
  sortRef.current = sort;
  const catRef = useRef(new Set()); // the map's own events read the current filters from here
  catRef.current = cats;
  const sigRef = useRef(0);
  sigRef.current = sig;

  // credits: each one unlocks one business; up to 100 free (EarnCredits)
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
    if (!data || (!cats.size && !sig)) return;
    const t = setTimeout(() => logEvent('filter', { category: [...cats].map((c) => data.categories[c]).join(', ').slice(0, 120), signal: SIGNALS.filter(([b]) => sig & b).map(([, l]) => l).join(', ') }), 1500);
    return () => clearTimeout(t);
  }, [cats, sig, data]);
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
  const colors = useMemo(() => (data ? categoryColors(data.categories) : []), [data]);
  // each category's family (legend); families switched off in the legend are hidden on the map and in the list
  const famOfCat = useMemo(() => (data ? data.categories.map(familyOf) : []), [data]);
  const [hiddenFam, setHiddenFam] = useState(() => new Set());
  const [legendOpen, setLegendOpen] = useState(false); // the categories strip starts folded: one click opens it
  const famRef = useRef({ famOfCat: [], hiddenFam: new Set() });
  famRef.current = { famOfCat, hiddenFam };
  const geojson = useMemo(() => {
    if (!data) return null;
    const p = data.points;
    const features = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cats.size && !cats.has(p.cat[i])) continue;
      if (sig && (p.flags[i] & sig) !== sig) continue;
      if (hiddenFam.size && hiddenFam.has(famOfCat[p.cat[i]])) continue;
      const props = { i, c: p.cat[i], a: p.ads[i], on: p.flags[i] & 16 ? 1 : 0, x: p.acc?.[i] ?? 0, o: famOfCat[p.cat[i]] === OTHER_FAMILY ? 1 : 0 };
      if (!data.locked) props.n = p.name[i]; // names next to the dots up close (plans that show names)
      features.push({ type: 'Feature', id: i, properties: props, geometry: { type: 'Point', coordinates: [p.lng[i], p.lat[i]] } });
    }
    return { type: 'FeatureCollection', features };
  }, [data, cats, sig, hiddenFam, famOfCat]);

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
      map.on('load', () => {
        const colorExpr = ['match', ['get', 'c'], ...colors.flatMap((c, i) => [i, c]), '#C9CED8'];
        // clusters until street level (zoom 14), single dots only from 15 — a city never turns into a blob of dots
        map.addSource('biz', { type: 'geojson', data: geojson, cluster: true, clusterRadius: 42, clusterMaxZoom: 14, clusterProperties: { ads: ['+', ['get', 'a']] } });
        addDivisions(map, theme);
        // where the businesses are: a faint violet wash under the pins (only when zoomed out)
        const night = theme === 'night';
        map.addLayer({
          id: 'heat',
          type: 'heatmap',
          source: 'biz',
          maxzoom: 11,
          paint: {
            'heatmap-weight': ['interpolate', ['linear'], ['coalesce', ['get', 'point_count'], 1], 1, 0.1, 100, 0.5, 2000, 1.2, 20000, 2],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 10, 1.3],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 30, 10, 60],
            'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(109,92,246,0)', 0.3, 'rgba(124,92,255,0.18)', 0.7, 'rgba(91,75,232,0.32)', 1, 'rgba(59,110,245,0.42)'],
            'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 5, night ? 0.9 : 0.7, 11, 0],
          },
        });
        // groups: a map pin with the count in its head, bigger and deeper in colour with more businesses.
        // Pins are drawn once on a canvas here (no image files). [from count, head radius, text size, top, bottom,
        // edge, outer glow, text colour]
        const PIN = [
          [0, 13, 10.5, night ? '#2A2550' : '#FFFFFF', night ? '#1B1830' : '#F1EEFF', '#8B7BFF', null, night ? '#E9E3FF' : '#4C3FD1'],
          [100, 16, 11.5, '#9A8CFF', '#6D5CF6', '#FFFFFF', null, '#FFFFFF'],
          [1000, 19, 12.5, '#7C6BFF', '#3B6EF5', '#FFFFFF', 'rgba(109,92,246,0.22)', '#FFFFFF'],
          [10000, 24, 14.5, '#8B5CF6', '#2563EB', '#FFFFFF', 'rgba(99,102,241,0.28)', '#FFFFFF'],
        ];
        const drawPin = ([, R, , top, bot, edge, glow]) => {
          const s = 2, T = Math.round(R * 0.95), pad = glow ? 7 : 3, W = 2 * R + 2 * pad + 4, H = pad + 2 * R + T + 5;
          const c = document.createElement('canvas');
          c.width = W * s; c.height = H * s;
          const g = c.getContext('2d');
          g.scale(s, s);
          const cx = W / 2, cy = pad + R, tip = pad + 2 * R + T, b = Math.acos(R / (tip - cy));
          g.fillStyle = 'rgba(15,23,42,0.28)'; // its shadow on the ground
          g.beginPath(); g.ellipse(cx, tip + 1.5, R * 0.5, 2.4, 0, 0, Math.PI * 2); g.fill();
          if (glow) { g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R + 6, 0, Math.PI * 2); g.fill(); }
          g.beginPath(); // the drop: a circle and two lines to the tip
          g.arc(cx, cy, R, Math.PI / 2 + b, Math.PI / 2 - b + Math.PI * 2);
          g.lineTo(cx, tip); g.closePath();
          const grad = g.createLinearGradient(0, cy - R, 0, tip);
          grad.addColorStop(0, top); grad.addColorStop(1, bot);
          g.shadowColor = 'rgba(30,27,75,0.35)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
          g.fillStyle = grad; g.fill();
          g.shadowColor = 'transparent';
          g.lineWidth = 2; g.strokeStyle = edge; g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.22)'; // a glossy highlight on the head
          g.beginPath(); g.ellipse(cx - R * 0.3, cy - R * 0.45, R * 0.42, R * 0.24, -0.5, 0, Math.PI * 2); g.fill();
          return { img: { width: W * s, height: H * s, data: g.getImageData(0, 0, W * s, H * s).data }, headUp: H - cy };
        };
        const step = (pick) => ['step', ['get', 'point_count'], pick(PIN[0], 0), ...PIN.slice(1).flatMap((p, i) => [p[0], pick(p, i + 1)])];
        const heads = PIN.map((p, i) => {
          const { img, headUp } = drawPin(p);
          if (!map.hasImage(`pin${i}`)) map.addImage(`pin${i}`, img, { pixelRatio: 2 });
          return headUp;
        });
        // a ring on the ground under the bigger groups (lies flat on the map when it is tilted)
        map.addLayer({
          id: 'clusters-ground',
          type: 'circle',
          source: 'biz',
          filter: ['>=', ['get', 'point_count'], 100],
          paint: {
            'circle-radius': ['step', ['get', 'point_count'], 7, 1000, 11, 10000, 16],
            'circle-color': '#6D5CF6',
            'circle-opacity': 0.14,
            'circle-stroke-width': 1.2,
            'circle-stroke-color': '#6D5CF6',
            'circle-stroke-opacity': 0.45,
            'circle-pitch-alignment': 'map',
          },
        });
        map.addLayer({
          id: 'clusters',
          type: 'symbol',
          source: 'biz',
          filter: ['has', 'point_count'],
          layout: {
            'icon-image': step((p, i) => `pin${i}`),
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Noto Sans Bold'],
            'text-size': step((p) => p[2]),
            'text-anchor': 'center',
            'text-offset': step((p, i) => ['literal', [0, -heads[i] / p[2]]]),
            'text-allow-overlap': true,
            'symbol-sort-key': ['-', 0, ['get', 'point_count']],
            'symbol-z-order': 'source',
          },
          paint: { 'text-color': step((p) => p[7]) },
        });
        // one business: a dot in its category's colour with a white edge and a soft shadow (bigger = more ads)
        // (MapLibre wants the zoom curve outermost: extra size goes inside each stop)
        // 'Other' dots are 70% size so the real categories stand out
        // spots known only by their district (hollow) are smaller and fainter: they are approximate
        const small = ['*', ['case', ['==', ['get', 'o'], 1], 0.7, 1], ['case', ['==', ['get', 'x'], 2], 0.75, 1]];
        const sel = ['*', small, ['case', ['boolean', ['feature-state', 'sel'], false], 1.5, 1]];
        const radiusPlus = (extra, grow) => [
          'interpolate', ['linear'], ['zoom'],
          8, ['+', extra, ['*', grow, ['+', 3, ['min', 3, ['/', ['get', 'a'], 15]]]]],
          15, ['+', extra, ['*', grow, ['+', 5.5, ['min', 6, ['/', ['get', 'a'], 8]]]]],
          18, ['+', extra, ['*', grow, ['+', 8, ['min', 8, ['/', ['get', 'a'], 6]]]]],
        ];
        // the selected business: a soft ring that pulses (its opacity fades in a loop while it is selected)
        map.addLayer({
          id: 'sel-halo',
          type: 'circle',
          source: 'biz',
          filter: ['!', ['has', 'point_count']],
          paint: { 'circle-color': '#3B6EF5', 'circle-radius': radiusPlus(10, 1), 'circle-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0.22, 0], 'circle-stroke-width': 0 },
        });
        map.addLayer({
          id: 'points-shadow',
          type: 'circle',
          source: 'biz',
          filter: ['!', ['has', 'point_count']],
          paint: { 'circle-color': '#0f172a', 'circle-opacity': theme === 'night' ? 0.5 : 0.22, 'circle-radius': radiusPlus(2.5, small), 'circle-blur': 0.9, 'circle-translate': [0, 1.5] },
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
            'circle-stroke-width': ['case', ['boolean', ['feature-state', 'sel'], false], 4, ['==', ['get', 'x'], 2], 2, 2],
            'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#6D5CF6', ['==', ['get', 'x'], 2], colorExpr, theme === 'night' ? 'rgba(255,255,255,0.7)' : '#ffffff'],
            'circle-opacity': ['case', ['==', ['get', 'x'], 2], 0.55, 1],
            'circle-stroke-opacity': ['case', ['==', ['get', 'x'], 2], 0.6, 1],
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
        map.on('mousemove', 'clusters', (e) => {
          const f = e.features[0].properties;
          const el = document.createElement('div');
          el.style.font = '600 13px Inter, "Hind Siliguri", sans-serif';
          el.textContent = `${num(f.point_count)} businesses`;
          const sub = document.createElement('div');
          sub.style.cssText = 'font-weight:400;font-size:12px;opacity:.7;margin-top:2px';
          sub.textContent = `${num(f.ads)} ads · click to zoom in`;
          el.appendChild(sub);
          popup.setLngLat(e.features[0].geometry.coordinates).setDOMContent(el).addTo(map);
        });
        map.on('mouseleave', 'clusters', () => popup.remove());
        map.on('moveend', () => refreshList(map));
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
    // the other dots step back (60%) while a business is open
    const dim = sel == null ? 1 : ['case', ['boolean', ['feature-state', 'sel'], false], 1, 0.6];
    map.setPaintProperty('points', 'circle-opacity', sel == null ? ['case', ['==', ['get', 'x'], 2], 0.55, 1] : ['case', ['boolean', ['feature-state', 'sel'], false], 1, ['==', ['get', 'x'], 2], 0.35, 0.6]);
    map.setPaintProperty('points-shadow', 'circle-opacity', sel == null ? (theme === 'night' ? 0.5 : 0.22) : ['*', dim, theme === 'night' ? 0.5 : 0.22]);
    if (sel == null) return;
    map.setFeatureState({ source: 'biz', id: sel }, { sel: true });
    let pulse = 0;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const beat = () => {
      // the map may have been rebuilt (day / night) or removed: stop then
      if (map !== mapRef.current) return;
      try {
        const t = (Date.now() % 1600) / 1600;
        map.setPaintProperty('sel-halo', 'circle-opacity', ['case', ['boolean', ['feature-state', 'sel'], false], 0.3 * (1 - t), 0]);
      } catch {
        return; // the map was removed
      }
      pulse = requestAnimationFrame(beat);
    };
    if (!reduce) pulse = requestAnimationFrame(beat);
    const p = data.points;
    // a 3D map pin stands on the chosen business, so it is easy to find among the other dots
    const fam = FAMILIES[famOfCat[p.cat[sel]]] || FAMILIES[OTHER_FAMILY];
    const el = document.createElement('div');
    el.className = 'sel-pin';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="sel-pin-body" style="--pin:${fam.color}"><svg viewBox="0 0 48 62" width="56" height="72"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5A90FF"/><stop offset=".55" stop-color="#1A56F0"/><stop offset="1" stop-color="#16399E"/></linearGradient><radialGradient id="ps" cx=".35" cy=".3" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><path d="M24 60C24 60 4 37 4 22a20 20 0 1 1 40 0c0 15-20 38-20 38z" fill="url(#pg)" stroke="#fff" stroke-width="2.5"/><path d="M24 58C24 58 6 37 6 22a18 18 0 0 1 18-18" fill="url(#ps)"/><circle cx="24" cy="22" r="9" fill="#fff"/><circle cx="24" cy="22" r="5.5" fill="var(--pin)"/></svg></div><div class="sel-pin-shadow"></div>`;
    const pin = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, 4] }).setLngLat([p.lng[sel], p.lat[sel]]).addTo(map);
    map.flyTo({ center: [p.lng[sel], p.lat[sel]], zoom: Math.max(15.2, map.getZoom()), pitch: 0, padding: pad(true), duration: 1400, essential: true });
    let gone = false;
    logEvent('view-business', { category: data.categories[p.cat[sel]] || '', district: data.districts[p.dist[sel]]?.en || '' });
    api(`/map/business/${sel}`)
      .then((c) => !gone && setCard(c))
      .catch((e) => !gone && setCard({ error: e.message }));
    return () => {
      gone = true;
      cancelAnimationFrame(pulse);
      pin.remove();
    };
  }, [sel, ready]);

  function countInView(map) {
    if (!data) return;
    const b = map.getBounds();
    const p = data.points;
    const cat = catRef.current;
    const sig = sigRef.current;
    const { famOfCat: fam, hiddenFam: off } = famRef.current;
    const mode = sortRef.current;
    let n = 0;
    let live = 0;
    let reach = 0;
    let top = [];
    for (let i = 0; i < p.lng.length; i++) {
      if (cat.size && !cat.has(p.cat[i])) continue;
      if (sig && (p.flags[i] & sig) !== sig) continue;
      if (off.size && off.has(fam[p.cat[i]])) continue;
      if (p.lng[i] < b._sw.lng || p.lng[i] > b._ne.lng || p.lat[i] < b._sw.lat || p.lat[i] > b._ne.lat) continue;
      n++;
      if (p.flags[i] & 16) live++;
      if (p.flags[i] & 7) reach++;
      // points come biggest advertisers first, so for "Most ads" the first 40 in view are the top 40
      if (mode !== 'ads' || top.length < 40) top.push(i);
    }
    if (mode !== 'ads') {
      const c = map.getCenter();
      const kx = Math.cos((c.lat * Math.PI) / 180);
      const key = {
        newest: (i) => -(p.since[i] >= 0 ? p.since[i] : -1e9),
        longest: (i) => (p.since[i] >= 0 ? p.since[i] : 1e9),
        near: (i) => ((p.lng[i] - c.lng) * kx) ** 2 + (p.lat[i] - c.lat) ** 2,
      }[mode];
      top = top.map((i) => [key(i), i]).sort((x, y) => x[0] - y[0]).slice(0, 40).map((x) => x[1]);
    }
    setInView({ n, top, live, reach });
  }
  useEffect(() => {
    if (mapRef.current && ready) countInView(mapRef.current);
  }, [cats, sig, hiddenFam, sort]);

  // the list under the pointer never changes: after the map stops it waits 500 ms, and while the pointer is over
  // the list the update waits until it leaves (so a click lands on the business the user aimed at)
  const overList = useRef(false);
  const listDue = useRef(false);
  const listTimer = useRef(0);
  const refreshList = (map) => {
    clearTimeout(listTimer.current);
    listTimer.current = setTimeout(() => {
      if (overList.current) listDue.current = true;
      else countInView(map);
    }, 500);
  };
  const listHover = {
    onMouseEnter: () => (overList.current = true),
    onMouseLeave: () => {
      overList.current = false;
      if (listDue.current && mapRef.current) {
        listDue.current = false;
        countInView(mapRef.current);
      }
    },
  };

  // the legend: each family's businesses on the map (with the filters), click = hide / show
  const famCounts = useMemo(() => {
    if (!data) return [];
    const n = new Array(FAMILIES.length).fill(0);
    const p = data.points;
    for (let i = 0; i < p.cat.length; i++) {
      if (cats.size && !cats.has(p.cat[i])) continue;
      if (sig && (p.flags[i] & sig) !== sig) continue;
      n[famOfCat[p.cat[i]]]++;
    }
    return n;
  }, [data, cats, sig, famOfCat]);
  const toggleFam = (k) =>
    setHiddenFam((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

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
  // each place found with roughly how many businesses are around it (the same circle the map flies to), most first
  const placeRows = useMemo(() => {
    if (!data || !places.length) return [];
    const p = data.points;
    return places
      .map((pl) => {
        const km = pl.zoom >= 14 ? 1.2 : pl.zoom >= 12.5 ? 4 : pl.zoom >= 11 ? 10 : 30;
        const dLat = km / 110.5;
        const dLng = km / (111.3 * Math.cos((pl.lat * Math.PI) / 180));
        let n = 0;
        for (let i = 0; i < p.lng.length; i++) if (Math.abs(p.lat[i] - pl.lat) < dLat && Math.abs(p.lng[i] - pl.lng) < dLng) n++;
        const k = String(pl.kind || '').toLowerCase();
        const Icon = k.includes('district') || k.includes('division') ? MapIcon : k.includes('upazila') || k === 'city' || k === 'town' ? Building2 : k.includes('village') ? Home : MapPin;
        return { pl, n, Icon };
      });
  }, [places, data]);

  // the search list: districts straight away (from the first letter, on this page), then the server's areas and
  // markets grouped under their district; with nothing typed, the busiest districts and the last places picked
  const [searchOpen, setSearchOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const distCounts = useMemo(() => {
    if (!data) return [];
    const n = new Array(data.districts.length).fill(0);
    for (const d of data.points.dist) n[d]++;
    return n;
  }, [data]);
  const [recent, setRecent] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bdmap:recent') || '[]').slice(0, 5);
    } catch {
      return [];
    }
  });
  // each district's busiest spot (where its businesses are, not the middle of its land) — from the server
  const [anchors, setAnchors] = useState({});
  useEffect(() => {
    api('/map/district-anchors').then((r) => setAnchors(r.districts || {})).catch(() => {});
  }, []);
  const distPlace = (k) => {
    const at = anchors[k];
    return { name: data.districts[k].en, kind: 'District', sub: `${num(distCounts[k] || 0)} businesses`, lat: at ? at[1] : data.districts[k].lat, lng: at ? at[0] : data.districts[k].lng, zoom: 11.2 };
  };
  const searchItems = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    const out = [];
    if (!s) {
      recent.forEach((pl) => out.push({ group: 'Recent', pl, Icon: Clock }));
      distCounts
        .map((n, k) => [n, k])
        .sort((a, b) => b[0] - a[0])
        .slice(0, 6)
        .forEach(([n, k]) => out.push({ group: 'Busiest districts', pl: distPlace(k), n, Icon: MapIcon }));
      return out;
    }
    const flat = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const fs = flat(s);
    data.districts
      .map((d, k) => ({ k, score: [d.en, d.bn].some((x) => flat(x).startsWith(fs)) ? 0 : fs.length >= 2 && [d.en, d.bn].some((x) => flat(x).includes(fs)) ? 1 : 9 }))
      .filter((x) => x.score < 9)
      .sort((a, b) => a.score - b.score || (distCounts[b.k] || 0) - (distCounts[a.k] || 0))
      .slice(0, 4)
      .forEach(({ k }) => out.push({ group: 'Districts', pl: distPlace(k), n: distCounts[k], Icon: MapIcon }));
    const seen = new Set(out.map((x) => x.pl.name.toLowerCase()));
    placeRows
      .filter(({ pl }) => !(pl.kind === 'District' && seen.has(pl.name.toLowerCase())))
      .forEach((r) => out.push({ group: r.pl.kind === 'District' ? 'Districts' : r.pl.kind === 'Division' ? 'Divisions' : `In ${r.pl.sub}`, ...r }));
    results.forEach((i) => out.push({ group: 'Businesses', biz: i }));
    // keep each group together, in the order the groups first appear
    const order = [...new Set(out.map((x) => x.group))];
    return order.flatMap((g) => out.filter((x) => x.group === g));
  }, [q, data, recent, distCounts, placeRows, results, anchors]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setHi(-1), [q]);
  const pickItem = (it) => {
    if (!it) return;
    if (it.biz != null) {
      setSel(it.biz);
      setQ('');
    } else {
      const pl = it.pl;
      setRecent((r) => {
        const next = [pl, ...r.filter((x) => x.name !== pl.name || x.sub !== pl.sub)].slice(0, 5);
        try {
          localStorage.setItem('bdmap:recent', JSON.stringify(next));
        } catch {
          /* fine */
        }
        return next;
      });
      goPlace(pl);
    }
    setSearchOpen(false);
    searchRef.current?.blur();
  };
  const goPlace = (pl) => {
    setQ('');
    setPlaces([]);
    setSel(null);
    setPin(pl);
    setSheet(false);
    mapRef.current?.flyTo({ center: [pl.lng, pl.lat], zoom: pl.zoom, pitch: pl.zoom > 13 ? 0 : 30, padding: pad(false), duration: 1800, essential: true });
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
        mapRef.current?.flyTo({ center: [h.lng, h.lat], zoom, pitch: 0, padding: pad(false), duration: 1800, essential: true });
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

  // every category with its count, by family (the category picker)
  const catList = useMemo(() => {
    if (!data) return [];
    const n = new Array(data.categories.length).fill(0);
    for (const c of data.points.cat) n[c]++;
    return data.categories.map((name, i) => ({ name, i, n: n[i], fam: famOfCat[i] })).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
  }, [data, famOfCat]);

  const sigCount = useMemo(() => {
    if (!data) return {};
    const out = {};
    for (const [bit] of SIGNALS) out[bit] = 0;
    if (data.sigTotals) return { ...out, ...data.sigTotals }; // free accounts: the totals only (signals are a plan feature)
    for (const f of data.points.flags) for (const [bit] of SIGNALS) if (f & bit) out[bit]++;
    return out;
  }, [data]);

  const dark = theme === 'night';
  // how much a count says: free accounts see the picture (rounded, "38K+"), plans the exact number — the same rule
  // in the signals, the categories, the legend and the filters
  const free = !!data?.locked;
  const cnt = (n) => (free ? about(n) : num(n));
  const cntShort = (n) => (free ? about(n) : compact(n));
  const panel = dark ? 'bg-night-800/90 text-white ring-white/10' : 'bg-white/90 text-slate-900 ring-black/5';
  const p = data?.points;

  if (err) return <div className="grid h-screen place-items-center bg-ink-50 p-6 text-center text-rose-600">{err}</div>;

  const sigBits = SIGNALS.filter(([bit]) => sig & bit);
  const activeCount = cats.size + sigBits.length;
  const toggleCat = (c) =>
    setCats((cur) => {
      const next = new Set(cur);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  const clearAll = () => {
    setCats(new Set());
    setSig(0);
  };

  // ---- pieces shared by the desktop sidebar and the phone sheets
  const searchBox = (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setSearchOpen(false)}>
      <Search className={cn('pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 transition', searchOpen ? 'text-brand-600' : 'text-ink-400')} />
      <input
        // the box is drawn twice (desktop sidebar, phone top bar): keep the one that is showing
        ref={(el) => { if (el && el.offsetParent !== null) searchRef.current = el; }}
        value={q}
        type="search"
        enterKeyHint="search"
        onFocus={() => setSearchOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setSearchOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHi((h) => Math.min(searchItems.length - 1, h + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(-1, h - 1));
          } else if (e.key === 'Enter') pickItem(searchItems[hi >= 0 ? hi : 0]);
          else if (e.key === 'Escape') {
            if (q) setQ('');
            else {
              setSearchOpen(false);
              e.currentTarget.blur();
            }
          }
        }}
        placeholder={data?.locked ? 'Search a district, area or market' : 'Search a place or a business'}
        aria-label={data?.locked ? 'Search a district, area or market' : 'Search places and businesses'}
        role="combobox"
        aria-expanded={searchOpen && searchItems.length > 0}
        aria-autocomplete="list"
        aria-activedescendant={hi >= 0 ? `srch-${hi}` : undefined}
        autoComplete="off"
        className={cn('h-12 w-full rounded-2xl pl-11 pr-10 text-[15px] ring-1 transition focus:outline-none focus:ring-2 focus:ring-brand-400 [&::-webkit-search-cancel-button]:hidden', dark ? 'bg-white/5 text-white ring-white/10 placeholder-white/40' : 'bg-ink-50 ring-ink-200 placeholder-ink-400 focus:bg-white')}
      />
      {(q || pin) && (
        <button onClick={() => { setQ(''); setPin(null); }} aria-label={q ? 'Clear the search' : 'Remove the pin'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
      )}
      {searchOpen && searchItems.length > 0 && (
        <ul role="listbox" className={cn('absolute inset-x-0 top-[52px] z-30 max-h-[64vh] overflow-y-auto overscroll-contain rounded-2xl py-1.5 shadow-2xl ring-1', dark ? 'bg-night-800 text-white ring-white/10' : 'bg-white text-slate-900 ring-ink-200')}>
          {searchItems.map((it, k) => {
            const head = k === 0 || searchItems[k - 1].group !== it.group;
            const on = hi === k;
            const rowCls = cn('flex w-full items-center gap-3 px-3.5 py-2 text-left transition', on ? (dark ? 'bg-white/10' : 'bg-brand-50') : dark ? 'hover:bg-white/[0.06]' : 'hover:bg-ink-50');
            return (
              <li key={`${it.group}|${it.biz ?? `${it.pl.name}|${it.pl.lat}`}`} id={`srch-${k}`} role="option" aria-selected={on}>
                {head && <p className="flex items-center gap-1.5 px-3.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.12em] opacity-45">{it.group}</p>}
                {it.biz != null ? (
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHi(k)} onClick={() => pickItem(it)} className={rowCls}>
                    <CatAvatar fam={famOfCat[p.cat[it.biz]]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold"><Highlight text={p.name[it.biz]} q={q} /></span>
                      <span className="block truncate text-xs opacity-60">{data.categories[p.cat[it.biz]]} · {placeOf(data, it.biz)}</span>
                    </span>
                  </button>
                ) : (
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHi(k)} onClick={() => pickItem(it)} className={rowCls}>
                    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', it.group === 'Districts' || it.group === 'Busiest districts' ? 'bg-brand-600 text-white' : dark ? 'bg-white/10' : 'bg-brand-50 text-brand-600')}><it.Icon className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold"><Highlight text={it.pl.name} q={q} /></span>
                      <span className="block truncate text-xs opacity-55">{it.pl.kind}{it.group.startsWith('In ') || it.group === 'Recent' ? ` · ${it.pl.sub}` : it.pl.kind === 'District' ? '' : ` · ${it.pl.sub}`}</span>
                    </span>
                    {it.n > 0 && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', dark ? 'bg-white/10' : 'bg-ink-100 text-ink-600')}>{cntShort(it.n)}</span>}
                  </button>
                )}
              </li>
            );
          })}
          <li aria-hidden="true" className="flex items-center gap-3 px-3.5 pb-1 pt-2 text-[10px] opacity-40"><span>↑↓ to move</span><span>Enter to go</span><span>Esc to close</span></li>
        </ul>
      )}
    </div>
  );

  const activeChips = activeCount > 0 && (
    <div className="flex flex-wrap items-center gap-1.5">
      {[...cats].map((c) => <ActiveChip key={c} dark={dark} color={colors[c]} label={data.categories[c]} onClear={() => toggleCat(c)} />)}
      {sigBits.map(([bit, label]) => <ActiveChip key={bit} dark={dark} label={label} onClear={() => setSig(sig & ~bit)} />)}
      <button onClick={clearAll} className="ml-1 text-xs font-semibold text-brand-600 hover:underline">Clear all</button>
    </div>
  );

  // free plan: the credits and how to get more (up to 100 free: welcome, connect Facebook / LinkedIn, one post)
  const credits = acct?.credits || 0;
  const left = freeLeft(acct);
  const lockedNote = data?.locked && credits === 0 && (
    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-600 to-brand-500 p-3 text-white shadow-glow">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20"><Coins className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold">No credits left</span>
        <span className="block text-xs text-white/80">1 credit unlocks one business</span>
      </span>
      {left > 0 ? (
        <button onClick={() => setEarn(true)} className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-bold text-brand-700 shadow-sm hover:bg-brand-50">
          <Gift className="h-3.5 w-3.5" /> Free credits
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
      {inView.top.map((i, k) => {
        const on = sel === i;
        const live = p.flags[i] & 16;
        return (
          <li key={i} className="animate-row-in" style={{ animationDelay: `${Math.min(k, 9) * 30}ms` }}>
            <button onClick={() => setSel(i)} className={cn('group relative flex w-full items-center gap-3 rounded-2xl py-2.5 pl-2 pr-3 text-left transition', on ? (dark ? 'bg-white/10 ring-1 ring-inset ring-white/20' : 'bg-brand-50 ring-1 ring-inset ring-brand-200') : dark ? 'hover:bg-white/[0.06]' : 'hover:bg-ink-50')}>
              {on && <span className="absolute inset-y-3 left-0 w-1 rounded-full bg-brand-600" aria-hidden="true" />}
              <span className="w-5 shrink-0 text-right text-[11px] font-bold tabular-nums opacity-35">{k + 1}</span>
              <span className="relative">
                <CatAvatar fam={famOfCat[p.cat[i]]} />
                {live ? <span className={cn('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2', dark ? 'ring-night-800' : 'ring-white')} title="Running ads now" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
                  {data.locked && !opened.has(i) ? <MaskedName masked={nameOf(i)} /> : <span className="truncate">{nameOf(i)}</span>}
                  {data.locked && opened.has(i) && <LockOpen className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-label="Unlocked with a credit" />}
                </span>
                <span className="block truncate text-xs opacity-55">{data.categories[p.cat[i]]} · {placeOf(data, i)}</span>
                <RowChips flags={p.flags[i]} dark={dark} />
              </span>
              <span className={cn('shrink-0 rounded-xl px-2 py-1 text-right', dark ? 'bg-white/5' : 'bg-ink-50 group-hover:bg-white')}>
                <span className="block font-display text-sm font-extrabold tabular-nums">{num(p.ads[i])}</span>
                <span className="block text-[10px] leading-none opacity-50">ads</span>
              </span>
            </button>
          </li>
        );
      })}
      {!inView.top.length && <li className="px-3 py-8 text-center text-sm opacity-60">No businesses here — move the map or clear the filters</li>}
    </ul>
  );

  const sortSelect = (
    <label className="flex items-center gap-1 pb-1 text-xs">
      <span className="opacity-50">Sort:</span>
      <select value={sort} onChange={(e) => setSort(e.target.value)} className="cursor-pointer bg-transparent font-semibold focus:outline-none" aria-label="Sort the list">
        {SORTS.map(([k, l]) => <option key={k} value={k} className="text-ink-900">{l === 'Nearest' ? 'Nearest to map center' : l === 'Longest' ? 'Longest running' : l}</option>)}
      </select>
    </label>
  );
  const countLine = (
    <div className="flex items-end justify-between gap-2">
      <div>
        <p className="font-display text-2xl font-extrabold leading-tight tabular-nums">{num(inView.n)}</p>
        <p className="text-xs font-semibold opacity-55">businesses in view</p>
      </div>
      {sortSelect}
    </div>
  );

  // desktop: what is in view right now — the count, and two quick meters
  const share = (a) => {
    const v = inView.n ? Math.round((a / inView.n) * 100) : 0;
    return free ? Math.round(v / 5) * 5 : v;
  };
  const viewStats = (
    <div className={cn('rounded-2xl p-3.5', dark ? 'bg-white/[0.04] ring-1 ring-white/10' : 'bg-gradient-to-br from-brand-50 to-white ring-1 ring-brand-100')}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-display text-[26px] font-extrabold leading-none tracking-tight tabular-nums">{cnt(inView.n)}</p>
          <p className="mt-1 text-xs font-semibold opacity-55">businesses in view</p>
        </div>
        <div className="flex gap-3 text-right">
          {[['Ads now', share(inView.live), '#10B981'], ['Reachable', share(inView.reach), '#1A56F0']].map(([l, v, c]) => (
            <div key={l} className="w-[62px]">
              <p className="font-display text-sm font-extrabold tabular-nums">{free ? '~' : ''}{v}%</p>
              <div className={cn('mt-1 h-1.5 overflow-hidden rounded-full', dark ? 'bg-white/10' : 'bg-ink-200/70')}><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: c }} /></div>
              <p className="mt-1 text-[10px] font-semibold opacity-50">{l}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={cn('mt-3 grid grid-cols-4 gap-1 rounded-xl p-1', dark ? 'bg-black/20' : 'bg-white ring-1 ring-ink-200/70')} role="radiogroup" aria-label="Sort the list">
        {SORTS.map(([k, l]) => (
          <button key={k} role="radio" aria-checked={sort === k} onClick={() => setSort(k)} className={cn('rounded-lg py-1.5 text-[11px] font-bold transition', sort === k ? 'bg-brand-600 text-white shadow-sm' : dark ? 'text-white/70 hover:bg-white/10' : 'text-ink-600 hover:bg-ink-50')}>{l}</button>
        ))}
      </div>
      {free && (
        <a href={`${APP}/pricing`} target="_blank" rel="noreferrer" className={cn('mt-2.5 flex items-center gap-2 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition', dark ? 'bg-white/5 text-white/75 hover:bg-white/10' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/70 hover:bg-amber-100')}>
          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" /> Rounded numbers on the free plan. Every name and exact number with a plan
          <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0" />
        </a>
      )}
    </div>
  );

  // desktop: the signals as a grid of tiles (all visible at once, no sideways scrolling)
  const sigOnCount = sigBits.length;
  const signalTiles = (
    <div>
      <button onClick={() => setSigOpen((o) => !o)} aria-expanded={sigOpen} className="flex w-full items-center gap-2 px-0.5 text-[11px] font-bold uppercase tracking-[0.12em] opacity-60 hover:opacity-90">
        Opportunity signals
        {free && <span className="flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-px text-[10px] tracking-normal text-amber-800"><Lock className="h-2.5 w-2.5" /> Plan</span>}
        {sigOnCount > 0 && <span className="rounded-full bg-brand-600 px-1.5 py-px text-[10px] tracking-normal text-white">{sigOnCount} on</span>}
        <ChevronDown className={cn('ml-auto h-3.5 w-3.5 transition', !sigOpen && '-rotate-90')} />
      </button>
      {sigOpen && free && (
        <p className={cn('mt-2 rounded-xl px-3 py-2 text-[11.5px] leading-snug', dark ? 'bg-white/5 text-white/75' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/70')}>
          Find businesses by what they need: no website, WhatsApp orders and more.{' '}
          <a href={`${APP}/pricing`} target="_blank" rel="noreferrer" className="font-bold underline underline-offset-2">Filter with a plan</a>
        </p>
      )}
      {sigOpen && (
        <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="Signals">
          {SIGNALS.map(([bit, label, Icon]) => {
            const on = !!(sig & bit);
            if (free) {
              // free accounts: what exists and roughly how many — filtering by it comes with a plan
              return (
                <a key={bit} href={`${APP}/pricing`} target="_blank" rel="noreferrer" title={`${label}: filter by it with a plan`} className={cn('relative flex flex-col items-start gap-1 rounded-xl px-2.5 py-2 text-left ring-1 transition', dark ? 'bg-white/[0.03] ring-white/10 hover:bg-white/10' : 'bg-ink-50/70 ring-ink-200 hover:ring-amber-300')}>
                  <span className="flex w-full items-center justify-between">
                    <Icon className="h-4 w-4 text-brand-600/70" />
                    <span className="text-[10px] font-semibold tabular-nums opacity-45">{cntShort(sigCount[bit] || 0)}</span>
                  </span>
                  <span className="flex w-full items-center gap-1 text-[11.5px] font-semibold leading-tight opacity-75"><span className="truncate">{SIG_SHORT[bit] || label}</span><Lock className="h-2.5 w-2.5 shrink-0 opacity-50" /></span>
                </a>
              );
            }
            return (
              <button key={bit} onClick={() => setSig(sig ^ bit)} aria-pressed={on} title={label} className={cn('flex flex-col items-start gap-1 rounded-xl px-2.5 py-2 text-left ring-1 transition', on ? 'bg-brand-600 text-white shadow-glow ring-brand-500' : dark ? 'bg-white/5 ring-white/10 hover:bg-white/10' : 'bg-white ring-ink-200 hover:ring-brand-300')}>
                <span className="flex w-full items-center justify-between">
                  <Icon className={cn('h-4 w-4', on ? 'text-white' : 'text-brand-600')} />
                  <span className={cn('text-[10px] font-semibold tabular-nums', on ? 'text-white/75' : 'opacity-45')}>{cntShort(sigCount[bit] || 0)}</span>
                </span>
                <span className="w-full truncate text-[11.5px] font-semibold leading-tight">{SIG_SHORT[bit] || label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const toggleSide = (open) => {
    sideOpen = open;
    setSide(open);
    try {
      localStorage.setItem('bdmap:side', open ? 'open' : 'closed');
    } catch {
      /* fine */
    }
    track('sidebar', { open });
  };

  return (
    <div className={cn('fixed inset-0 font-sans', dark ? 'bg-night-900 text-white' : 'bg-ink-50 text-ink-900')}>
      <div ref={box} className="absolute inset-0" />
      {!data && (
        <div className="absolute inset-0 grid place-items-center text-brand-700">
          <span className="flex items-center gap-2"><Loader2 className="h-5 w-5 animate-spin" /> Placing businesses on the map…</span>
        </div>
      )}

      {/* ================= DESKTOP: one sidebar (folds into a slim rail) ================= */}
      {data && side && (
        <aside className={cn('absolute bottom-4 left-4 top-4 z-10 hidden w-[380px] animate-panel-in flex-col overflow-hidden rounded-[28px] shadow-2xl ring-1 backdrop-blur-xl lg:flex', panel)} aria-label="Map filters and businesses">
          <div className="space-y-3 border-b p-4" style={{ borderColor: dark ? 'rgba(255,255,255,0.08)' : '#EDF1F7' }}>
            <div className="flex items-center gap-2">
              <button onClick={onHome} aria-label="Home" className="flex min-w-0 items-center gap-2">
                <img src="/favicon.png" alt="" className="h-8 w-8 shrink-0 rounded-[22%]" />
                <span className="truncate font-display text-[15px] font-extrabold tracking-tight">BD Live Ad Map</span>
              </button>
              <span className="hidden shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 2xl:flex"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live</span>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {data.locked && credits > 0 && <CreditsChip credits={credits} dark={dark} onMore={() => (left > 0 ? setEarn(true) : window.open(`${APP}/billing`, '_blank', 'noopener'))} />}
                <AccountMenu me={me} dark={dark} onTheme={() => setTheme(dark ? 'day' : 'night')} onEarn={left > 0 ? () => setEarn(true) : null} onLogout={onLogout} />
                <button onClick={() => toggleSide(false)} aria-label="Fold the panel" title="Fold the panel" className={cn('flex h-9 w-9 items-center justify-center rounded-xl transition', dark ? 'hover:bg-white/10' : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900')}>
                  <PanelLeftClose className="h-[18px] w-[18px]" />
                </button>
              </div>
            </div>
            {searchBox}
          </div>
          {/* filters, the numbers and the list scroll as one; the numbers and sort stay on top while the list scrolls */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div className="space-y-3 px-4 pt-3">
              <CategoryPicker list={catList} chosen={cats} onToggle={toggleCat} onClear={() => setCats(new Set())} colors={colors} dark={dark} fmt={cntShort} />
              {signalTiles}
              {activeChips}
              {lockedNote}
            </div>
            <div className={cn('sticky top-0 z-10 px-3 pb-2 pt-3 backdrop-blur-xl', dark ? 'bg-night-800/85' : 'bg-white/85')}>{viewStats}</div>
            <div className="px-2 pb-3" {...listHover}>{list}</div>
          </div>
        </aside>
      )}
      {data && !side && (
        <nav className={cn('absolute left-4 top-4 z-10 hidden w-[64px] animate-panel-in flex-col items-center gap-1.5 rounded-[24px] p-2 shadow-2xl ring-1 backdrop-blur-xl lg:flex', panel)} aria-label="Map panel (folded)">
          <button onClick={onHome} aria-label="Home" className="mb-1 p-1"><img src="/favicon.png" alt="" className="h-9 w-9 rounded-[22%]" /></button>
          {[
            [PanelLeftOpen, 'Open the panel', () => toggleSide(true), 0],
            [Search, 'Search', () => { toggleSide(true); setTimeout(() => searchRef.current?.focus(), 80); }, 0],
            [SlidersHorizontal, 'Filters', () => toggleSide(true), activeCount],
          ].map(([I, l, fn, badge]) => (
            <button key={l} onClick={fn} aria-label={l} title={l} className={cn('relative flex h-11 w-11 items-center justify-center rounded-2xl transition', dark ? 'hover:bg-white/10' : 'text-ink-600 hover:bg-brand-50 hover:text-brand-700')}>
              <I className="h-5 w-5" />
              {badge > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{badge}</span>}
            </button>
          ))}
          <span className={cn('my-1 h-px w-8', dark ? 'bg-white/10' : 'bg-ink-200')} />
          <button onClick={() => toggleSide(true)} title={`${num(inView.n)} businesses in view`} className="flex flex-col items-center rounded-2xl px-1 py-1.5">
            <span className="font-display text-sm font-extrabold tabular-nums">{cntShort(inView.n)}</span>
            <span className="text-[9px] font-semibold uppercase tracking-wide opacity-50">in view</span>
          </button>
          {data.locked && <span className="flex flex-col items-center rounded-2xl bg-amber-50 px-1.5 py-1.5 text-amber-900" title={`${num(credits)} credits`}><Coins className="h-4 w-4 text-amber-500" /><span className="text-[11px] font-bold tabular-nums">{num(credits)}</span></span>}
          <div className="mt-1"><AccountMenu alignLeft me={me} dark={dark} onTheme={() => setTheme(dark ? 'day' : 'night')} onEarn={left > 0 ? () => setEarn(true) : null} onLogout={onLogout} /></div>
        </nav>
      )}

      {/* ================= DESKTOP: the categories — what each dot colour means, as a strip along the bottom ================= */}
      {data && (() => {
        const all = famCounts.reduce((a, b) => a + b, 0) || 1;
        const fams = FAMILIES.map((f, k) => ({ f, k, n: famCounts[k] || 0 })).filter((x) => x.n > 0).sort((a, b) => (a.k === OTHER_FAMILY) - (b.k === OTHER_FAMILY) || b.n - a.n);
        const sh = (n) => {
          const v = (n / all) * 100;
          return v < 1 ? '<1%' : `${free ? '~' : ''}${free && v >= 10 ? Math.round(v / 5) * 5 : Math.round(v)}%`;
        };
        return (
          <div className={cn('absolute bottom-4 z-10 hidden max-w-[calc(100vw-560px)] rounded-[22px] p-2.5 shadow-xl ring-1 backdrop-blur-xl lg:block', side ? 'left-[412px]' : 'left-[96px]', dark ? 'bg-night-800/90 text-white ring-white/10' : 'bg-white/90 text-slate-900 ring-ink-200')} aria-label="Categories on the map">
            <div className="flex items-center gap-2.5">
              <button onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen} className={cn('flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] transition', dark ? 'hover:bg-white/10' : 'text-ink-500 hover:bg-ink-100')}>
                Categories <ChevronUp className={cn('h-3.5 w-3.5 transition', !legendOpen && 'rotate-180')} />
              </button>
              {/* each family's share of the businesses on the map, drawn to size */}
              <div className="flex h-2.5 min-w-[180px] flex-1 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
                {fams.map(({ f, k, n }) => (
                  <span key={f.key} className={cn('h-full min-w-[3px] transition-opacity', hiddenFam.has(k) && 'opacity-20')} style={{ width: `${(n / all) * 100}%`, background: f.color }} />
                ))}
              </div>
              {hiddenFam.size > 0 && <button onClick={() => setHiddenFam(new Set())} className="shrink-0 px-1 text-xs font-semibold text-brand-600 hover:underline">Show all</button>}
            </div>
            {legendOpen && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {fams.map(({ f, k, n }) => {
                  const off = hiddenFam.has(k);
                  const Icon = FAMILY_ICON[f.key] || Store;
                  return (
                    <li key={f.key}>
                      <button onClick={() => toggleFam(k)} aria-pressed={!off} title={`${off ? 'Show' : 'Hide'} ${f.label} · ${cnt(n)} businesses`} className={cn('flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-[12px] font-semibold ring-1 transition', off ? 'opacity-45 ring-transparent' : dark ? 'bg-white/5 ring-white/10 hover:bg-white/10' : 'bg-white ring-ink-200 hover:ring-ink-300')}>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: `${f.color}26`, color: f.key === 'other' ? '#5B6478' : f.color }}><Icon className="h-3.5 w-3.5" /></span>
                        <span className={cn(off && 'line-through')}>{f.label}</span>
                        <span className="tabular-nums opacity-50">{sh(n)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })()}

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
        <div className={cn('absolute right-3 top-[72px] z-10 flex flex-col gap-2 lg:top-1/2 lg:-translate-y-1/2', sel == null ? 'lg:right-4' : cardW === 96 ? 'lg:right-[100px]' : cardW === 540 ? 'lg:right-[552px]' : 'lg:right-[432px]')} role="toolbar" aria-label="Map controls">
          <div className="hidden flex-col overflow-hidden rounded-[10px] shadow-lg ring-1 ring-black/5 lg:flex">
            <CtrlBtn dark={dark} onClick={() => mapRef.current?.zoomIn()} label="Zoom in"><Plus className="h-5 w-5" /></CtrlBtn>
            <CtrlBtn dark={dark} onClick={() => mapRef.current?.zoomOut()} label="Zoom out"><Minus className="h-5 w-5" /></CtrlBtn>
          </div>
          <CtrlBtn dark={dark} single onClick={nearMe} label="Show my location" on={!!here}>
            {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
          </CtrlBtn>
          <CtrlBtn dark={dark} single onClick={() => { setSel(null); mapRef.current?.flyTo({ ...BD, pitch: 0, bearing: 0, padding: pad(false), duration: 1400, essential: true }); }} label="Whole Bangladesh"><Maximize className="h-5 w-5" /></CtrlBtn>
          <CtrlBtn dark={dark} single onClick={() => { const m = mapRef.current; if (m) m.easeTo({ pitch: m.getPitch() > 5 ? 0 : 50, duration: 600 }); }} label="2D / 3D"><Box className="h-5 w-5" /></CtrlBtn>
          <CtrlBtn dark={dark} single className="lg:hidden" onClick={() => setTheme(dark ? 'day' : 'night')} label={dark ? 'Day map' : 'Night map'}>{dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</CtrlBtn>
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
          <div className="flex-1 overflow-y-auto px-2 pb-4" {...listHover}>{list}</div>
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
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Signals {free && <span className="flex items-center gap-1 normal-case tracking-normal"><Lock className="h-3 w-3" /> with a plan</span>}</p>
            <div className="flex flex-wrap gap-2">
              {SIGNALS.map(([bit, label, Icon]) => (
                <Chip key={bit} on={!!(sig & bit)} dark={dark} onClick={() => (free ? window.open(`${APP}/pricing`, '_blank', 'noopener') : setSig(sig ^ bit))}>
                  <Icon className="h-3.5 w-3.5" /> {label} <span className="opacity-50">{cntShort(sigCount[bit] || 0)}</span>
                </Chip>
              ))}
            </div>
            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Category</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={!cats.size} dark={dark} onClick={() => setCats(new Set())}>All</Chip>
              {catList.slice(0, 24).map((c) => (
                <Chip key={c.i} on={cats.has(c.i)} dark={dark} onClick={() => toggleCat(c.i)}>
                  <span className="h-2 w-2 rounded-full" style={{ background: colors[c.i] }} /> {c.name} <span className="opacity-50">{cntShort(c.n)}</span>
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
        <BusinessCard onSize={setCardW} i={sel} name={nameOf(sel)} data={data} card={card} colors={colors} dark={dark} panel={panel} go={go} acct={acct} onReveal={reveal} onEarn={() => setEarn(true)} onClose={() => setSel(null)} />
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

// The 8 divisions, so the overview reads as Bangladesh's own regions: each a soft tint of its own, a white-and-violet
// border, and its name in spaced capitals. Tints and names fade out as you zoom in (districts and streets take over).
// Boundaries: /geo/bd-divisions.json (the same shapes the posters use).
const DIV_TINT = ['#F59E0B', '#6D5CF6', '#10B981', '#EF4444', '#0EA5E9', '#14B8A6', '#22C55E', '#EC4899'];
const DIV_NAME = { Chittagong: 'Chattogram', Barisal: 'Barishal' };
async function addDivisions(map, theme) {
  let gj;
  try { gj = await fetch('/geo/bd-divisions.json').then((r) => r.json()); } catch { return; }
  if (!map.getStyle() || map.getSource('divisions')) return;
  const night = theme === 'night';
  // a label point per division: the middle of its biggest piece (by vertex box), good enough for these shapes
  const labels = gj.features.map((f) => {
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
    const ring = polys.map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
    let x = 0, y = 0;
    for (const [lx, ly] of ring) { x += lx; y += ly; }
    return { type: 'Feature', properties: { name: (DIV_NAME[f.properties.en] || f.properties.en).toUpperCase(), bn: f.properties.bn }, geometry: { type: 'Point', coordinates: [x / ring.length, y / ring.length] } };
  });
  gj.features.forEach((f) => (f.properties.tint = DIV_TINT[f.properties.id % DIV_TINT.length]));
  map.addSource('divisions', { type: 'geojson', data: gj });
  map.addSource('division-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: labels } });
  const below = map.getLayer('heat') ? 'heat' : undefined;
  // the base map's own small "… DIVISION" / state names would repeat ours
  for (const l of map.getStyle().layers) if (l.type === 'symbol' && /state/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
  map.addLayer({ id: 'div-fill', type: 'fill', source: 'divisions', maxzoom: 10, paint: { 'fill-color': ['get', 'tint'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, night ? 0.16 : 0.11, 9.5, 0] } }, below);
  map.addLayer({ id: 'div-casing', type: 'line', source: 'divisions', paint: { 'line-color': night ? '#0B0A18' : '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3.5, 9, 5], 'line-opacity': 0.9 }, layout: { 'line-join': 'round' } }, below);
  map.addLayer({ id: 'div-line', type: 'line', source: 'divisions', paint: { 'line-color': '#6D5CF6', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.3, 9, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.65, 11, 0.35], 'line-dasharray': [3, 2] }, layout: { 'line-join': 'round' } }, below);
  map.addLayer({
    id: 'div-name',
    type: 'symbol',
    source: 'division-labels',
    maxzoom: 9,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 8, 15],
      'text-letter-spacing': 0.28,
      'text-allow-overlap': true, // always shown, under the pins
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': night ? '#C9C2FF' : '#3A2FA8',
      'text-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.75, 8.5, 0],
      'text-halo-color': night ? 'rgba(11,10,24,0.85)' : 'rgba(255,255,255,0.95)',
      'text-halo-width': 2,
    },
  }, below);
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

function BusinessCard({ i, name, data, card, colors, dark, panel, go, acct, onReveal, onEarn, onClose, onSize }) {
  const p = data.points;
  const color = colors[p.cat[i]];
  // desktop: normal or wide (remembered), or folded into a slim tab (a new business opens it again)
  const [wide, setWide] = useState(() => {
    try {
      return localStorage.getItem('bdmap:card') === 'wide';
    } catch {
      return false;
    }
  });
  const [folded, setFolded] = useState(false);
  useEffect(() => setFolded(false), [i]);
  useEffect(() => {
    cardRight = folded ? 96 : wide ? 540 : 420;
    onSize?.(cardRight);
  }, [wide, folded, onSize]);
  const sizeTo = (w) => {
    setWide(w);
    try {
      localStorage.setItem('bdmap:card', w ? 'wide' : 'normal');
    } catch {
      /* fine */
    }
  };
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
  const since = p.since[i] >= 0 ? new Date(data.epoch + p.since[i] * 864e5).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—';
  const live = !!(p.flags[i] & 16);
  const ctl = cn('flex h-9 w-9 items-center justify-center rounded-xl transition', dark ? 'hover:bg-white/10' : 'hover:bg-black/5');

  // folded (desktop): a slim tab on the right edge — the business stays pinned on the map
  if (folded) {
    return (
      <aside className={cn('absolute right-4 top-4 z-20 hidden w-[72px] animate-panel-in flex-col items-center gap-2 rounded-[24px] p-2 shadow-2xl ring-1 backdrop-blur-xl lg:flex', panel)} aria-label={`${title} (folded)`}>
        <button onClick={() => setFolded(false)} aria-label="Open the business card" title="Open the business card" className={ctl}><ChevronsLeft className="h-5 w-5" /></button>
        <CatAvatar fam={familyOf(data.categories[p.cat[i]])} />
        <span className="text-center">
          <span className="block font-display text-sm font-extrabold tabular-nums">{num(p.ads[i])}</span>
          <span className="block text-[9px] font-semibold uppercase tracking-wide opacity-50">ads</span>
        </span>
        {live && <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" title="Running ads now" />}
        <button onClick={onClose} aria-label="Close" title="Close" className={ctl}><X className="h-4 w-4" /></button>
      </aside>
    );
  }

  return (
    <aside className={cn('absolute z-20 flex animate-panel-in flex-col overflow-hidden shadow-2xl ring-1 backdrop-blur-xl transition-[width] duration-300', panel, 'inset-x-0 bottom-0 max-h-[78svh] rounded-t-[28px] lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-4 lg:max-h-none lg:rounded-[28px]', wide ? 'lg:w-[520px]' : 'lg:w-[400px]')} aria-label={title}>
      <div className="relative overflow-hidden p-5 pb-4">
        {/* the category colour as a soft glow, with the map's hexagons faintly behind */}
        <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: `radial-gradient(120% 90% at 0% 0%, ${color}66, transparent 60%), radial-gradient(80% 60% at 100% 0%, ${color}22, transparent 70%)` }} />
        <div className="flex items-center gap-1">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold', live ? 'bg-emerald-500/15 text-emerald-600' : dark ? 'bg-white/10 text-white/70' : 'bg-black/5 text-ink-600')}>
            <span className={cn('h-1.5 w-1.5 rounded-full', live ? 'animate-pulse bg-emerald-500' : 'bg-ink-400')} /> {live ? 'Running ads now' : 'Not running ads now'}
          </span>
          <div className="ml-auto flex items-center">
            <button onClick={() => sizeTo(!wide)} aria-label={wide ? 'Make the card narrower' : 'Make the card wider'} title={wide ? 'Narrower' : 'Wider'} className={cn(ctl, 'hidden lg:flex')}>{wide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
            <button onClick={() => setFolded(true)} aria-label="Fold the card" title="Fold the card" className={cn(ctl, 'hidden lg:flex')}><ChevronsRight className="h-5 w-5" /></button>
            <button onClick={onClose} aria-label="Close" title="Close" className={ctl}><X className="h-5 w-5" /></button>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-3.5">
          <CatAvatar fam={familyOf(data.categories[p.cat[i]])} big />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere]">{data.locked && card?.locked ? <MaskedName masked={title} /> : title}</h2>
            <p className="mt-0.5 truncate text-sm opacity-70">{data.categories[p.cat[i]]}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm"><MapPin className="h-4 w-4 shrink-0 text-brand-500" /> <span className="truncate">{placeOf(data, i)}</span></p>
          </div>
        </div>
        {p.acc?.[i] === 2 && <p className="mt-2 text-xs opacity-60">Approximate spot: the business's address names only {data.districts[p.dist[i]].en}.</p>}
        {/* the numbers at a glance */}
        <div className={cn('mt-4 grid gap-2', wide ? 'grid-cols-4' : 'grid-cols-3')}>
          {[
            [Megaphone, 'Ads', num(p.ads[i])],
            [Calendar, 'Since', since],
            [Sparkle, 'Running now', card && !card.error ? num(card.adsNow || 0) : '…'],
            ...(wide ? [[MessagesSquare, 'Orders via', card?.orderVia?.[0] || '—']] : []),
          ].map(([I, l, v]) => (
            <div key={l} className={cn('rounded-2xl px-3 py-2.5 ring-1', dark ? 'bg-white/[0.05] ring-white/10' : 'bg-white/80 ring-black/5')}>
              <p className="flex items-center gap-1 text-[11px] opacity-55"><I className="h-3 w-3" /> {l}</p>
              <p className="mt-0.5 truncate font-display text-[15px] font-extrabold tabular-nums">{v}</p>
            </div>
          ))}
        </div>
        {/* the one action: unlock — right under the name, never below the fold */}
        {card?.locked && (
          <div className={cn('mt-3 rounded-2xl p-3 ring-1', dark ? 'bg-white/[0.06] ring-white/10' : 'bg-white ring-ink-200')}>
            <div className="flex items-center gap-3">
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', dark ? 'bg-white/10' : 'bg-ink-100')}><Lock className="h-4 w-4 opacity-70" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Unlock contacts</span>
                <span className="block text-xs opacity-60">
                  <b className="font-semibold text-amber-600">1 credit</b> · you have {num(credits)}
                </span>
              </span>
              {credits > 0 ? (
                <button onClick={open} disabled={busy} className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#3B6EF5] to-[#6D5CF6] px-4 py-2 text-sm font-bold text-white shadow-md hover:brightness-110 disabled:opacity-60">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockOpen className="h-4 w-4" />} Unlock
                </button>
              ) : freeLeft(acct) > 0 ? (
                <button onClick={onEarn} className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#3B6EF5] to-[#6D5CF6] px-4 py-2 text-sm font-bold text-white shadow-md hover:brightness-110">
                  <Gift className="h-4 w-4" /> Free credits
                </button>
              ) : (
                <a href={`${APP}/billing`} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#3B6EF5] to-[#6D5CF6] px-4 py-2 text-sm font-bold text-white shadow-md hover:brightness-110">
                  See plans <ArrowRight className="h-4 w-4" />
                </a>
              )}
            </div>
            <p className="mt-2 text-xs opacity-60">{UNLOCK_LINE}</p>
            {rerr && <p role="alert" className="mt-1 text-xs font-semibold text-rose-500">{rerr}</p>}
          </div>
        )}
      </div>
      <div className={cn('flex-1 space-y-4 overflow-y-auto px-5 pb-6 pt-1', wide && 'lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 lg:[&>*]:min-w-0')}>
        {card && !card.error && card.history?.length > 1 && <AdMonthsMini history={card.history} dark={dark} wide={wide} />}
        {!card && <div className="space-y-2">{[0, 1, 2].map((k) => <div key={k} className="h-11 animate-pulse rounded-xl bg-white/[0.06]" />)}</div>}
        {card?.error && <p className="text-sm text-rose-300">{card.error}</p>}
        {/* why pitch them: each signal with its full advice */}
        {SIGNALS.some(([bit]) => (p.flags[i] | (card?.signals || 0)) & bit) && <WhyPitch flags={p.flags[i] | (card?.signals || 0)} dark={dark} />}
        {/* how they sell: order channels, ad style, offers and price — in three labelled rows */}
        {card && !card.error && (card.offers?.length > 0 || card.orderVia?.length > 0 || card.formats?.length > 0 || card.priceMin) && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] opacity-50">How they sell</p>
            <TagRow label="Orders via" items={card.orderVia} dark={dark} />
            <TagRow label="Ad style" items={card.formats} dark={dark} />
            <TagRow label="Offers" items={[...(card.offers || []), ...(card.priceMin ? [`৳${num(card.priceMin)}${card.priceMax && card.priceMax !== card.priceMin ? `–${num(card.priceMax)}` : ''}`] : [])]} dark={dark} />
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
                <li key={`${label}${v}`} className={cn('flex items-center gap-2 rounded-xl py-1.5 pl-3.5 pr-1.5 text-sm', dark ? 'bg-white/[0.05]' : 'bg-slate-100', !unlocked && 'opacity-70')}>
                  <Icon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                  <span className="sr-only">{label}: </span>
                  <span className={cn('min-w-0 flex-1 py-1 tabular-nums', unlocked ? 'select-all [overflow-wrap:anywhere]' : 'select-none tracking-wide')}>{v}</span>
                  {unlocked ? (
                    <>
                      <CopyBtn text={v} dark={dark} label={label} />
                      <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" onClick={() => track(`contact-${label.toLowerCase()}`)} className={cn('inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold', label === 'WhatsApp' ? 'bg-[#25D366] text-white hover:brightness-105' : dark ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-white text-ink-800 ring-1 ring-ink-200 hover:text-brand-700')}>
                        {label === 'WhatsApp' && <MessageCircle className="h-3.5 w-3.5" />} {act}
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

/** Ads running each month (the last 12 we know), as small bars — the latest month darkest. */
function AdMonthsMini({ history, dark, wide }) {
  const list = history.slice(-12);
  const max = Math.max(1, ...list.map((h) => h.n || 0));
  const label = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' });
  return (
    <div className={cn('rounded-2xl p-3.5 ring-1', dark ? 'bg-white/[0.04] ring-white/10' : 'bg-ink-50 ring-ink-200/70', wide && 'lg:col-span-2')}>
      <p className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Ads per month <span className="normal-case tracking-normal">last {list.length} months</span></p>
      <div className="mt-3 flex h-16 items-end gap-1" role="img" aria-label={`Ads per month: ${list.map((h) => `${label(h.m)} ${h.n}`).join(', ')}`}>
        {list.map((h, k) => (
          <span key={h.m} title={`${label(h.m)} ${h.m.slice(0, 4)}: ${num(h.n)} ads`} className="flex-1 rounded-t-[4px] transition-[height] duration-500" style={{ height: `${Math.max(6, ((h.n || 0) / max) * 100)}%`, background: k === list.length - 1 ? '#1A56F0' : dark ? 'rgba(141,181,255,0.45)' : '#BBD3FF' }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] opacity-45"><span>{label(list[0].m)}</span><span>{label(list[list.length - 1].m)}</span></div>
    </div>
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
    ...many(card.whatsapps, card.whatsapp).map((v) => ({ Icon: MessageCircle, label: 'WhatsApp', v, href: `https://wa.me/${digitsOf(v).replace(/^0/, '880')}`, act: 'Chat on WhatsApp' })),
    ...many(card.emails, card.email).map((v) => ({ Icon: Mail, label: 'Email', v, href: `mailto:${v}`, act: 'Email' })),
    ...(card.website ? [{ Icon: Globe, label: 'Website', v: card.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), href: card.website, act: 'Visit site' }] : []),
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

// ---------------- P1 pieces (see the UI/UX sheet): category icons, masked names, chips, menus, controls ----------------
const FAMILY_ICON = { fashion: Shirt, beauty: Sparkles, food: Utensils, health: Stethoscope, education: GraduationCap, electronics: Smartphone, home: Sofa, services: Briefcase, other: Store };

/** The category's icon on a tint of its family colour. */
function CatAvatar({ fam, big }) {
  const f = FAMILIES[fam] || FAMILIES[OTHER_FAMILY];
  const Icon = FAMILY_ICON[f.key] || Store;
  return (
    <span className={cn('flex shrink-0 items-center justify-center', big ? 'h-14 w-14 rounded-2xl shadow-md' : 'h-10 w-10 rounded-xl')} style={{ background: `${f.color}26`, color: f.key === 'other' ? '#5B6478' : f.color }} aria-hidden="true">
      <Icon className={big ? 'h-6 w-6' : 'h-[18px] w-[18px]'} />
    </span>
  );
}

/** A locked name: its first letter and a soft bar as long as the name (not a row of dots). */
function MaskedName({ masked }) {
  const len = Math.max(4, String(masked).length - 1);
  return (
    <span className="flex min-w-0 items-center gap-1.5" aria-label="Name hidden — unlock to see it">
      <span>{String(masked)[0]}</span>
      <span className="h-3 rounded-full bg-current opacity-15 blur-[1.5px]" style={{ width: Math.min(120, len * 8) }} />
      <Lock className="h-3 w-3 shrink-0 opacity-40" />
    </span>
  );
}

// the two strongest signals shown on a list row
const ROW_SIGNALS = [[32, 'No website'], [128, 'WhatsApp'], [64, 'Messenger'], [32768, 'New'], [4096, 'Discounts'], [2048, 'Image ads only']];
function RowChips({ flags, dark }) {
  const on = ROW_SIGNALS.filter(([bit]) => flags & bit).slice(0, 2);
  if (!on.length) return null;
  return (
    <span className="mt-1 flex gap-1">
      {on.map(([bit, label]) => (
        <span key={bit} className={cn('rounded-full px-1.5 py-px text-[10px] font-semibold', bit === 32 ? 'bg-amber-100 text-amber-800' : dark ? 'bg-white/10 text-white/80' : 'bg-brand-50 text-brand-700')}>{label}</span>
      ))}
    </span>
  );
}

/** Category picker: a searchable popover grouped by family, several at once. */
function CategoryPicker({ list, chosen, onToggle, onClear, colors, dark, fmt = compact }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const s = q.trim().toLowerCase();
  const shown = list.filter((c) => c.name !== 'Other' && (!s || c.name.toLowerCase().includes(s)));
  const groups = FAMILIES.map((f, k) => ({ f, items: shown.filter((c) => c.fam === k).slice(0, s ? 50 : 8) })).filter((g) => g.items.length);
  const label = chosen.size === 0 ? 'All categories' : chosen.size === 1 ? list.find((c) => chosen.has(c.i))?.name : `${chosen.size} categories`;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cn('flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] ring-1 transition', dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-ink-200 hover:ring-ink-300')}>
        <Store className="h-4 w-4 shrink-0 opacity-50" />
        <span className="flex-1 truncate font-semibold">{label}</span>
        <ChevronDown className={cn('h-4 w-4 opacity-50 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className={cn('absolute inset-x-0 top-11 z-40 max-h-[60vh] overflow-hidden rounded-xl shadow-2xl ring-1', dark ? 'bg-night-800 text-white ring-white/10' : 'bg-white text-slate-900 ring-ink-200')}>
          <div className="flex items-center gap-2 border-b p-2" style={{ borderColor: dark ? 'rgba(255,255,255,0.08)' : '#EDF1F7' }}>
            <Search className="ml-1 h-4 w-4 opacity-40" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories" aria-label="Search categories" className="min-w-0 flex-1 bg-transparent py-1 text-sm focus:outline-none" />
            {chosen.size > 0 && <button onClick={onClear} className="shrink-0 px-1 text-xs font-semibold text-brand-600 hover:underline">Clear</button>}
          </div>
          <div className="max-h-[calc(60vh-48px)] overflow-y-auto py-1">
            {groups.map(({ f, items }) => (
              <div key={f.key} className="py-1">
                <p className="flex items-center gap-1.5 px-3 pb-1 text-[10px] font-bold uppercase tracking-wider opacity-50"><span className="h-2 w-2 rounded-full" style={{ background: f.color }} /> {f.label}</p>
                {items.map((c) => (
                  <label key={c.i} className={cn('flex cursor-pointer items-center gap-2 px-3 py-1.5 text-[13px]', dark ? 'hover:bg-white/[0.06]' : 'hover:bg-brand-50')}>
                    <input type="checkbox" checked={chosen.has(c.i)} onChange={() => onToggle(c.i)} className="h-3.5 w-3.5 accent-[#3B6EF5]" />
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="tabular-nums text-xs opacity-50">{fmt(c.n)}</span>
                  </label>
                ))}
              </div>
            ))}
            {!groups.length && <p className="px-3 py-4 text-center text-sm opacity-60">No category matches</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** The matched part of a place name in bold. */
function Highlight({ text, q }) {
  const s = String(q || '').trim();
  const k = s ? String(text).toLowerCase().indexOf(s.toLowerCase()) : -1;
  if (k < 0) return text;
  return <>{text.slice(0, k)}<mark className="bg-transparent font-extrabold text-brand-600">{text.slice(k, k + s.length)}</mark>{text.slice(k + s.length)}</>;
}

/** Header chip: the credits, and "Get more". */
function CreditsChip({ credits, dark, onMore }) {
  return (
    <span className={cn('flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full py-1 pl-2 pr-1 text-xs font-bold ring-1', dark ? 'bg-white/5 ring-white/10' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
      <Coins className="h-3.5 w-3.5 text-amber-500" /> <span className="tabular-nums">{num(credits)}</span>
      <button onClick={onMore} className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-semibold', dark ? 'hover:bg-white/10' : 'text-brand-700 hover:bg-white')}>Get more</button>
    </span>
  );
}

/** Avatar menu: night map, account, free credits, FB Lead Finder, log out (log out is no longer next to the theme). */
function AccountMenu({ me, dark, onTheme, onEarn, onLogout, alignLeft }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const name = me?.user?.name || me?.user?.email || '';
  const item = cn('flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm', dark ? 'hover:bg-white/[0.06]' : 'hover:bg-ink-50');
  const pick = (fn) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="Account menu" className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#3B6EF5] to-[#6D5CF6] text-xs font-bold text-white">
        {name ? initials(name) : <User className="h-4 w-4" />}
      </button>
      {open && (
        <div role="menu" className={cn('absolute top-10 z-50 w-56', alignLeft ? 'left-0' : 'right-0', ' overflow-hidden rounded-xl py-1 shadow-2xl ring-1', dark ? 'bg-night-800 text-white ring-white/10' : 'bg-white text-slate-900 ring-ink-200')}>
          {name && <p className="truncate px-3 pb-1.5 pt-1 text-xs opacity-60">{name}</p>}
          <button role="menuitem" onClick={pick(onTheme)} className={item}>{dark ? <Sun className="h-4 w-4 opacity-60" /> : <Moon className="h-4 w-4 opacity-60" />} {dark ? 'Day map' : 'Night map'}</button>
          {onEarn && <button role="menuitem" onClick={pick(onEarn)} className={item}><Gift className="h-4 w-4 opacity-60" /> Get free credits</button>}
          <a role="menuitem" href={`${APP}/settings`} target="_blank" rel="noreferrer" className={item}><User className="h-4 w-4 opacity-60" /> Account</a>
          <a role="menuitem" href={`${APP}/login`} target="_blank" rel="noreferrer" className={item}><ExternalLink className="h-4 w-4 opacity-60" /> Open FB Lead Finder</a>
          <div className={cn('my-1 border-t', dark ? 'border-white/10' : 'border-ink-100')} />
          <button role="menuitem" onClick={pick(onLogout)} className={cn(item, 'text-rose-600')}><LogOut className="h-4 w-4" /> Log out</button>
        </div>
      )}
    </div>
  );
}

/** A 40px map control (white, 10px radius), stacked on the right. */
function CtrlBtn({ onClick, label, children, dark, single, on, className }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex h-10 w-10 items-center justify-center transition', single && 'rounded-[10px] shadow-lg ring-1', on ? 'bg-brand-600 text-white ring-brand-500' : dark ? 'bg-night-800 text-white ring-white/10 hover:bg-night-700' : 'bg-white text-[#14213D] ring-black/5 hover:bg-ink-50', className)}>
      {children}
    </button>
  );
}

/** "Why pitch them": each signal with its full advice (wraps), 4 at most until "+n more". */
function WhyPitch({ flags, dark }) {
  const [all, setAll] = useState(false);
  const on = SIGNALS.filter(([bit]) => flags & bit);
  const shown = all ? on : on.slice(0, 4);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] opacity-50">Why pitch them</p>
      <ul className="space-y-1.5">
        {shown.map(([bit, label, Icon, pitch]) => (
          <li key={bit} className={cn('flex gap-2.5 rounded-xl px-3 py-2.5', dark ? 'bg-white/[0.05]' : bit === 32 ? 'bg-amber-50' : 'bg-brand-50/70')}>
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', dark ? 'bg-white/10' : 'bg-white')}><Icon className={cn('h-4 w-4', bit === 32 ? 'text-amber-600' : 'text-brand-600')} /></span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-xs leading-snug opacity-70">{pitch}</span>
            </span>
          </li>
        ))}
      </ul>
      {on.length > 4 && !all && <button onClick={() => setAll(true)} className="mt-1.5 text-xs font-semibold text-brand-600 hover:underline">+{on.length - 4} more</button>}
    </div>
  );
}

/** One labelled row of tags ("Orders via", "Ad style", "Offers"). */
function TagRow({ label, items, dark }) {
  if (!items?.length) return null;
  return (
    <div className="flex items-start gap-2">
      <span className="w-[72px] shrink-0 pt-1 text-[11px] font-semibold opacity-50">{label}</span>
      <span className="flex flex-wrap gap-1.5">
        {items.map((x) => <span key={x} className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', dark ? 'bg-white/10' : 'bg-ink-100 text-ink-700')}>{x}</span>)}
      </span>
    </div>
  );
}
