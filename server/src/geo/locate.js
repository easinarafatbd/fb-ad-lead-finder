// Where in Bangladesh is a Facebook Page? Reads the free-text address on the Page ("House 3, Road 7, Banani, Dhaka",
// "চন্দনাইশ, চট্টগ্রাম") and finds its division, district and — when named — its upazila / city area, offline, from
// the place list in bd-places.json (built from BBS / OCHA boundaries). No geocoding service: nothing leaves the server.
//
// locate(address) → { div, dist, area, lat, lng, prec: 'area' | 'district' } or null when no Bangladesh place is named
// (or the address is in another country). lat/lng is the centre of the area or district, not the shop's door.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GEO_VERSION = 1; // bump when the rules or the place list change, to read every address again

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

export function locate(address) {
  if (!address) return null;
  const raw = String(address).toLowerCase();
  const hits = findAll(raw);
  if (!hits.length) return null;
  if (OTHER_COUNTRY.test(raw) && !IN_BD.test(raw)) return null;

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
