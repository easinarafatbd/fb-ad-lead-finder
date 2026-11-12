// Land or water? A grid of Bangladesh (~55 m cells) built from OpenStreetMap by tools/geo/build-osm.py:
// 1 = land inside Bangladesh, 0 = river, lake, sea or another country. Businesses are only ever placed on land.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bd-land.bin.gz');
let G = null;
function grid() {
  if (G) return G;
  const buf = zlib.gunzipSync(fs.readFileSync(file));
  if (buf.toString('latin1', 0, 4) !== 'LND1') throw new Error('bd-land.bin.gz: unknown format');
  const lon0 = buf.readDoubleLE(4);
  const lat0 = buf.readDoubleLE(12);
  const step = buf.readDoubleLE(20);
  const w = buf.readInt32LE(28);
  const h = buf.readInt32LE(32);
  G = { lon0, lat0, step, w, h, row: Math.ceil(w / 8), bits: buf.subarray(36) };
  return G;
}

const cell = (g, x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && (g.bits[y * g.row + (x >> 3)] >> (7 - (x & 7))) & 1;

/** Is this point on land in Bangladesh? */
export function onLand(lng, lat) {
  const g = grid();
  return !!cell(g, Math.floor((lng - g.lon0) / g.step), Math.floor((g.lat0 - lat) / g.step));
}

/** The nearest land to a point (searching up to ~`maxKm` around it), or null. */
export function nearestLand(lng, lat, maxKm = 15) {
  const g = grid();
  const x0 = Math.floor((lng - g.lon0) / g.step);
  const y0 = Math.floor((g.lat0 - lat) / g.step);
  if (cell(g, x0, y0)) return [lng, lat];
  const max = Math.ceil(maxKm / (g.step * 111));
  for (let r = 1; r <= max; r++) {
    let best = null;
    let bd = Infinity;
    // the ring at distance r (square), the closest land cell on it
    for (let k = -r; k <= r; k++) {
      for (const [x, y] of [[x0 + k, y0 - r], [x0 + k, y0 + r], [x0 - r, y0 + k], [x0 + r, y0 + k]]) {
        if (!cell(g, x, y)) continue;
        const d = (x - x0) ** 2 + (y - y0) ** 2;
        if (d < bd) [bd, best] = [d, [x, y]];
      }
    }
    if (best) return [g.lon0 + (best[0] + 0.5) * g.step, g.lat0 - (best[1] + 0.5) * g.step];
  }
  return null;
}

/** On land with land all around (~55 m from any water): a dot here never touches a river bank, even rounded. */
function inland(lng, lat) {
  const g = grid();
  const x = Math.floor((lng - g.lon0) / g.step);
  const y = Math.floor((g.lat0 - lat) / g.step);
  return !!(cell(g, x, y) && cell(g, x - 1, y) && cell(g, x + 1, y) && cell(g, x, y - 1) && cell(g, x, y + 1));
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const hash = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};

/**
 * A business's spot: near the place its address names (`lng`, `lat`), spread within `radius` degrees so that many
 * businesses of one area don't sit on one dot, the same spot every time (from its Page id), and always on land.
 */
export function placeOnLand(id, lng, lat, radius) {
  const base = nearestLand(lng, lat) || [lng, lat];
  for (let k = 0; k < 24; k++) {
    const h = hash(`${id}:${k}`);
    const a = ((h % 3600) / 3600) * 2 * Math.PI;
    // later tries stay closer to the centre (a narrow neighbourhood between rivers still finds land)
    const r = Math.sqrt(((h >>> 12) % 1000 + 1) / 1001) * radius * (k < 12 ? 1 : 0.5);
    // checked as the map stores it (4 decimals, ~11 m), so rounding can't push a dot into the water
    const p = [r4(base[0] + Math.cos(a) * r), r4(base[1] + Math.sin(a) * r * 0.92)];
    if (inland(p[0], p[1])) return p;
  }
  // a narrow strip of land: the nearest land to the place, rounded the same way
  const near = nearestLand(base[0], base[1], 30) || base;
  for (const p of [[r4(near[0]), r4(near[1])], [r4(near[0] + 0.0001), r4(near[1])], [r4(near[0]), r4(near[1] + 0.0001)]]) if (onLand(p[0], p[1])) return p;
  return near;
}
