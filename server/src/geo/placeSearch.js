// "Search a place" on the map, like Google Maps: districts, upazilas / city areas (bd-places.json) and OpenStreetMap
// neighbourhoods, markets, malls, towns and villages (bd-osm-places.json.gz). English or Bangla, typos in spacing and
// case forgiven. Public: place names are public facts — business names are never in here.
import { AREAS, DISTRICTS, DIVISIONS, PLACES } from './locate.js';

const flat = (s) => String(s).normalize('NFC').toLowerCase().replace(/gonj/g, 'ganj').replace(/[’'`.,\-()]/g, ' ').replace(/\s+/g, ' ').trim();
const KIND = {
  division: ['Division', 8.6, 0],
  district: ['District', 10.2, 0],
  area: ['Upazila / area', 12.6, 1],
  hood: ['City area', 14.4, 1],
  city: ['City', 12, 1],
  town: ['Town', 13.4, 2],
  suburb: ['Area', 14, 3],
  quarter: ['Neighbourhood', 14.6, 3],
  neighbourhood: ['Neighbourhood', 15, 4],
  city_block: ['Block', 15.4, 5],
  mall: ['Shopping mall', 16, 3],
  market: ['Market', 15.6, 4],
  landmark: ['Landmark', 16.2, 5],
  locality: ['Place', 14.4, 6],
  village: ['Village', 14.2, 6],
  hamlet: ['Village', 14.6, 7],
};

let LIST = null;
function list() {
  if (LIST) return LIST;
  const out = [];
  const seen = new Set();
  const push = (names, kind, lat, lng, dist, ref = null) => {
    // one entry per name in a district: a town and its upazila (in English or Bangla) are listed once
    const keys = names.map((n) => `${flat(n)}|${dist}|${kind === 'district' ? 'd' : ''}`);
    if (keys.some((k) => seen.has(k))) return;
    keys.forEach((k) => seen.add(k));
    const [label, zoom, rank] = KIND[kind];
    const d = DISTRICTS[dist] || DISTRICTS[0];
    out.push({
      names: [...new Set(names.map(flat).filter(Boolean))],
      // the English name when there is one (the site is in English), else the local one
      name: names.find((n) => /^[\x20-\x7E]+$/.test(n)) || names[0],
      kind: label,
      sub: kind === 'division' ? 'Bangladesh' : kind === 'district' ? `${DIVISIONS[d.div].en} division` : d.en,
      lat, lng, zoom, rank, dist, ref,
    });
  };
  // ref: which division / district / area it is, so the map can put the pin where its businesses really are
  DIVISIONS.forEach((v, i) => push([`${v.en} division`, v.en, v.bn, ...(v.alias || [])], 'division', v.lat, v.lng, -1, { t: 'v', i }));
  DISTRICTS.forEach((d, i) => push([d.en, d.bn, ...d.alias], 'district', d.lat, d.lng, i, { t: 'd', i }));
  AREAS.forEach((a, i) => push([a.en, a.bn, ...a.alias], a.hood ? 'hood' : 'area', a.lat, a.lng, a.dist, { t: 'a', i }));
  for (const p of PLACES) if (KIND[p.kind]) push(p.names, p.kind, p.lat, p.lng, p.dist);
  LIST = out;
  return out;
}

/**
 * Up to `max` places for what was typed: whole-word starts first, then bigger places, then places in busier districts
 * (`weight(dist)` = how many businesses advertise there: "Mirpur" → Dhaka's Mirpur before Kushtia's).
 */
export function searchPlaces(q, max = 8, weight = () => 0) {
  const s = flat(q).slice(0, 60);
  if (s.length < 2) return [];
  const hits = [];
  for (const p of list()) {
    let score = 99;
    for (const n of p.names) {
      if (n === s) score = Math.min(score, 0);
      else if (n.startsWith(s)) score = Math.min(score, 1);
      else if (n.includes(` ${s}`)) score = Math.min(score, 2);
      else if (s.length >= 4 && n.includes(s)) score = Math.min(score, 3);
    }
    if (score < 99) hits.push({ p, score });
  }
  // a busy district lifts its places by up to 1.5 ranks (a Dhaka neighbourhood beside a far upazila of the same name)
  const lift = (p) => p.rank - Math.min(1.5, Math.log10(1 + weight(p.dist)) / 3);
  hits.sort((a, b) => a.score - b.score || lift(a.p) - lift(b.p) || a.p.name.length - b.p.name.length);
  return hits.slice(0, max).map(({ p }) => ({ name: p.name, kind: p.kind, sub: p.sub, lat: p.lat, lng: p.lng, zoom: p.zoom, ref: p.ref }));
}
