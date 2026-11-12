// Postcodes for locate.js, learnt from the Page addresses themselves: every address that names both a postcode and an
// exact spot (a neighbourhood, landmark or road) says where that postcode is. The middle of those spots, per postcode,
// when there are enough of them and they agree. Writes JSON to stdout → server/src/geo/bd-postcodes.json.
//
// Run inside the app container (it has the database and the server code):
//   docker cp tools/geo/build-postcodes.mjs fb-leads:/app/server/build-postcodes.mjs
//   docker exec -w /app/server fb-leads node build-postcodes.mjs > server/src/geo/bd-postcodes.json
//   docker exec -u 0 fb-leads rm /app/server/build-postcodes.mjs
import { MongoClient } from 'mongodb';
import { accuracyOf, locate, postcodeIn } from './src/geo/locate.js';

const MIN = 5; // addresses that must agree
const MAX_SPREAD = 0.02; // degrees (~2 km): the typical distance from the middle

const c = await MongoClient.connect(process.env.MONGODB_URI);
const pages = await c.db().collection('pages').find({ address: { $nin: [null, ''] } }, { projection: { address: 1 } }).toArray();
await c.close();

const by = new Map();
for (const { address } of pages) {
  const code = postcodeIn(address);
  if (!code) continue;
  const g = locate(address);
  if (!g || g.post || accuracyOf(g) !== 0) continue;
  const list = by.get(code) || [];
  list.push(g);
  by.set(code, list);
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
const postcodes = {};
for (const [code, gs] of [...by].sort()) {
  if (gs.length < MIN) continue;
  const lat = median(gs.map((g) => g.lat));
  const lng = median(gs.map((g) => g.lng));
  const spread = median(gs.map((g) => Math.abs(g.lat - lat) + Math.abs(g.lng - lng)));
  if (spread > MAX_SPREAD) continue;
  postcodes[code] = [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4, gs.length, Math.round(spread * 1e4) / 1e4];
}
console.log(JSON.stringify({ source: 'Page addresses on the platform that name a postcode and an exact place (tools/geo/build-postcodes.mjs)', postcodes }, null, 0));
