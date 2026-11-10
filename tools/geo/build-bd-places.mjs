// Builds the Bangladesh place list (for reading addresses) and the map shapes (for the admin map)
// from geoBoundaries (BBS / OCHA, CC BY 3.0 IGO) and nuhil/bangladesh-geocode (Bangla names).
import fs from 'node:fs';
const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const read = (f) => JSON.parse(fs.readFileSync(DIR + f, 'utf8'));
const [OUT_SERVER, OUT_WEB] = process.argv.slice(2);

const adm1 = read('ADM1.geojson').features;
const adm2 = read('ADM2.geojson').features;
const adm3 = read('ADM3.geojson').features;
const rows = (f) => { const d = read(f); const t = d.find?.((x) => x.type === 'table'); return t ? t.data : d; };
const nDist = rows('districts.json');
const nUpa = rows('upazilas.json');

// ---------- geometry helpers
const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
function centroid(g) {
  let A = 0, X = 0, Y = 0;
  for (const poly of rings(g)) {
    const r = poly[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      A += f; X += (r[j][0] + r[i][0]) * f; Y += (r[j][1] + r[i][1]) * f;
    }
  }
  return [X / (3 * A), Y / (3 * A)];
}
function inRing([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}
const inside = (p, g) => rings(g).some((poly) => inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h)));
function nearest(p, feats) {
  const hit = feats.find((f) => inside(p, f.geometry));
  if (hit) return hit;
  let best, bd = Infinity;
  for (const f of feats) { const c = f._c; const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2; if (d < bd) { bd = d; best = f; } }
  return best;
}
for (const f of [...adm1, ...adm2, ...adm3]) f._c = centroid(f.geometry);
const r4 = (n) => Math.round(n * 1e4) / 1e4;

// ---------- names
const key = (s) => String(s).toLowerCase().replace(/gonj/g, 'ganj').replace(/[^a-zঀ-৿]+/g, '');
const DIV_FIX = { Rajshani: 'Rajshahi' };
const DIV_BN = { Dhaka: 'ঢাকা', Chittagong: 'চট্টগ্রাম', Rajshahi: 'রাজশাহী', Khulna: 'খুলনা', Barisal: 'বরিশাল', Sylhet: 'সিলেট', Rangpur: 'রংপুর', Mymensingh: 'ময়মনসিংহ' };
const DIV_ALIAS = { Chittagong: ['Chattogram', 'Chattagram'], Barisal: ['Barishal'] };
// other spellings people write (geoBoundaries name → extra spellings)
const DIST_ALIAS = {
  Chittagong: ['Chattogram', 'Chattagram', 'Ctg'], Comilla: ['Cumilla', 'Kumilla'], Barisal: ['Barishal'], Bogra: ['Bogura'], Jessore: ['Jashore'],
  Brahamanbaria: ['Brahmanbaria', 'B Baria', 'Bbaria'], "Cox's Bazar": ['Coxs Bazar', 'Cox Bazar', 'Coxsbazar', 'Coxbazar'], Maulvibazar: ['Moulvibazar', 'Moulvi Bazar', 'Maulvi Bazar'],
  Nawabganj: ['Chapainawabganj', 'Chapai Nawabganj', 'Chapai', 'Chapainababganj'], Netrakona: ['Netrokona'], Jhalokati: ['Jhalakathi', 'Jhalokathi', 'Jhalakati'],
  Khagrachhari: ['Khagrachari'], Lakshmipur: ['Laxmipur', 'Lakhsmipur', 'Lakhipur'], Narsingdi: ['Narshingdi', 'Norsingdi'], Kishoreganj: ['Kishorganj'],
  Habiganj: ['Hobiganj'], Sirajganj: ['Shirajganj'], Panchagarh: ['Panchagar'], Thakurgaon: ['Thakurgoan'], Narayanganj: ['N Ganj', 'Narayangonj'],
  Gazipur: ['Gajipur'], Mymensingh: ['Mymenshing', 'Moymonsingh', 'Mymensing'], Natore: ['Nator'], Joypurhat: ['Jaipurhat'], Jhenaidah: ['Jhenidah', 'Jhinaidah', 'Jhenaida'],
  Shariatpur: ['Shariyatpur'], Tangail: ['Tangile'], Rangamati: ['Rangamati'], Netrokona: [], Patuakhali: [], Sylhet: [],
};
const nd = new Map(nDist.map((d) => [key(d.name), d]));
const ndAlias = (en) => [en, ...(DIST_ALIAS[en] || [])].map(key).map((k) => nd.get(k)).find(Boolean);

const divisions = adm1.map((f, i) => {
  const en = DIV_FIX[f.properties.shapeName] || f.properties.shapeName;
  return { id: i, en, bn: DIV_BN[en], alias: DIV_ALIAS[en] || [], lat: r4(f._c[1]), lng: r4(f._c[0]), f };
});
const districts = adm2.map((f, i) => {
  const en = f.properties.shapeName;
  const div = nearest(f._c, adm1);
  const n = ndAlias(en);
  if (!n) console.warn('no Bangla name for district', en);
  return { id: i, en, bn: n?.bn_name || '', alias: DIST_ALIAS[en] || [], div: adm1.indexOf(div), lat: r4(f._c[1]), lng: r4(f._c[0]), nid: n?.id, f };
});
const byNid = new Map(districts.map((d) => [d.nid, d]));

// upazilas / city thanas
const upaKey = (s) => key(String(s).replace(/\(.*?\)/g, '').replace(/\bsadar\b/i, '').replace(/\bupazila\b/i, ''));
let bnHits = 0;
const areas = adm3.map((f) => {
  const raw = f.properties.shapeName;
  const dist = districts[adm2.indexOf(nearest(f._c, adm2))];
  const en = raw.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const paren = (raw.match(/\((.*?)\)/) || [])[1];
  const n = nUpa.find((u) => byNid.get(u.district_id) === dist && upaKey(u.name) === upaKey(raw)) || nUpa.find((u) => byNid.get(u.district_id) === dist && paren && upaKey(u.name) === key(paren));
  if (n) bnHits++;
  const alias = [];
  if (paren && !/kotwali/i.test(paren)) alias.push(paren);
  if (/\s/.test(en) && !/sadar/i.test(en)) alias.push(en.replace(/\s+/g, ''));
  return { en, bn: n?.bn_name || '', alias, dist: dist.id, lat: r4(f._c[1]), lng: r4(f._c[0]) };
});
console.log('areas', areas.length, 'with Bangla', bnHits);

// city neighbourhoods people write that are not thana names: [name, district, lat, lng, aliases…]
const HOODS = [
  ['Banani', 'Dhaka', 23.7937, 90.4066], ['Gulshan', 'Dhaka', 23.7925, 90.4078], ['Baridhara', 'Dhaka', 23.7997, 90.4214], ['Niketan', 'Dhaka', 23.7745, 90.4111],
  ['Bashundhara', 'Dhaka', 23.8193, 90.4526, 'Bashundhara R/A', 'Basundhara'], ['Mohakhali', 'Dhaka', 23.7781, 90.4053], ['Farmgate', 'Dhaka', 23.7577, 90.3897, 'Farm Gate'],
  ['Panthapath', 'Dhaka', 23.7516, 90.3858], ['Kawran Bazar', 'Dhaka', 23.751, 90.393, 'Karwan Bazar', 'Kawranbazar'], ['Green Road', 'Dhaka', 23.7495, 90.3875],
  ['Elephant Road', 'Dhaka', 23.739, 90.386], ['Shantinagar', 'Dhaka', 23.7389, 90.4142], ['Malibagh', 'Dhaka', 23.7489, 90.418], ['Mogbazar', 'Dhaka', 23.7494, 90.4041, 'Moghbazar', 'Magbazar'],
  ['Eskaton', 'Dhaka', 23.7466, 90.3976], ['Banglamotor', 'Dhaka', 23.7465, 90.3943, 'Bangla Motor'], ['Segunbagicha', 'Dhaka', 23.7335, 90.4072], ['Topkhana', 'Dhaka', 23.7316, 90.4114],
  ['Purana Paltan', 'Dhaka', 23.7335, 90.412], ['Gulistan', 'Dhaka', 23.7244, 90.4125], ['Wari', 'Dhaka', 23.7176, 90.418], ['Old Dhaka', 'Dhaka', 23.7176, 90.4, 'Puran Dhaka', 'Puran Dhaka'], ['Chawkbazar', 'Dhaka', 23.7176, 90.3973],
  ['Bangshal', 'Dhaka', 23.7189, 90.4069], ['Islampur', 'Dhaka', 23.7096, 90.4078], ['Sadarghat', 'Dhaka', 23.7058, 90.4106], ['Lalmatia', 'Dhaka', 23.7553, 90.3685],
  ['Shyamoli', 'Dhaka', 23.7745, 90.3657], ['Kalyanpur', 'Dhaka', 23.7826, 90.36, 'Kallyanpur'], ['Agargaon', 'Dhaka', 23.7778, 90.3779], ['Kazipara', 'Dhaka', 23.7983, 90.3727],
  ['Shewrapara', 'Dhaka', 23.7914, 90.3755], ['Kafrul', 'Dhaka', 23.7898, 90.3887], ['Mirpur', 'Dhaka', 23.8223, 90.3654], ['Pallabi', 'Dhaka', 23.8256, 90.3647], ['Mirpur DOHS', 'Dhaka', 23.8364, 90.3697],
  ['Banasree', 'Dhaka', 23.7637, 90.4322, 'Banasree'], ['Aftabnagar', 'Dhaka', 23.7678, 90.4458], ['Rampura', 'Dhaka', 23.7613, 90.4206], ['Badda', 'Dhaka', 23.7806, 90.4267],
  ['Bashabo', 'Dhaka', 23.7404, 90.429, 'Basabo'], ['Khilgaon', 'Dhaka', 23.752, 90.43], ['Jatrabari', 'Dhaka', 23.7104, 90.4349], ['Demra', 'Dhaka', 23.7114, 90.4777],
  ['Dhanmondi', 'Dhaka', 23.7461, 90.3742], ['Mohammadpur', 'Dhaka', 23.7662, 90.3589], ['Uttara', 'Dhaka', 23.8759, 90.3795, 'Uttora'], ['Motijheel', 'Dhaka', 23.733, 90.4172],
  ['Tejgaon', 'Dhaka', 23.7639, 90.3958], ['Nikunja', 'Dhaka', 23.8328, 90.4174], ['Khilkhet', 'Dhaka', 23.8297, 90.4245], ['Cantonment', 'Dhaka', 23.8169, 90.4049],
  ['Airport', 'Dhaka', 23.8434, 90.4029], ['Dakshinkhan', 'Dhaka', 23.8584, 90.4307], ['Uttarkhan', 'Dhaka', 23.8771, 90.4425], ['Tongi', 'Gazipur', 23.8915, 90.4023],
  ['Ashulia', 'Dhaka', 23.9006, 90.3115], ['Savar', 'Dhaka', 23.8583, 90.2667], ['Keraniganj', 'Dhaka', 23.6983, 90.3446], ['Hazaribagh', 'Dhaka', 23.7353, 90.3628], ['Lalbagh', 'Dhaka', 23.7189, 90.3882],
  ['New Market', 'Dhaka', 23.7339, 90.3846], ['Nilkhet', 'Dhaka', 23.7325, 90.3863], ['Azimpur', 'Dhaka', 23.7275, 90.3853], ['Mohakhali DOHS', 'Dhaka', 23.7835, 90.3953],
  ['Agrabad', 'Chittagong', 22.3245, 91.8113], ['GEC', 'Chittagong', 22.359, 91.8217, 'GEC Circle'], ['Nasirabad', 'Chittagong', 22.366, 91.824], ['Muradpur', 'Chittagong', 22.3653, 91.8361],
  ['Halishahar', 'Chittagong', 22.3256, 91.776], ['Chawkbazar Ctg', 'Chittagong', 22.3569, 91.8377], ['Oxygen', 'Chittagong', 22.3918, 91.8215], ['Patenga', 'Chittagong', 22.2374, 91.7914],
  ['Zindabazar', 'Sylhet', 24.896, 91.871], ['Amberkhana', 'Sylhet', 24.9056, 91.8686], ['Chashara', 'Narayanganj', 23.6237, 90.4999], ['Fatullah', 'Narayanganj', 23.6448, 90.4747],
  ['Siddhirganj', 'Narayanganj', 23.6854, 90.5144], ['Boalia', 'Rajshahi', 24.3667, 88.6], ['Sonadanga', 'Khulna', 22.8188, 89.5384], ['Gollamari', 'Khulna', 22.8113, 89.532], ['Benapole', 'Jessore', 23.0424, 88.8986],
  ['Dohazari', 'Chittagong', 22.1575, 92.0598, 'Dohajari'], ['Kadirganj', 'Rajshahi', 24.3713, 88.6013], ['Mirpur 10', 'Dhaka', 23.8069, 90.3687], ['Bashundhara City', 'Dhaka', 23.7509, 90.3907],
];
const HOOD_BN = { Banani: 'বনানী', Gulshan: 'গুলশান', Mirpur: 'মিরপুর', Uttara: 'উত্তরা', Dhanmondi: 'ধানমন্ডি', Mohammadpur: 'মোহাম্মদপুর', Badda: 'বাড্ডা', Savar: 'সাভার', Ashulia: 'আশুলিয়া', Tongi: 'টঙ্গী', Keraniganj: 'কেরানীগঞ্জ', Jatrabari: 'যাত্রাবাড়ী', Motijheel: 'মতিঝিল', Bashundhara: 'বসুন্ধরা', Rampura: 'রামপুরা', Khilgaon: 'খিলগাঁও', Farmgate: 'ফার্মগেট', Mogbazar: 'মগবাজার', Malibagh: 'মালিবাগ', Agrabad: 'আগ্রাবাদ', Wari: 'ওয়ারী', Lalbagh: 'লালবাগ', Tejgaon: 'তেজগাঁও', Gulistan: 'গুলিস্তান', Shyamoli: 'শ্যামলী' };
const distByEn = new Map(districts.map((d) => [d.en, d]));
const hoods = HOODS.map(([en, d, lat, lng, ...alias]) => ({ en: en.replace(/ Ctg$/, ''), bn: HOOD_BN[en] || '', alias, dist: distByEn.get(d).id, lat, lng, hood: 1 }));
// a neighbourhood replaces the thana of the same name (better point), else it is added
const allAreas = areas.filter((a) => !hoods.some((h) => key(h.en) === key(a.en) && h.dist === a.dist)).concat(hoods);

const strip = ({ f, nid, ...rest }) => rest;
const places = {
  source: 'geoBoundaries (BBS / OCHA ROAP, CC BY 3.0 IGO) + nuhil/bangladesh-geocode; neighbourhood points added by hand',
  divisions: divisions.map(strip),
  districts: districts.map(strip),
  areas: allAreas,
};
fs.writeFileSync(OUT_SERVER, JSON.stringify(places));
console.log('places →', OUT_SERVER, fs.statSync(OUT_SERVER).size, 'bytes;', allAreas.length, 'areas');

// ---------- map shapes, coordinates rounded to ~100 m and tiny steps dropped
function slim(g) {
  const ring = (r) => {
    const out = [];
    for (const p of r) {
      const q = [Math.round(p[0] * 1e3) / 1e3, Math.round(p[1] * 1e3) / 1e3];
      const last = out[out.length - 1];
      if (!last || Math.abs(last[0] - q[0]) + Math.abs(last[1] - q[1]) >= 0.004) out.push(q);
    }
    if (out.length < 4) return null;
    out.push(out[0]);
    return out;
  };
  const polys = rings(g).map((poly) => poly.map(ring).filter(Boolean)).filter((p) => p.length);
  return { type: 'MultiPolygon', coordinates: polys };
}
const fc = (list, props) => ({ type: 'FeatureCollection', features: list.map((x) => ({ type: 'Feature', properties: props(x), geometry: slim(x.f.geometry) })) });
fs.mkdirSync(OUT_WEB, { recursive: true });
fs.writeFileSync(OUT_WEB + '/bd-districts.json', JSON.stringify(fc(districts, (d) => ({ id: d.id, en: d.en, bn: d.bn, div: d.div }))));
fs.writeFileSync(OUT_WEB + '/bd-divisions.json', JSON.stringify(fc(divisions, (d) => ({ id: d.id, en: d.en, bn: d.bn }))));
for (const f of ['bd-districts.json', 'bd-divisions.json']) console.log(f, fs.statSync(OUT_WEB + '/' + f).size, 'bytes');
