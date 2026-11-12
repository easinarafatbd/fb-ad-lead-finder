// Where in Bangladesh is a Facebook Page? Reads the free-text address on the Page ("House 3, Road 7, Banani, Dhaka",
// "চন্দনাইশ, চট্টগ্রাম") and finds its division, district and — when named — its upazila / city area, offline, from
// the place list in bd-places.json (built from BBS / OCHA boundaries). No geocoding service: nothing leaves the server.
//
// locate(address) → { div, dist, area, lat, lng, prec: 'place' | 'area' | 'district', k?, town? } or null when no
// Bangladesh place is named (or the address is in another country). 'place' = an OpenStreetMap neighbourhood, market,
// mall, village or town named in the address (k: how specific, 1–5); otherwise the area's or district's own town
// (town: true) or its centre. Not the shop's door: the map spreads businesses around it, on land (land.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import zlib from 'node:zlib';

export const GEO_VERSION = 2; // bump when the rules or the place list change, to read every address again

const P = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'bd-places.json'), 'utf8'));
export const DIVISIONS = P.divisions;
export const DISTRICTS = P.districts;
export const AREAS = P.areas;

// lower-case, "gonj" → "ganj", everything that is not a letter → space
const norm = (s) =>
  ` ${String(s)
    .normalize('NFC')
    .toLowerCase()
    .replace(/gonj/g, 'ganj')
    .replace(/[’'`]/g, '')
    .replace(/[^a-zঀ-৿]+/g, ' ')
    .trim()} `;
const tokens = (s) => norm(s).trim().split(' ').filter(Boolean);

// Short or common names that also mean something else ("tala" = floor, "bandar" = port, "kotwali" = police station
// in every town). An area with one of these names only counts when its district is named too.
const WEAK = new Set(
  ('tala bandar kotwali sadar lama ramu madan kalai bagha bhanga juri sulla derai itna boda bera paba manda nakla kalia titas homna bamna ' +
    'lakhai daulatpur companiganj kaliganj nawabganj sreepur durgapur cantonment port airport new market oxygen gec rajpara khoksa ' +
    'mohanpur fulbari phulbari phulpur islampur sherpur faridpur mirpur kishoreganj pirganj shibganj kachua lohagara kawkhali hakimpur ' +
    'ramgarh chandpur rajapur rajnagar shibpur palash meghna dumki dohar ghior bhola raninagar sapahar patharghata kendua barura').split(' '),
);
const OTHER_COUNTRY = /\b(india|kolkata|calcutta|west bengal|assam|tripura|meghalaya|pakistan|nepal|myanmar|malaysia|dubai|saudi|united arab|usa|united states|canada|australia|london|united kingdom)\b/;
const IN_BD = /\b(bangladesh|bd)\b|বাংলাদেশ/;

// phrase index: first token → [{ words, kind, ref }]
const INDEX = new Map();
function add(name, kind, ref) {
  const w = tokens(name);
  if (!w.length) return;
  const list = INDEX.get(w[0]) || [];
  list.push({ w, kind, ref });
  INDEX.set(w[0], list);
}
const DIV_NAMES = new Set();
DISTRICTS.forEach((d, i) => [d.en, d.bn, ...d.alias].forEach((n) => add(n, 'dist', i)));
DIVISIONS.forEach((d) => [d.en, d.bn, ...d.alias].forEach((n) => DIV_NAMES.add(norm(n).trim())));
AREAS.forEach((a, i) => [a.en, a.bn, ...a.alias].forEach((n) => add(n, 'area', i)));
const DIST_NAME = new Set(DISTRICTS.flatMap((d) => [d.en, ...d.alias].map((n) => norm(n).trim())));
const SAME_NAME = new Map(); // area name → how many areas share it
AREAS.forEach((a) => { const k = norm(a.en).trim(); SAME_NAME.set(k, (SAME_NAME.get(k) || 0) + 1); });

// Bangla words often carry a case ending: "ঢাকার" (of Dhaka), "ঢাকায়" (in Dhaka)
const BN_END = /(ের|র|য়|তে|এ)$/;

/** Every place named in the text, in order. */
function findAll(text) {
  const t = tokens(text);
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    let cands = INDEX.get(t[i]);
    let bnStem = null;
    if (!cands && /[ঀ-৿]/.test(t[i]) && BN_END.test(t[i])) {
      bnStem = t[i].replace(BN_END, '');
      cands = INDEX.get(bnStem);
    }
    if (!cands) continue;
    for (const c of cands) {
      if (c.w.length === 1 || c.w.every((x, k) => (k === 0 ? true : t[i + k] === x))) hits.push({ ...c, at: i, name: c.w.join(' ') });
    }
  }
  return hits;
}

const point = (o, prec, div, dist, area) => ({ div, dist, area, lat: o.lat, lng: o.lng, prec });

// ---------- OpenStreetMap places (tools/geo/build-osm.py): neighbourhoods, markets, malls, villages, towns
// They make a point precise ("Bijoy Nagar, Dhaka" → Bijoy Nagar, not the middle of Dhaka district), but only inside the
// district the address names, so a common village name can't move a business across the country.
const OSM = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'bd-osm-places.json.gz'))).toString('utf8'));
const dIdx = (en) => P.districts.findIndex((d) => d.en === en);
// neighbourhoods people write in addresses that OpenStreetMap has no place point for (added by hand)
const EXTRA = [
  [['Siddheshwari', 'Siddeshwari', 'সিদ্ধেশ্বরী'], 'neighbourhood', 23.7445, 90.4103, 'Dhaka'],
  [['Niketon', 'Niketan', 'নিকেতন'], 'neighbourhood', 23.7747, 90.4108, 'Dhaka'],
  [['Hatirjheel', 'Hatir Jheel', 'হাতিরঝিল'], 'neighbourhood', 23.7556, 90.4045, 'Dhaka'],
  [['Banglabazar', 'Bangla Bazar', 'বাংলাবাজার'], 'neighbourhood', 23.7087, 90.4118, 'Dhaka'],
  [['Mirboxtula', 'Mirbox Tula', 'Mirboxtola', 'মীরবক্সটুলা'], 'neighbourhood', 24.8982, 91.8742, 'Sylhet'],
];
export const PLACES = [
  ...OSM.places.map(([names, kind, lat, lng, dist]) => ({ names, kind, lat, lng, dist })),
  ...EXTRA.map(([names, kind, lat, lng, d]) => ({ names, kind, lat, lng, dist: dIdx(d) })),
];
// how specific: 1 a spot in a city … 5 a whole city; and how far its businesses spread (degrees)
const RANK = { neighbourhood: 1, city_block: 1, mall: 1, market: 1, quarter: 2, suburb: 2, locality: 3, hamlet: 3, village: 3, town: 4, city: 5 };
export const SPREAD = [0, 0.004, 0.006, 0.006, 0.012, 0.02];
// words in every address: a place called only this is not a place ("Road", "Market", "North")
const GENERIC = new Set(
  ('road rd lane street st avenue house holding flat floor level block sector section plot market bazar bazaar mor more moor para ' +
    'tower plaza centre center city complex building shop shopping mall hospital clinic college school university madrasa station bus stand ' +
    'highway sadar upazila thana union ward village gram post office east west north south uttar dakshin purba paschim new old main bank ' +
    'mosque masjid mandir bridge ghat chowrasta chottor gate point area residential housing society colony nagar pur ganj hat haat ' +
    'bari bari bagan bag road no number the and of').split(' '),
);
const OINDEX = new Map();
const OCOUNT = new Map(); // a name → how many places in Bangladesh have it
const TOWN = new Map(); // "dist:name" → the town of that name in that district (district and upazila towns)
PLACES.forEach((p, i) => {
  for (const n of p.names) {
    const w = tokens(n);
    if (!w.length || w.every((x) => GENERIC.has(x) || x.length < 3)) continue;
    const key = w.join(' ');
    if (['town', 'city', 'village', 'suburb'].includes(p.kind)) {
      const k = `${p.dist}:${key}`;
      const had = TOWN.get(k);
      if (!had || RANK[p.kind] > RANK[had.kind]) TOWN.set(k, p);
    }
    if (w.length === 1 && (w[0].length < 4 || WEAK.has(w[0]) || DIST_NAME.has(w[0]) || DIV_NAMES.has(w[0]))) continue;
    OCOUNT.set(key, (OCOUNT.get(key) || 0) + 1);
    // "Bijoy Nagar" and "Bijoynagar" are the same place: a two-word name is also found written as one word
    const forms = w.length === 2 ? [w, [w.join('')]] : [w];
    for (const f of forms) {
      const list = OINDEX.get(f[0]) || [];
      list.push({ w: f, ref: i, key });
      OINDEX.set(f[0], list);
    }
  }
});
const near = (a, b, deg) => Math.abs(a.lat - b.lat) < deg && Math.abs(a.lng - b.lng) < deg;

/** OSM places named in the text, longest names first. */
function osmHits(t) {
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    let cands = OINDEX.get(t[i]);
    if (!cands && /[ঀ-৿]/.test(t[i]) && BN_END.test(t[i])) cands = OINDEX.get(t[i].replace(BN_END, ''));
    for (const c of cands || []) if (c.w.every((x, k) => k === 0 || t[i + k] === x)) hits.push({ p: PLACES[c.ref], name: c.key, at: i });
    // written as two words, named as one ("Bijoy Nagar" → Bijoynagar)
    if (t[i + 1]) for (const c of OINDEX.get(t[i] + t[i + 1]) || []) if (c.w.length === 1) hits.push({ p: PLACES[c.ref], name: c.key, at: i });
  }
  return hits;
}

/** The most specific OSM place in the address that fits the district / upazila already found (or null). */
function refine(t, base) {
  const hits = osmHits(t).filter(({ p, name }) => {
    if (!base) return RANK[p.kind] <= 2 && OCOUNT.get(name) === 1 && name.length >= 6; // nothing else named: only a one-of-a-kind city spot
    if (p.dist !== base.dist) return false;
    if (base.prec === 'area') return near(p, base, 0.2); // ~20 km around the upazila / city area
    return true;
  });
  if (!hits.length) return null;
  // one name, several far-apart places in the district (two villages called Rampur): can't tell which — skip that name
  const byName = new Map();
  for (const h of hits) byName.set(h.name, [...(byName.get(h.name) || []), h]);
  const ok = [...byName.values()].filter((g) => g.every((h) => near(h.p, g[0].p, 0.03))).map((g) => g[0]);
  ok.sort((a, b) => RANK[a.p.kind] - RANK[b.p.kind] || b.name.split(' ').length - a.name.split(' ').length || b.name.length - a.name.length);
  return ok[0] || null;
}

/** The town a district or upazila is named after (Tangail town, Madhupur town) — where its businesses are. */
const townOf = (dist, name, around, deg) => {
  const p = TOWN.get(`${dist}:${tokens(name).join(' ')}`);
  return p && (!around || near(p, around, deg)) ? p : null;
};

export function locate(address) {
  if (!address) return null;
  const raw = String(address).toLowerCase();
  if (OTHER_COUNTRY.test(raw) && !IN_BD.test(raw)) return null;
  const base = locateBase(raw);
  const r = refine(tokens(raw), base);
  if (r) {
    return { div: DISTRICTS[r.p.dist].div, dist: r.p.dist, area: base?.dist === r.p.dist ? base.area : null, lat: r.p.lat, lng: r.p.lng, prec: 'place', k: RANK[r.p.kind] };
  }
  if (!base) return null;
  // no exact spot: the area's or district's own town instead of the middle of its map shape
  const town = base.prec === 'area' ? townOf(base.dist, AREAS[base.area].en, base, 0.2) : townOf(base.dist, DISTRICTS[base.dist].en, base, 0.5);
  return town ? { ...base, lat: town.lat, lng: town.lng, town: true } : base;
}

/** How far the businesses of one place spread on the map (degrees; 0.01 ≈ 1.1 km). */
export function spreadOf(g) {
  if (g.prec === 'place') return SPREAD[g.k] || 0.006;
  if (g.prec === 'area') return AREAS[g.area]?.hood ? 0.008 : g.town ? 0.02 : 0.03;
  return g.town ? 0.03 : 0.07;
}

function locateBase(raw) {
  const hits = findAll(raw);
  if (!hits.length) return null;

  // districts named, in order; a division-capital name ("Dhaka", "Chittagong") gives way to another district of
  // that division ("Keraniganj… Narayanganj, Dhaka" → Narayanganj)
  const dHits = hits.filter((h) => h.kind === 'dist');
  const named = [...new Set(dHits.map((h) => h.ref))];
  const isDivName = (i) => DIV_NAMES.has(norm(DISTRICTS[i].en).trim()) || DISTRICTS[i].alias.some((a) => DIV_NAMES.has(norm(a).trim()));
  const specific = named.filter((i) => !(isDivName(i) && named.some((j) => j !== i && DISTRICTS[j].div === DISTRICTS[i].div && !isDivName(j))));

  // areas: accepted when their district is named, or when the name is distinctive on its own
  const aHits = hits.filter((h) => h.kind === 'area');
  let area = null;
  for (const h of aHits) {
    const a = AREAS[h.ref];
    if (named.includes(a.dist)) { area = h.ref; break; }
  }
  if (area == null && !named.some((i) => !['Dhaka', 'Chittagong'].includes(DISTRICTS[i].en))) {
    // no other district named: a neighbourhood of Dhaka / Chittagong, or a distinctive upazila name
    for (const h of aHits) {
      const a = AREAS[h.ref];
      const shared = SAME_NAME.get(norm(a.en).trim()) > 1;
      const distinctive = h.name.length >= 5 && !WEAK.has(h.name) && !DIST_NAME.has(h.name) && !shared;
      if (a.hood || distinctive) { area = h.ref; break; }
    }
  }
  if (area != null) {
    const a = AREAS[area];
    return point(a, 'area', DISTRICTS[a.dist].div, a.dist, area);
  }
  const d = (specific.length ? specific : named)[0];
  if (d == null) return null;
  return point(DISTRICTS[d], 'district', DISTRICTS[d].div, d, null);
}

/** The geo object saved on a lead (small: ids, not names). */
export function geoOf(address) {
  const g = locate(address);
  return g ? { ...g, v: GEO_VERSION } : { v: GEO_VERSION, none: true };
}
