// Where in Bangladesh is a Facebook Page? Reads the free-text address on the Page ("House 3, Road 7, Banani, Dhaka",
// "চন্দনাইশ, চট্টগ্রাম") and finds its division, district and — when named — its upazila / city area, offline, from
// the place list in bd-places.json (built from BBS / OCHA boundaries) and OpenStreetMap (bd-osm-*.json.gz).
// No geocoding service: nothing leaves the server.
//
// locate(address) → { div, dist, area, lat, lng, prec: 'place' | 'area' | 'district', k?, town?, road?, post? } or null
// when no Bangladesh place is named (or the address is in another country). 'place' = an OpenStreetMap neighbourhood,
// landmark, market, road or town named in the address (k: how specific, 1–5); otherwise the area's or district's own
// town (town: true) or its centre. Not the shop's door: the map spreads businesses around it, on land (land.js).
//
// How an address is read (each rule from real addresses that went wrong — test/geo-addresses.test.mjs):
//  • Facebook writes "<what the Page typed>, <city it picked>, Bangladesh". The typed part counts first: the picked
//    city is often just "Dhaka" ("sirajganj, Dhaka, Bangladesh" is in Sirajganj).
//  • Numbers count: "Mirpur 10", "Uttara sector 9", "Gulshan 1"; a postcode ("Dhaka-1207") when nothing finer is named.
//  • A name followed by "Road", "Hotel"… is a road or hotel ("Sonargaon Road" is in Dhaka, not Sonargaon); followed by
//    "Tower", "Plaza"… a building, used only if nothing else is named ("Noakhali Tower, Paltan").
//  • A city named ("Fulbaria, Dhaka-1000") keeps a same-named town in another division out (Fulbaria, Mymensingh).
//  • Spellings by sound: "Pallobi", "Basaboo", "Razarbag", "Tejgaoun" (English or Bangla, either way).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const GEO_VERSION = 3; // bump when the rules or the place lists change, to read every address again

const here = path.dirname(fileURLToPath(import.meta.url));
const P = JSON.parse(fs.readFileSync(path.join(here, 'bd-places.json'), 'utf8'));
export const DIVISIONS = P.divisions;
export const DISTRICTS = P.districts;
export const AREAS = P.areas;
const gz = (f) => (fs.existsSync(path.join(here, f)) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(here, f))).toString('utf8')) : null);

// ---------- reading text
const BN_DIGIT = '০১২৩৪৫৬৭৮৯';
/** lower case, Bangla digits as 0–9, "gonj" → "ganj" */
const prep = (s) =>
  String(s)
    .normalize('NFC')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => BN_DIGIT.indexOf(d))
    .replace(/gonj|gunj/g, 'ganj')
    .replace(/\buttarati\b/g, 'uttara') // Facebook's city list spells Uttara so
    .replace(/[’'`]/g, '');
// one spelling for words people shorten
const SAME = { rd: 'road', rode: 'road', rood: 'road', রোড: 'road', ave: 'avenue', sec: 'sector', সেক্টর: 'sector', sectore: 'sector' };
const NO = new Set(['no', 'nong', 'নং', 'number', 'nombor', 'nambar', 'nmbr']);

/** The words of a text: letters and numbers ("Mirpur-10" → mirpur 10, "12no sector" → sector 12). */
function tokens(s) {
  const t = prep(s)
    .replace(/([a-zঀ-৿])(\d)/g, '$1 $2')
    .replace(/(\d)([a-zঀ-৿])/g, '$1 $2')
    .replace(/[^a-z0-9ঀ-৿]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => SAME[w] || (/^\d+$/.test(w) ? String(Number(w)) : w));
  // "12 no sector" → "sector 12" (Uttara's sectors)
  for (let i = 0; i < t.length; i++) {
    if (!/^\d{1,2}$/.test(t[i])) continue;
    const j = NO.has(t[i + 1]) ? i + 2 : i + 1;
    if (t[j] === 'sector' && !/^\d/.test(t[j + 1] || '')) t.splice(i, j - i + 1, 'sector', t[i]);
  }
  // "section 10" beside "Mirpur" → "mirpur 10"
  if (t.includes('mirpur')) for (let i = 0; i < t.length - 1; i++) if (t[i] === 'section' && /^\d{1,2}$/.test(t[i + 1]) && t[i - 1] !== 'mirpur') t[i] = 'mirpur';
  return t;
}
const key = (s) => tokens(s).join(' ');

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
// after a name: it names a road or hotel, not the place ("Sonargaon Road", "Pan Pacific Sonargaon Hotel")
const ROADW = new Set('road sarak sharak sorok sarani sharani soroni shoroni swarani avenue lane street highway janapath janpath janopoth jonopoth janapoth jonopath bypass hotel সড়ক সরণি জনপদ'.split(' '));
// after a name: it names a building ("Noakhali Tower" in Paltan, Dhaka)
const BLDGW = new Set('tower plaza square complex mansion bhaban bhabon bhavan building center centre trade villa'.split(' '));
const LANDMARK = new Set(['landmark', 'mall', 'market']);
// the districts named after their division: "Dhaka" often means the division
const CAPITAL = new Set(['Dhaka', 'Chittagong', 'Khulna', 'Rajshahi', 'Rangpur', 'Sylhet', 'Barisal', 'Mymensingh']);

// ---------- districts, upazilas, city areas (bd-places.json): phrase index, first word → [{ w, kind, ref }]
const INDEX = new Map();
function add(name, kind, ref) {
  const w = tokens(name);
  if (!w.length) return;
  // "New Market" is also written "Newmarket"
  for (const f of w.length === 2 ? [w, [w.join('')]] : [w]) {
    const list = INDEX.get(f[0]) || [];
    list.push({ w: f, kind, ref });
    INDEX.set(f[0], list);
  }
}
const DIV_NAMES = new Set();
DISTRICTS.forEach((d, i) => [d.en, d.bn, ...d.alias].forEach((n) => add(n, 'dist', i)));
DIVISIONS.forEach((d) => [d.en, d.bn, ...d.alias].forEach((n) => DIV_NAMES.add(key(n))));
AREAS.forEach((a, i) => [a.en, a.bn, ...a.alias].forEach((n) => add(n, 'area', i)));
const DIST_NAME = new Set(DISTRICTS.flatMap((d) => [d.en, ...d.alias].map(key)));
const SAME_NAME = new Map(); // area name → how many areas share it
AREAS.forEach((a) => { const k = key(a.en); SAME_NAME.set(k, (SAME_NAME.get(k) || 0) + 1); });

// Bangla words often carry a case ending: "ঢাকার" (of Dhaka), "ঢাকায়" (in Dhaka)
const BN_END = /(ের|র|য়|তে|এ)$/;

/** Every district / area named in the words, in order. */
function findAll(t) {
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    let cands = INDEX.get(t[i]);
    if (!cands && /[ঀ-৿]/.test(t[i]) && BN_END.test(t[i])) cands = INDEX.get(t[i].replace(BN_END, ''));
    for (const c of cands || []) if (c.w.every((x, k) => k === 0 || t[i + k] === x)) hits.push({ ...c, at: i, len: c.w.length, name: c.w.join(' ') });
  }
  return hits;
}

const near = (a, b, deg) => Math.abs(a.lat - b.lat) < deg && Math.abs(a.lng - b.lng) < deg;
/** How far around an area its named spots can be: ~3 km in Dhaka / Chittagong city, ~20 km in an upazila. */
const reach = (i) => {
  const a = AREAS[i];
  const city = a && (a.hood || (['Dhaka', 'Chittagong'].includes(DISTRICTS[a.dist].en) && near(a, DISTRICTS[a.dist].en === 'Dhaka' ? { lat: 23.764, lng: 90.389 } : { lat: 22.334, lng: 91.834 }, 0.1)));
  return city ? 0.03 : 0.2;
};

// ---------- OpenStreetMap places (tools/geo/build-osm.py): neighbourhoods, landmarks, markets, malls, villages, towns
const OSM = gz('bd-osm-places.json.gz') || { places: [], postcodes: {} };
const dIdx = (en) => P.districts.findIndex((d) => d.en === en);
// places people write in addresses that OpenStreetMap has no point for (added by hand)
const EXTRA = [
  [['Siddheshwari', 'Siddeshwari', 'সিদ্ধেশ্বরী'], 'neighbourhood', 23.7445, 90.4103, 'Dhaka'],
  [['Niketon', 'Niketan', 'নিকেতন'], 'neighbourhood', 23.7747, 90.4108, 'Dhaka'],
  [['Hatirjheel', 'Hatir Jheel', 'হাতিরঝিল'], 'neighbourhood', 23.7556, 90.4045, 'Dhaka'],
  [['Banglabazar', 'Bangla Bazar', 'বাংলাবাজার'], 'neighbourhood', 23.7087, 90.4118, 'Dhaka'],
  [['Mirboxtula', 'Mirbox Tula', 'Mirboxtola', 'মীরবক্সটুলা'], 'neighbourhood', 24.8982, 91.8742, 'Sylhet'],
  // Dhaka's own Moulvi Bazar (the wholesale market in Chawkbazar), not the district
  [['Moulvi Bazar', 'Moulvibazar', 'Moulvibazar Market', 'মৌলভীবাজার'], 'market', 23.7183, 90.3985, 'Dhaka'],
  [['Hatirpool', 'Hatirpul', 'Hatir Pool', 'হাতিরপুল'], 'quarter', 23.7411, 90.391, 'Dhaka'],
  [['Bashundhara City', 'Bashundhara City Shopping Complex', 'বসুন্ধরা সিটি'], 'mall', 23.7509, 90.3906, 'Dhaka'],
  [['Eastern Plaza', 'ইস্টার্ন প্লাজা'], 'mall', 23.7404, 90.3897, 'Dhaka'],
  [['Malibag', 'Malibagh', 'মালিবাগ'], 'neighbourhood', 23.7473, 90.4128, 'Dhaka'],
  [['University of Dhaka', 'Dhaka University', 'ঢাকা বিশ্ববিদ্যালয়'], 'landmark', 23.7317, 90.3968, 'Dhaka'],
  [['Baitul Mukarram', 'Baitul Mokarram', 'বায়তুল মোকাররম'], 'landmark', 23.7297, 90.4128, 'Dhaka'],
];
export const PLACES = [
  ...OSM.places.map(([names, kind, lat, lng, dist]) => ({ names, kind, lat, lng, dist })),
  ...EXTRA.map(([names, kind, lat, lng, d]) => ({ names, kind, lat, lng, dist: dIdx(d) })),
];
// how specific: 1 a spot in a city … 5 a whole city; and how far its businesses spread (degrees)
const RANK = { neighbourhood: 1, city_block: 1, mall: 1, market: 1, landmark: 1, quarter: 1, suburb: 2, locality: 3, hamlet: 3, village: 3, town: 4, city: 5 };
export const SPREAD = [0, 0.004, 0.006, 0.006, 0.012, 0.02];
// words in every address: a place called only this is not a place ("Road", "Market", "North")
const GENERIC = new Set(
  ('road rd lane street st avenue house holding flat floor level block sector section plot market bazar bazaar mor more moor para ' +
    'tower plaza centre center city complex building shop shopping mall hospital clinic college school university madrasa station bus stand ' +
    'highway sadar upazila thana union ward village gram post office east west north south uttar dakshin purba paschim new old main bank ' +
    'mosque masjid mandir bridge ghat chowrasta chottor gate point area residential housing society colony nagar pur ganj hat haat ' +
    'bari bagan bag no number the and of bangladesh dhaka limited ltd super trade international').split(' '),
);
const OINDEX = new Map();
const OCOUNT = new Map(); // a name → how many places in Bangladesh have it
const TOWN = new Map(); // "dist:name" → the town of that name in that district (district and upazila towns)
const BY_NAME = new Map(); // "dist:name" → places of that name in that district
PLACES.forEach((p, i) => {
  for (const n of p.names) {
    const w = tokens(n);
    if (!w.length) continue;
    const k = w.join(' ');
    if (['town', 'city', 'village', 'suburb'].includes(p.kind)) {
      const tk = `${p.dist}:${k}`;
      const had = TOWN.get(tk);
      if (!had || RANK[p.kind] > RANK[had.kind]) TOWN.set(tk, p);
    }
    if (ROADW.has(w.at(-1)) && p.kind !== 'landmark') continue; // a "place" called "… Road" is the road
    // all common words: not a place — unless it is a landmark's full name ("University of Dhaka")
    const generic = w.every((x) => GENERIC.has(x) || DIST_NAME.has(x) || x.length < 3) && !(LANDMARK.has(p.kind) && w.length >= 3);
    // "Sector 4": a number in a generic name — only near the area the address names (Uttara, not Purbachal)
    const numbered = generic && w.some((x) => /^\d+$/.test(x)) && w.some((x) => x === 'sector' || x === 'section' || x === 'block');
    if (generic && !numbered) continue;
    if (LANDMARK.has(p.kind) && w.length < 2) continue; // a one-word shop name is too easy to find by chance
    BY_NAME.set(`${p.dist}:${k}`, [...(BY_NAME.get(`${p.dist}:${k}`) || []), p]);
    if (w.length === 1 && (w[0].length < 4 || WEAK.has(w[0]) || DIST_NAME.has(w[0]) || DIV_NAMES.has(w[0]))) continue;
    OCOUNT.set(k, (OCOUNT.get(k) || 0) + 1);
    // "Bijoy Nagar" and "Bijoynagar" are the same place: a two-word name is also found written as one word
    for (const f of w.length === 2 && !numbered ? [w, [w.join('')]] : [w]) {
      const list = OINDEX.get(f[0]) || [];
      list.push({ w: f, ref: i, key: k, numbered });
      OINDEX.set(f[0], list);
    }
  }
});
const ALL_NAMED = new Map(); // name → every place called that
for (const [k, ps] of BY_NAME) { const n = k.slice(k.indexOf(':') + 1); ALL_NAMED.set(n, [...(ALL_NAMED.get(n) || []), ...ps]); }
/** Only one place in Bangladesh has this name (or all of them stand at one spot). */
const oneSpot = (name) => { const ps = ALL_NAMED.get(name) || []; return ps.length > 0 && ps.every((p) => near(p, ps[0], 0.01)); };
/** Does the district have a place (not a village) called this? */
const osmHas = (dist, name) => (BY_NAME.get(`${dist}:${name}`) || []).some((p) => RANK[p.kind] <= 2 || p.kind === 'town');

/** OSM places named in the words. */
function osmHits(t) {
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    let cands = OINDEX.get(t[i]);
    if (!cands && /[ঀ-৿]/.test(t[i]) && BN_END.test(t[i])) cands = OINDEX.get(t[i].replace(BN_END, ''));
    for (const c of cands || []) if (c.w.every((x, k) => k === 0 || t[i + k] === x)) hits.push({ p: PLACES[c.ref], name: c.key, at: i, len: c.w.length, numbered: c.numbered });
    // written as two words, named as one ("Bijoy Nagar" → Bijoynagar)
    if (t[i + 1]) for (const c of OINDEX.get(t[i] + t[i + 1]) || []) if (c.w.length === 1) hits.push({ p: PLACES[c.ref], name: c.key, at: i, len: 2 });
  }
  return hits;
}

// ---------- spellings by sound: the consonants, English or Bangla ("Pallobi", "পল্লবী" and "Pallabi" → plb)
// consonant → sound (ড় ঢ় য় come as ড ঢ য + the nukta sign, handled in sound())
const BN = Object.fromEntries(
  'ক k খ k গ g ঘ g ঙ n চ c ছ c জ j ঝ j ঞ n ট t ঠ t ড d ঢ d ণ n ত t থ t দ d ধ d ন n প p ফ f ব b ভ b ম m য j র r ল l শ s ষ s স s হ h ৎ t ং n ঃ h'
    .split(' ')
    .reduce((a, x, i, all) => (i % 2 ? a : [...a, [x, all[i + 1]]]), []),
);
function sound(w) {
  let s = '';
  if (/[ঀ-৿]/.test(w)) {
    const c = [...w.normalize('NFC')];
    for (let i = 0; i < c.length; i++) {
      const ch = c[i];
      if (c[i + 1] === '়') { s += ch === 'য' ? '' : ch === 'ড' || ch === 'ঢ' ? 'r' : BN[ch] || ''; i++; continue; }
      if (c[i - 1] === '্' && (ch === 'য' || ch === 'ব')) continue; // য-ফলা, ব-ফলা: not sounded as a letter
      if (ch === 'গ' && c[i - 1] === '্' && c[i - 2] === 'ঙ') continue; // ঙ্গ → ng → n
      s += BN[ch] ?? '';
    }
  } else {
    s = w
      .replace(/chh|ch/g, 'C')
      .replace(/sh/g, 's')
      .replace(/kh/g, 'k')
      .replace(/gh/g, 'g')
      .replace(/th/g, 't')
      .replace(/dh/g, 'd')
      .replace(/ph/g, 'f')
      .replace(/bh|v/g, 'b')
      .replace(/jh|z/g, 'j')
      .replace(/ng/g, 'n')
      .replace(/x/g, 'ks')
      .replace(/[cq]/g, 'k')
      .replace(/C/g, 'c')
      .replace(/[aeiouyw0-9]/g, '');
  }
  return s.replace(/(.)\1+/g, '$1').replace(/h$/, '');
}
const NOT_PLACE = new Set(
  ('level lift floor shop house plot block opposite beside near behind tower plaza square complex mansion bhaban building center centre ' +
    'super supermarket market bazar office corporate address from lives studied https http www com gmail phone mobile call whatsapp ' +
    'bangladesh dhaka division limited company enterprise trade traders international fashion ground first second third fourth fifth ' +
    'holding flat gate goli gali school college hospital clinic jame mosjid masjid model town city main airport metro rail pillar station ' +
    'stand road avenue lane street sector section beside infront front side north south east west middle under bridge ' +
    'প্লট নং তলা বাসা বাড়ি দোকান সড়ক লেন মার্কেট বাজার বিল্ডিং টাওয়ার প্লাজা কমপ্লেক্স হাউস হাউজ হোল্ডিং ফ্ল্যাট ব্লক লিফট শপিং ' +
    'পাশে সামনে বিপরীতে সংলগ্ন ঢাকা বাংলাদেশ গ্রীন গ্রিন নিউ সুপার সিটি মোড় গলি রুম নম্বর নাম্বার').split(' '),
);
/** How different two spellings are (edits), after the usual swaps (v/bh, z/j, o/a, oo/u, ee/i); other script → far. */
function spell(a, b) {
  const f = (s) => tokens(s).join('').replace(/v/g, 'bh').replace(/z/g, 'j').replace(/oo/g, 'u').replace(/ee/g, 'i').replace(/o/g, 'a');
  const x = f(a);
  const y = f(b);
  if (/[ঀ-৿]/.test(x) !== /[ঀ-৿]/.test(y)) return 99;
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    row = next;
  }
  return row[y.length];
}
const SOUND = new Map(); // "dist:sound" → places (neighbourhoods and towns; never villages)
const addSound = (dist, names, o) => {
  for (const n of names) {
    const w = tokens(n);
    if (!w.length || w.length > 2 || w.some((x) => /\d/.test(x))) continue;
    const s = sound(w.join(''));
    if (s.length < 3) continue;
    const k = `${dist}:${s}`;
    const list = SOUND.get(k) || [];
    if (!list.includes(o)) list.push(o);
    SOUND.set(k, list);
  }
};
PLACES.forEach((p) => { if (['suburb', 'quarter', 'neighbourhood', 'city_block', 'town', 'city'].includes(p.kind)) addSound(p.dist, p.names, p); });
AREAS.forEach((a) => addSound(a.dist, [a.en, a.bn, ...a.alias], { kind: a.hood ? 'suburb' : 'town', lat: a.lat, lng: a.lng, dist: a.dist, names: [a.en] }));
const DIST_SOUND = new Map(); // sound → district (only sounds no other district shares)
DISTRICTS.forEach((d, i) => [d.en, d.bn, ...d.alias].forEach((n) => {
  const s = sound(tokens(n).join(''));
  if (s.length >= 3) DIST_SOUND.set(s, DIST_SOUND.has(s) && DIST_SOUND.get(s) !== i ? -1 : i);
}));

/** Words that sound like a neighbourhood or town of the district (or the area) already found. */
function soundHits(t, base) {
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    for (const [w, len] of [[t[i], 1], [t[i] + (t[i + 1] || ''), 2]]) {
      if (len === 2 && (!t[i + 1] || NOT_PLACE.has(t[i + 1]) || /\d/.test(t[i + 1]) || /[ঀ-৿]/.test(t[i]) !== /[ঀ-৿]/.test(t[i + 1]))) continue;
      if (NOT_PLACE.has(t[i]) || /\d/.test(t[i]) || w.length < 5 || DIST_NAME.has(t[i])) continue;
      const s = sound(w);
      // three sounds are enough only for a longer English word ("Vatara"); short words need four
      if (s.length < 3 || (s.length === 3 && (/[ঀ-৿]/.test(w) || w.length < 6))) continue;
      const cands = (SOUND.get(`${base.dist}:${s}`) || []).filter((p) => base.prec !== 'area' || near(p, base, reach(base.area)));
      if (!cands.length) continue;
      if (cands.every((p) => near(p, cands[0], 0.03))) { hits.push({ p: cands[0], name: w, at: i, len }); continue; }
      // several places sound alike (Vatara: Bhatara, Bhaturia, Baothar): the closest spelling, if clearly closest
      // (places at one spot count together: a city area listed twice beats a same-named village)
      const groups = [];
      for (const p of cands) {
        const d = Math.min(...p.names.map((n) => spell(w, n)));
        const g = groups.find((x) => near(x.p, p, 0.03));
        if (g) { g.n++; if (d < g.d) g.d = d; } else groups.push({ p, d, n: 1 });
      }
      groups.sort((a, b) => a.d - b.d || b.n - a.n);
      const [g0, g1] = groups;
      if (g0.d <= Math.max(2, w.length / 3) && (!g1 || g0.d < g1.d || g0.n > g1.n)) hits.push({ p: g0.p, name: w, at: i, len });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => RANK[a.p.kind] - RANK[b.p.kind] || b.len - a.len);
  return hits[0];
}

// ---------- named roads (tools/geo/build-osm.py): points along each, per district
const ROADS = (gz('bd-osm-roads.json.gz') || { roads: [] }).roads;
const RINDEX = new Map(); // first word → [{ w, ref }]
ROADS.forEach(([names], i) => {
  for (const n of names) {
    const w = tokens(n);
    // "Green Road", "Kazi Nazrul Islam Avenue" — never "Road 7" or "College Road"
    if (w.length < 2 || !w.some((x) => ROADW.has(x)) || !w.some((x) => !ROADW.has(x) && !GENERIC.has(x) && !DIST_NAME.has(x) && x.length >= 3 && !/^\d/.test(x))) continue;
    const list = RINDEX.get(w[0]) || [];
    list.push({ w, ref: i });
    RINDEX.set(w[0], list);
  }
});
const pointsOf = (r) => { const out = []; for (let k = 0; k < r[2].length; k += 2) out.push({ lat: r[2][k], lng: r[2][k + 1] }); return out; };

/** A named road of the district the address names: its point nearest the area found (or its middle). */
function roadOf(t, base) {
  let best = null;
  for (let i = 0; i < t.length; i++) {
    for (const c of RINDEX.get(t[i]) || []) {
      if (ROADS[c.ref][1] !== base.dist || !c.w.every((x, k) => k === 0 || t[i + k] === x)) continue;
      if (best && best.len >= c.w.length) continue;
      const pts = pointsOf(ROADS[c.ref]);
      const lats = pts.map((p) => p.lat).sort((a, b) => a - b);
      const lngs = pts.map((p) => p.lng).sort((a, b) => a - b);
      const mid = { lat: lats[lats.length >> 1], lng: lngs[lngs.length >> 1] };
      const from = base.prec === 'district' ? mid : base;
      const p = pts.reduce((a, b) => (Math.hypot(a.lat - from.lat, a.lng - from.lng) <= Math.hypot(b.lat - from.lat, b.lng - from.lng) ? a : b));
      // a long road with no area named is no better than the district; a road far from the area named is another road
      if (base.prec === 'district' ? lats.at(-1) - lats[0] > 0.08 || lngs.at(-1) - lngs[0] > 0.08 : !near(p, base, 0.03)) continue;
      best = { p, len: c.w.length };
    }
  }
  return best && { div: DISTRICTS[base.dist].div, dist: base.dist, area: base.area, lat: best.p.lat, lng: best.p.lng, prec: 'place', k: 2, road: true };
}

// ---------- postcodes ("Dhaka-1207"): OpenStreetMap's, and those read from Page addresses (bd-postcodes.json)
const POST = { ...Object.fromEntries(Object.entries(OSM.postcodes || {}).filter(([, v]) => v[2] >= 3 && v[3] <= 0.03)) };
if (fs.existsSync(path.join(here, 'bd-postcodes.json'))) Object.assign(POST, JSON.parse(fs.readFileSync(path.join(here, 'bd-postcodes.json'), 'utf8')).postcodes);
const POSTCODE = /(?:dhaka|ঢাকা|chittagong|chattogram|ctg|চট্টগ্রাম|khulna|sylhet|rajshahi|gazipur|narayanganj|savar|post\s*code|postcode|zip|bangladesh)\s*[-–:,.]?\s*([1-9]\d{3})\b|\b([1-9]\d{3})\s*,?\s*(?:dhaka|ঢাকা|bangladesh)/;
/** The postcode written in an address ("Dhaka-1207" → '1207'), or null. */
export function postcodeIn(address) {
  const m = prep(address || '').match(POSTCODE);
  return m ? m[1] || m[2] : null;
}
function postcodeOf(raw, base) {
  const m = raw.match(POSTCODE);
  const v = m && POST[m[1] || m[2]];
  if (!v || !near({ lat: v[0], lng: v[1] }, DISTRICTS[base.dist], 0.35)) return null;
  return { div: DISTRICTS[base.dist].div, dist: base.dist, area: null, lat: v[0], lng: v[1], prec: 'place', k: 4, post: true };
}

/** The most specific OSM place in the words that fits the district / area already found (or null). */
const TOWNISH = new Set(['town', 'city', 'suburb', 'quarter', 'neighbourhood']);
function refine(t, base, maxRank = 2) {
  let hits = osmHits(t).filter(({ p, name, at, len, numbered }) => {
    if (!base && maxRank > 2 && !TOWNISH.has(p.kind)) return false;
    if (ROADW.has(t[at + len]) && !LANDMARK.has(p.kind)) return false; // "Mirpur DOHS Road"
    if (numbered && !(base && (base.prec === 'district' || near(p, base, 0.04)))) return false; // "Sector 4": in the area or district named
    if (!base) return RANK[p.kind] <= maxRank && oneSpot(name) && name.length >= 6; // nothing else named: only a one-of-a-kind place
    if (p.dist !== base.dist) return false;
    if (base.prec === 'area') return near(p, base, reach(base.area));
    return true;
  });
  const solid = hits.filter((h) => !BLDGW.has(t[h.at + h.len]) || LANDMARK.has(h.p.kind)); // "Green City Square" is a building
  if (solid.length) hits = solid;
  if (!hits.length) return null;
  // one name, several far-apart places in the district (two villages called Rampur): can't tell which — skip that name
  const byName = new Map();
  for (const h of hits) byName.set(h.name, [...(byName.get(h.name) || []), h]);
  const ok = [...byName.values()].filter((g) => g.every((h) => near(h.p, g[0].p, 0.03))).map((g) => g[0]);
  // most specific; then the longer name ("Mirpur 2" over "Rupnagar"); then the one nearest the area named
  const off = (h) => (base?.prec === 'area' ? Math.hypot(h.p.lat - base.lat, h.p.lng - base.lng) : 0);
  ok.sort((a, b) => RANK[a.p.kind] - RANK[b.p.kind] || b.len - a.len || off(a) - off(b) || b.name.length - a.name.length);
  // a building's name ("Golden Plaza") is often used twice in a city: if it is far from a neighbourhood the address
  // also names, the neighbourhood is right
  if (ok[0]?.p.kind === 'landmark') {
    const hood = ok.find((h) => !LANDMARK.has(h.p.kind) && RANK[h.p.kind] <= 2);
    if (hood && !near(hood.p, ok[0].p, 0.015)) return hood;
  }
  return ok[0] || null;
}

/** The town a district or upazila is named after (Tangail town, Madhupur town) — where its businesses are. */
const townOf = (dist, name, around, deg) => {
  const p = TOWN.get(`${dist}:${key(name)}`);
  return p && (!around || near(p, around, deg)) ? p : null;
};

/** Facebook's "<typed address>, <picked city>, Bangladesh": the two parts. */
function splitFb(raw) {
  const segs = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (segs.length >= 3 && segs.at(-1).replace(/[^a-z]/g, '') === 'bangladesh') return { user: segs.slice(0, -2).join(', '), city: segs.at(-2) };
  return { user: raw, city: '' };
}

const asPlace = (r, base) => ({
  div: DISTRICTS[r.p.dist].div, dist: r.p.dist, area: base?.dist === r.p.dist ? base.area : null, lat: r.p.lat, lng: r.p.lng, prec: 'place', k: RANK[r.p.kind],
});

export function locate(address) {
  if (!address) return null;
  const raw = prep(address);
  if (OTHER_COUNTRY.test(raw) && !IN_BD.test(raw)) return null;
  const { user, city } = splitFb(raw);
  const tu = tokens(user);
  const tc = city ? tokens(city) : [];
  const cityBase = tc.length ? locateBase(tc) : null;
  let base = locateBase(tu, cityBase?.dist);
  if (!base) {
    // nothing from the bd-places list typed, but a one-of-a-kind town or neighbourhood is ("Banglobari, Purbachal")
    const r0 = refine(tu, null, 4);
    // (Facebook's city only gives way when it is the division's capital people pick by default: "Purbachal, Dhaka")
    const capital = cityBase && cityBase.prec === 'district' && ['Dhaka', 'Chittagong'].includes(DISTRICTS[cityBase.dist].en);
    if (r0 && (!cityBase || (capital && DISTRICTS[cityBase.dist].div === DISTRICTS[r0.p.dist].div))) base = districtBase(r0.p.dist);
  }
  const typedDists = findAll(tu).filter((h) => h.kind === 'dist').map((h) => h.ref);
  if (!base) base = cityBase;
  else if (cityBase && base.prec === 'district' && base.dist !== cityBase.dist && CAPITAL.has(DISTRICTS[base.dist].en) && DISTRICTS[base.dist].div === DISTRICTS[cityBase.dist].div) {
    // typed "Dhaka" (the division), Facebook's city Narayanganj: Narayanganj
    base = cityBase;
  } else if (cityBase && base.prec === 'district' && base.dist !== cityBase.dist && findAll(tu).some((h) => h.kind === 'area' && AREAS[h.ref].dist === cityBase.dist)) {
    // typed "Sherpur", Facebook's city Bogura: Bogura's Sherpur upazila, not Sherpur district
    const h = findAll(tu).find((x) => x.kind === 'area' && AREAS[x.ref].dist === cityBase.dist);
    const a = AREAS[h.ref];
    base = { div: DISTRICTS[a.dist].div, dist: a.dist, area: h.ref, lat: a.lat, lng: a.lng, prec: 'area', name: h.name };
  } else if (cityBase && base.prec === 'district' && cityBase.prec === 'area' && (cityBase.dist === base.dist || typedDists.includes(cityBase.dist))) {
    // typed "Dhaka", Facebook's city Mirpur: Mirpur
    base = cityBase;
  } else if (cityBase && base.prec === 'area' && base.dist !== cityBase.dist && !typedDists.length) {
    const other = DISTRICTS[base.dist].div !== DISTRICTS[cityBase.dist].div;
    const cb = cityBase.prec === 'district' ? cityBase : districtBase(cityBase.dist);
    if (
      // "Fulbaria Super Market" + Facebook's city Dhaka: Dhaka has a Fulbaria — that one
      osmHas(cityBase.dist, base.name) ||
      // a Dhaka neighbourhood's name on a Page in Rajshahi ("New Market, Rajshahi"): Rajshahi's own
      // a Dhaka / Chittagong city area's name on a Page in Rajshahi or Lakshmipur ("New Market", "Chak Bazar"): that town's own
      (other && (AREAS[base.area]?.hood || ['Dhaka', 'Chittagong'].includes(DISTRICTS[base.dist].en))) ||
      // a town people chose on purpose (not the division capital Facebook offers first), in another division
      (other && !CAPITAL.has(DISTRICTS[cityBase.dist].en)) ||
      // "Jagannathpur … Vatara" + Dhaka: Vatara is in Dhaka (a town far away in another division loses)
      (other && ((refine(tu, cb)?.p && RANK[refine(tu, cb).p.kind] <= 2) || soundHits(tu, cb)))
    ) base = cityBase;
  }
  // a misspelt district ("razbari", "jhenida")
  if (!base) {
    for (const w of tu) {
      const d = w.length >= 5 && !NOT_PLACE.has(w) ? DIST_SOUND.get(sound(w)) : undefined;
      if (d != null && d >= 0) { base = districtBase(d); break; }
    }
  }
  if (!base) {
    const r = refine(tu, null);
    return r ? asPlace(r, null) : null;
  }
  // the postcode's area, when only the district is named: anything found by sound or road must be near it
  const pc = base.prec === 'district' ? postcodeOf(raw, base) : null;
  const byPc = (x) => !pc || !x || near(x.p || x, pc, 0.04);
  let r = refine(tu, base) || (tc.length ? refine(tc, base) : null);
  if (!byPc(r)) r = null; // "Taltola, Dhaka 1207": the Taltola near 1207, not the one in Savar
  // the city area named ("Dakshinkhan, Uttara") beats another, bigger neighbourhood that is also named
  if (r && RANK[r.p.kind] === 2 && base.prec === 'area' && AREAS[base.area]?.hood && r.name !== base.name && !near(r.p, base, 0.01)) r = null;
  if (r && RANK[r.p.kind] <= 2) return asPlace(r, base);
  const s = soundHits(tu, base);
  if (s && byPc(s)) return asPlace(s, base);
  const road = roadOf(tu, base);
  if (road && byPc(road)) return road;
  // a postcode before a village of the same name somewhere in the district ("Taltola, Dhaka 1207")
  if (pc) return pc;
  if (r) return asPlace(r, base);
  // no exact spot: the area's or district's own town instead of the middle of its map shape
  const { name, ...b } = base;
  const town = b.prec === 'area' ? townOf(b.dist, AREAS[b.area].en, b, 0.2) : townOf(b.dist, DISTRICTS[b.dist].en, b, 0.5);
  return town ? { ...b, lat: town.lat, lng: town.lng, town: true } : b;
}

/** How far the businesses of one place spread on the map (degrees; 0.01 ≈ 1.1 km). */
export function spreadOf(g) {
  if (g.prec === 'place') return SPREAD[g.k] || 0.006;
  if (g.prec === 'area') return AREAS[g.area]?.hood ? 0.008 : g.town ? 0.02 : 0.03;
  return g.town ? 0.03 : 0.07;
}

/** How exact a location is: 0 a spot in a city (neighbourhood, landmark, road), 1 an area or town, 2 only the district. */
export function accuracyOf(g) {
  if (g.prec === 'place') return g.k <= 2 ? 0 : 1;
  return g.prec === 'area' ? 1 : 2;
}

const districtBase = (d) => ({ div: DISTRICTS[d].div, dist: d, area: null, lat: DISTRICTS[d].lat, lng: DISTRICTS[d].lng, prec: 'district' });

function locateBase(t, cityDist = null) {
  let hits = findAll(t);
  // a name followed by "Road", "Hotel"… is the road or hotel, not the place — except a city neighbourhood's own
  // lane ("Purana Paltan Lane", "Azimpur Road"), which is in it
  hits = hits.filter((h) => !ROADW.has(t[h.at + h.len]) || (h.kind === 'area' && AREAS[h.ref].hood && !WEAK.has(h.name) && t[h.at + h.len] !== 'hotel'));
  // words inside a landmark's name ("Bashundhara City" is a mall in Panthapath, not Bashundhara R/A)
  const lm = osmHits(t).filter((h) => LANDMARK.has(h.p.kind) && h.len >= 2 && OCOUNT.get(h.name) === 1);
  hits = hits.filter((h) => !lm.some((s) => h.at >= s.at && h.at + h.len <= s.at + s.len && s.len > h.len && h.kind === 'area' && AREAS[h.ref].dist === s.p.dist));
  // followed by "Tower", "Plaza"…: a building's name ("Noakhali Tower") — only if nothing else is named
  const solid = hits.filter((h) => !BLDGW.has(t[h.at + h.len]));
  if (solid.length) hits = solid;
  if (!hits.length) return null;

  // districts named, in order; a division-capital name ("Dhaka", "Chittagong") gives way to another district of
  // that division ("Keraniganj… Narayanganj, Dhaka" → Narayanganj)
  const dHits = hits.filter((h) => h.kind === 'dist');
  let named = [...new Set(dHits.map((h) => h.ref))];
  // "Moulvi Bazar … Dhaka": the market in Dhaka, not the district
  named = named.filter((i) => !named.some((j) => j !== i && dHits.some((h) => h.ref === i && osmHas(j, h.name))));
  const isDivName = (i) => DIV_NAMES.has(key(DISTRICTS[i].en)) || DISTRICTS[i].alias.some((a) => DIV_NAMES.has(key(a)));
  const specific = named.filter((i) => !(isDivName(i) && named.some((j) => j !== i && DISTRICTS[j].div === DISTRICTS[i].div && !isDivName(j))));

  // areas: accepted when their district is named, or when the name is distinctive on its own
  const aHits = hits.filter((h) => h.kind === 'area');
  let area = null;
  let areaName = null;
  for (const h of aHits) {
    const a = AREAS[h.ref];
    if (named.includes(a.dist) || a.dist === cityDist) { area = h.ref; areaName = h.name; break; }
  }
  if (area == null && !named.some((i) => !['Dhaka', 'Chittagong'].includes(DISTRICTS[i].en))) {
    // no other district named: a neighbourhood of Dhaka / Chittagong, or a distinctive upazila name
    for (const h of aHits) {
      const a = AREAS[h.ref];
      // a city named keeps out a town of another division ("Fulbaria, Dhaka-1000" is not in Mymensingh)
      if (named.length && !named.some((i) => DISTRICTS[i].div === DISTRICTS[a.dist].div)) continue;
      // …and a town of its own division when the city has a place of that name
      if (named.some((i) => i !== a.dist && osmHas(i, h.name))) continue;
      const shared = SAME_NAME.get(key(a.en)) > 1;
      const en = key(a.en);
      const distinctive = h.name.length >= 5 && !WEAK.has(h.name) && !WEAK.has(en) && !DIST_NAME.has(h.name) && !DIST_NAME.has(en) && !shared;
      if (a.hood || distinctive) { area = h.ref; areaName = h.name; break; }
    }
  }
  if (area != null) {
    const a = AREAS[area];
    return { div: DISTRICTS[a.dist].div, dist: a.dist, area, lat: a.lat, lng: a.lng, prec: 'area', name: areaName };
  }
  const d = (specific.length ? specific : named)[0];
  if (d == null) return null;
  return districtBase(d);
}

/** The geo object saved on a lead (small: ids, not names). */
export function geoOf(address) {
  const g = locate(address);
  return g ? { ...g, v: GEO_VERSION } : { v: GEO_VERSION, none: true };
}
