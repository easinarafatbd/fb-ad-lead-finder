// The shareable "Advertiser Card": a PNG made on the server from an SVG (resvg, our own bundled fonts), so it works as
// a Facebook / WhatsApp link preview and as a download. Three sizes: og (1200×630 link preview), square (1080×1080
// post) and story (1080×1920). It shows only what the business's own public ads show — never a contact.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = ['jakarta-600.ttf', 'jakarta-800.ttf', 'inter-500.ttf', 'inter-700.ttf'].map((f) => path.join(HERE, 'fonts', f));
const OUTLINE = JSON.parse(fs.readFileSync(path.join(HERE, 'bd-divisions.json'), 'utf8'));
export const SIZES = { og: [1200, 630], square: [1080, 1080], story: [1080, 1920] };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const fmt = (n) => new Intl.NumberFormat('en-US').format(n);
const month = (ym) => (ym ? new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');

/** Long names over two lines, never more. */
function lines(name, max) {
  const words = String(name).split(/\s+/);
  const out = [''];
  for (const w of words) {
    const cur = out[out.length - 1];
    if ((cur + ' ' + w).trim().length <= max) out[out.length - 1] = (cur + ' ' + w).trim();
    else if (out.length < 2) out.push(w);
    else {
      out[1] = `${out[1].slice(0, max - 1)}…`;
      break;
    }
  }
  return out.map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l));
}

/** Bangladesh's outline as an SVG path inside a box, and a function placing a point. */
function outline(x, y, w, h) {
  const W = 87.9, E = 92.8, S = 20.5, N = 26.75;
  const k = Math.min(w / (E - W), h / (N - S));
  const ox = x + (w - (E - W) * k) / 2;
  const oy = y + (h - (N - S) * k) / 2;
  const at = (lng, lat) => [ox + (lng - W) * k, oy + (N - lat) * k];
  let d = '';
  for (const f of OUTLINE.features) {
    for (const poly of f.geometry.coordinates) {
      for (const ring of poly) d += `M${ring.map(([a, b]) => at(a, b).map((v) => v.toFixed(1)).join(',')).join('L')}Z`;
    }
  }
  return { d, at };
}

function mapBlock(p, x, y, w, h) {
  const { d, at } = outline(x, y, w, h);
  const [px, py] = at(p.lng, p.lat);
  const label = esc(p.place.split(',')[0]);
  const lw = 28 + label.length * 11;
  const lx = Math.min(x + w - lw, Math.max(x, px + 18));
  return `
    <path d="${d}" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.55)" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="${px}" cy="${py}" r="46" fill="rgba(255,255,255,0.10)"/>
    <circle cx="${px}" cy="${py}" r="28" fill="rgba(255,255,255,0.22)"/>
    <circle cx="${px}" cy="${py}" r="11" fill="#FFFFFF"/>
    <circle cx="${px}" cy="${py}" r="5" fill="#1A56F0"/>
    <rect x="${lx}" y="${py - 62}" width="${lw}" height="34" rx="17" fill="#FFFFFF"/>
    <text x="${lx + lw / 2}" y="${py - 39}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="17" fill="#0F172A">${label}</text>`;
}

function background(W, H) {
  let stripes = '';
  for (let i = 0; i < W; i += 64) stripes += `<rect x="${i}" y="0" width="2" height="${H}" fill="rgba(255,255,255,0.06)"/>`;
  return `
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0E36C9"/><stop offset="0.55" stop-color="#1A56F0"/><stop offset="1" stop-color="#4F8BFF"/></linearGradient>
      <linearGradient id="badge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1A56F0"/><stop offset="1" stop-color="#3D7BFF"/></linearGradient>
      <radialGradient id="glow" cx="0.75" cy="0.2" r="0.7"><stop offset="0" stop-color="rgba(255,255,255,0.35)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    ${stripes}
    <rect width="${W}" height="${H}" fill="url(#glow)"/>`;
}

/** The white card: chip, name, category · place, three numbers, the badge. Returns its SVG. */
function infoCard(p, x, y, w, scale = 1) {
  const s = (n) => n * scale;
  const L = lines(p.name, Math.round(w / s(30)));
  const pad = s(44);
  let cy = y + pad;
  let out = '';
  // chip
  out += `<rect x="${x + pad}" y="${cy}" width="${s(318)}" height="${s(36)}" rx="${s(18)}" fill="#EEF4FF"/>
    <circle cx="${x + pad + s(20)}" cy="${cy + s(18)}" r="${s(5)}" fill="#1A56F0"/>
    <text x="${x + pad + s(34)}" y="${cy + s(24)}" font-family="Inter" font-weight="700" font-size="${s(14)}" letter-spacing="${s(1.4)}" fill="#1443C7">FEATURED ON BD LIVE AD MAP</text>`;
  cy += s(36) + s(30);
  // name
  for (const l of L) {
    cy += s(56);
    out += `<text x="${x + pad}" y="${cy}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${s(54)}" letter-spacing="${s(-1.4)}" fill="#0F172A">${esc(l)}</text>`;
    cy += s(8);
  }
  cy += s(34);
  out += `<text x="${x + pad}" y="${cy}" font-family="Inter" font-weight="500" font-size="${s(24)}" fill="#64748B">${esc(p.category)} · ${esc(p.place)}</text>`;
  cy += s(36);
  // three numbers
  const bw = (w - pad * 2 - s(24)) / 3;
  const stats = [
    [fmt(p.ads), p.active ? 'ads running' : 'ads'],
    [month(p.since), 'advertising since'],
    [`#${fmt(p.rankDistrict)}`, `in ${p.district}`],
  ];
  stats.forEach(([big, small], k) => {
    const bx = x + pad + k * (bw + s(12));
    out += `<rect x="${bx}" y="${cy}" width="${bw}" height="${s(104)}" rx="${s(20)}" fill="#F5F7FB" stroke="#E2E8F0"/>
      <text x="${bx + s(20)}" y="${cy + s(52)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${s(big.length > 6 ? 28 : 34)}" fill="#1A56F0">${esc(big)}</text>
      <text x="${bx + s(20)}" y="${cy + s(82)}" font-family="Inter" font-weight="500" font-size="${s(17)}" fill="#64748B">${esc(small)}</text>`;
  });
  cy += s(104) + s(26);
  // badge
  const badge = p.topPercent <= 25 ? `Top ${p.topPercent}% advertiser in Bangladesh` : `#${fmt(p.rankCategoryDistrict)} ${p.category} advertiser in ${p.district}`;
  const bwid = Math.min(w - pad * 2, s(36) + badge.length * s(12.2));
  out += `<rect x="${x + pad}" y="${cy}" width="${bwid}" height="${s(52)}" rx="${s(26)}" fill="url(#badge)"/>
    <text x="${x + pad + s(24)}" y="${cy + s(34)}" font-family="Inter" font-weight="700" font-size="${s(20)}" fill="#FFFFFF">${esc(badge)}</text>`;
  cy += s(52) + pad;
  return { svg: out, bottom: cy };
}

function brand(x, y, scale = 1, color = '#FFFFFF') {
  const s = (n) => n * scale;
  return `<rect x="${x}" y="${y}" width="${s(44)}" height="${s(44)}" rx="${s(12)}" fill="#FFFFFF"/>
    <path transform="translate(${x + s(11)} ${y + s(9)}) scale(${s(1.15)})" d="M10 0C4.5 0 0 4.3 0 9.6 0 16.8 10 26 10 26s10-9.2 10-16.4C20 4.3 15.5 0 10 0zm0 13.2a3.6 3.6 0 110-7.2 3.6 3.6 0 010 7.2z" fill="#1A56F0"/>
    <text x="${x + s(58)}" y="${y + s(21)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${s(21)}" fill="${color}">BD Live Ad Map</text>
    <text x="${x + s(58)}" y="${y + s(41)}" font-family="Inter" font-weight="500" font-size="${s(15)}" fill="${color}" opacity="0.8">map.specter.monster</text>`;
}

function svgFor(p, size) {
  const [W, H] = SIZES[size];
  let body = background(W, H);
  if (size === 'og') {
    const card = infoCard(p, 48, 48, 690, 0.86);
    body += `<rect x="48" y="48" width="690" height="${card.bottom - 48}" rx="36" fill="#FFFFFF"/>` + card.svg;
    body += mapBlock(p, 770, 70, 390, 430);
    body += brand(790, 540, 1);
  } else if (size === 'square') {
    body += brand(64, 56, 1.1);
    body += mapBlock(p, 300, 40, 700, 380);
    const card = infoCard(p, 64, 440, 952, 1);
    body += `<rect x="64" y="440" width="952" height="${card.bottom - 440}" rx="44" fill="#FFFFFF"/>` + card.svg;
  } else {
    body += brand(72, 90, 1.3);
    body += `<text x="72" y="300" font-family="Plus Jakarta Sans" font-weight="800" font-size="64" letter-spacing="-1.5" fill="#FFFFFF">We're on the map.</text>`;
    body += `<text x="72" y="356" font-family="Inter" font-weight="500" font-size="30" fill="#FFFFFF" opacity="0.85">Bangladesh's live map of businesses on Facebook ads</text>`;
    body += mapBlock(p, 140, 420, 800, 720);
    const card = infoCard(p, 64, 1180, 952, 1);
    body += `<rect x="64" y="1180" width="952" height="${card.bottom - 1180}" rx="44" fill="#FFFFFF"/>` + card.svg;
    const y = Math.max(card.bottom + 110, 1760);
    body += `<text x="540" y="${y}" text-anchor="middle" font-family="Inter" font-weight="500" font-size="30" fill="#FFFFFF" opacity="0.85">Is your business on the map?</text>
      <rect x="290" y="${y + 30}" width="500" height="72" rx="36" fill="#FFFFFF"/>
      <text x="540" y="${y + 77}" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="30" fill="#1A56F0">map.specter.monster</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// a few hundred cards in memory; the snapshot time is part of the key so new numbers make a new card
const cache = new Map();
export function cardPng(profile, size, version) {
  const key = `${profile.slug}:${size}:${version}`;
  if (cache.has(key)) return cache.get(key);
  const png = new Resvg(svgFor(profile, size), {
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' },
    fitTo: { mode: 'original' },
  })
    .render()
    .asPng();
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  cache.set(key, png);
  return png;
}

// ---------- the shareable poster: all of Bangladesh, or one district ("Narayanganj: 1,358 businesses advertising")
export const distSlug = (en) => String(en).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' });

// ---------- the poster: a bright sky, Bangladesh as a 3D slab seen from above, a light column for every district
// (taller = more businesses advertising there), and a glossy 3D pin on the place it is about. Very little text: one
// big number, one line, three numbers. Every number is live (the map snapshot).

/** Bangladesh's divisions as paths seen in perspective (tilted back), and a function placing a point the same way. */
function tilted(x, y, w, h) {
  const W0 = 88.0, E = 92.7, S = 20.6, N = 26.65;
  const k = Math.min(w / (E - W0), h / (N - S));
  const ox = x + (w - (E - W0) * k) / 2;
  const oy = y + (h - (N - S) * k) / 2;
  const cx = x + w / 2;
  const SQ = 0.56; // how far it lies back
  const at = (lng, lat) => {
    const px = ox + (lng - W0) * k;
    const py = oy + (N - lat) * k;
    const t = (py - y) / h; // 0 far … 1 near
    const sc = 0.8 + 0.32 * t; // the near edge is wider
    return [cx + (px - cx) * sc, y + (py - y) * SQ];
  };
  const paths = OUTLINE.features.map((f) => {
    let d = '';
    for (const poly of f.geometry.coordinates) for (const ring of poly) d += `M${ring.map(([a, b]) => at(a, b).map((v) => v.toFixed(1)).join(',')).join('L')}Z`;
    return { id: f.properties.id, d };
  });
  return { paths, at, bottom: y + h * SQ };
}

const DEFS = `
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFD8FF"/><stop offset="0.45" stop-color="#E4EFFF"/><stop offset="1" stop-color="#F7FAFF"/></linearGradient>
    <radialGradient id="sun" cx="0.82" cy="0.1" r="0.55"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.95"/><stop offset="0.35" stop-color="#FFF6E0" stop-opacity="0.45"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    <linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCE8FF"/></linearGradient>
    <linearGradient id="landOn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7AA7FF"/><stop offset="1" stop-color="#1A56F0"/></linearGradient>
    <linearGradient id="side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FB2F5"/><stop offset="1" stop-color="#3D6FE0"/></linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3D7BFF"/><stop offset="0.45" stop-color="#8DB5FF"/><stop offset="1" stop-color="#1A56F0"/></linearGradient>
    <linearGradient id="barHot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F59E0B"/><stop offset="0.5" stop-color="#FCD34D"/><stop offset="1" stop-color="#D97706"/></linearGradient>
    <linearGradient id="barFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
    <linearGradient id="pin" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#8DB5FF"/><stop offset="0.45" stop-color="#1A56F0"/><stop offset="1" stop-color="#0A2A9E"/></linearGradient>
    <radialGradient id="pinHole" cx="0.5" cy="0.35" r="0.65"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.7" stop-color="#EAF2FF"/><stop offset="1" stop-color="#B9CFFA"/></radialGradient>
    <linearGradient id="num" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0B2BA8"/><stop offset="1" stop-color="#3170FF"/></linearGradient>
    <filter id="blur24" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="24"/></filter>
    <filter id="blur10" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="blur4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>`;

function cloud(x, y, s, o = 0.9) {
  return `<g opacity="${o}" filter="url(#blur10)"><ellipse cx="${x}" cy="${y}" rx="${120 * s}" ry="${34 * s}" fill="#FFFFFF"/><ellipse cx="${x - 50 * s}" cy="${y - 16 * s}" rx="${62 * s}" ry="${36 * s}" fill="#FFFFFF"/><ellipse cx="${x + 40 * s}" cy="${y - 24 * s}" rx="${70 * s}" ry="${44 * s}" fill="#FFFFFF"/></g>`;
}

function sky(W, H) {
  return `${DEFS}<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#sun)"/>
    ${cloud(W * 0.12, H * 0.33, 1.1, 0.75)}${cloud(W * 0.9, H * 0.42, 0.9, 0.7)}${cloud(W * 0.55, H * 0.2, 0.7, 0.5)}`;
}

/** The glossy 3D pin standing with its tip on (x, y), h tall. */
function pin3d(x, y, h) {
  const s = h / 130;
  const tx = x - 50 * s;
  const ty = y - 130 * s;
  return `
    <ellipse cx="${x}" cy="${y + 4}" rx="${46 * s}" ry="${14 * s}" fill="#0B2BA8" opacity="0.28" filter="url(#blur10)"/>
    <ellipse cx="${x}" cy="${y}" rx="${70 * s}" ry="${22 * s}" fill="none" stroke="#1A56F0" stroke-width="${3 * s}" opacity="0.35"/>
    <ellipse cx="${x}" cy="${y}" rx="${110 * s}" ry="${34 * s}" fill="none" stroke="#1A56F0" stroke-width="${2.4 * s}" opacity="0.2"/>
    <ellipse cx="${x}" cy="${y}" rx="${150 * s}" ry="${46 * s}" fill="none" stroke="#1A56F0" stroke-width="${2 * s}" opacity="0.1"/>
    <g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(3)})">
      <path d="M50 130C50 130 6 80 6 47A44 44 0 1 1 94 47C94 80 50 130 50 130Z" fill="url(#pin)"/>
      <path d="M50 126C50 126 12 80 12 48A38 38 0 0 1 40 11" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.45" filter="url(#blur4)"/>
      <ellipse cx="34" cy="24" rx="13" ry="8" transform="rotate(-35 34 24)" fill="#FFFFFF" opacity="0.6" filter="url(#blur4)"/>
      <circle cx="50" cy="47" r="20" fill="url(#pinHole)"/>
      <circle cx="50" cy="47" r="20" fill="none" stroke="#0A2A9E" stroke-width="3" opacity="0.35"/>
    </g>`;
}

/** Bangladesh in 3D with a light column for each district; `focus` gets the pin. Returns svg and where the pin is. */
function map3d(t, focus, x, y, w, h) {
  const { paths, at } = tilted(x, y, w, h);
  const D = Math.round(w / 34); // the slab's thickness
  const onDiv = focus?.type === 'division' ? focus.i : focus?.type === 'district' ? t.districts[focus.i]?.div : null;
  const all = paths.map((p) => p.d).join('');
  let out = `<ellipse cx="${x + w / 2}" cy="${y + h * 0.56 + D + 18}" rx="${w * 0.42}" ry="${h * 0.08}" fill="#1A3A8A" opacity="0.22" filter="url(#blur24)"/>`;
  for (let k = D; k > 0; k -= 1) out += `<path d="${all}" transform="translate(0 ${k})" fill="${k === D ? '#2F5FD6' : 'url(#side)'}"/>`;
  for (const p of paths) {
    const on = p.id === onDiv;
    out += `<path d="${p.d}" fill="${on ? (focus.type === 'division' ? 'url(#landOn)' : '#C9DBFF') : 'url(#land)'}" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round"/>`;
  }
  // light columns, back to front
  const max = Math.max(1, ...t.districts.map((q) => q.pages));
  const cols = t.districts
    .map((q, i) => ({ q, i, p: at(q.lng, q.lat) }))
    .filter((o) => o.q.pages > 0)
    .sort((a, b) => a.p[1] - b.p[1]);
  const top3 = new Set([...t.districts.map((q, i) => [q.pages, i])].sort((a, b) => b[0] - a[0]).slice(0, 3).map((o) => o[1]));
  const r = Math.max(4, w / 120);
  for (const { q, i, p } of cols) {
    if (focus?.type === 'district' && i === focus.i) continue;
    const hh = 6 + Math.sqrt(q.pages / max) * h * 0.34;
    const hot = focus?.type === 'district' ? i === focus.i : focus?.type === 'division' ? q.div === focus.i : top3.has(i);
    const fade = focus && !hot;
    const [cx, cy] = p;
    out += `<g opacity="${fade ? 0.45 : 1}">
      <ellipse cx="${cx}" cy="${cy}" rx="${r * 1.7}" ry="${r * 0.6}" fill="#0B2BA8" opacity="0.18"/>
      <rect x="${cx - r}" y="${cy - hh}" width="${r * 2}" height="${hh}" fill="url(#${hot ? 'barHot' : 'bar'})"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.45}" fill="url(#${hot ? 'barHot' : 'bar'})"/>
      <ellipse cx="${cx}" cy="${cy - hh}" rx="${r}" ry="${r * 0.45}" fill="${hot ? '#FEF3C7' : '#E0EBFF'}"/>
      <ellipse cx="${cx}" cy="${cy - hh}" rx="${r * 2.2}" ry="${r}" fill="${hot ? '#FCD34D' : '#8DB5FF'}" opacity="0.35" filter="url(#blur4)"/>
    </g>`;
  }
  let pinAt = null;
  if (focus) {
    const [lng, lat] = focus.at || [t.districts[focus.i]?.lng, t.districts[focus.i]?.lat];
    pinAt = at(lng, lat);
  }
  return { svg: out, pinAt, at };
}

function tag(x, y, title, sub, scale = 1) {
  const s = (n) => n * scale;
  const w = s(Math.max(title.length * 15.5, sub.length * 10.5) + 56);
  return `<g>
    <rect x="${x}" y="${y + s(10)}" width="${w}" height="${s(84)}" rx="${s(24)}" fill="#0B2BA8" opacity="0.18" filter="url(#blur10)"/>
    <rect x="${x}" y="${y}" width="${w}" height="${s(84)}" rx="${s(24)}" fill="#FFFFFF"/>
    <text x="${x + s(28)}" y="${y + s(38)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${s(26)}" fill="#0F172A">${esc(title)}</text>
    <text x="${x + s(28)}" y="${y + s(66)}" font-family="Inter" font-weight="500" font-size="${s(18)}" fill="#64748B">${esc(sub)}</text>
  </g>`;
}

function glassStats(stats, x, y, w, scale = 1) {
  const s = (n) => n * scale;
  const gap = s(16);
  const bw = (w - gap * (stats.length - 1)) / stats.length;
  let out = '';
  stats.forEach(([big, small], k) => {
    const bx = x + k * (bw + gap);
    out += `<rect x="${bx}" y="${y + s(12)}" width="${bw}" height="${s(116)}" rx="${s(28)}" fill="#1A3A8A" opacity="0.12" filter="url(#blur10)"/>
      <rect x="${bx}" y="${y}" width="${bw}" height="${s(116)}" rx="${s(28)}" fill="#FFFFFF" opacity="0.92"/>
      <text x="${bx + s(28)}" y="${y + s(58)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${s(36)}" letter-spacing="${s(-0.8)}" fill="url(#num)">${esc(big)}</text>
      <text x="${bx + s(28)}" y="${y + s(90)}" font-family="Inter" font-weight="500" font-size="${s(19)}" fill="#64748B">${esc(small)}</text>`;
  });
  return out;
}

function header(W, x, y, scale = 1) {
  const s = (n) => n * scale;
  const live = `LIVE · ${today()}`;
  const lw = s(48 + live.length * 11);
  return brand(x, y, scale, '#0F172A') + `<rect x="${W - x - lw}" y="${y + s(4)}" width="${lw}" height="${s(40)}" rx="${s(20)}" fill="#FFFFFF" opacity="0.9"/>
    <circle cx="${W - x - lw + s(24)}" cy="${y + s(24)}" r="${s(6)}" fill="#10B981"/>
    <text x="${W - x - lw + s(38)}" y="${y + s(30)}" font-family="Inter" font-weight="700" font-size="${s(17)}" fill="#0F172A">${esc(live)}</text>`;
}

/** What the poster is about: the whole country, one division or one district — its numbers and its name. */
function subject(t, focus) {
  const T = t.totals;
  if (!focus) return { name: 'Bangladesh', pages: T.businesses, ads: T.ads, new30: T.new30 || 0, noWeb: t.signals?.noWebsite || 0, line2: 'across Bangladesh' };
  if (focus.type === 'division') {
    const ds = t.districts.filter((q) => q.div === focus.i);
    const sum = (f) => ds.reduce((a, q) => a + (f(q) || 0), 0);
    const name = t.divisions[focus.i]?.en || '';
    return { name: `${name} division`, short: name, pages: sum((q) => q.pages), ads: sum((q) => q.ads), new30: sum((q) => q.new30), noWeb: sum((q) => q.sig?.noWebsite), line2: `in ${name} division` };
  }
  const q = t.districts[focus.i];
  return { name: q.en, short: q.en, pages: q.pages, ads: q.ads, new30: q.new30 || 0, noWeb: q.sig?.noWebsite || 0, line2: `in ${q.en}` };
}

function posterSvg(t, focus, size) {
  const story = size === 'story';
  const [W, H] = story ? [1080, 1920] : [1080, 1080];
  const S = subject(t, focus);
  const pct = Math.round((S.noWeb / Math.max(1, S.pages)) * 100);
  const stats = [[fmt(S.ads), 'ads collected'], [`+${fmt(S.new30)}`, 'new in 30 days'], [`${pct}%`, 'have no website']];
  let body = sky(W, H);
  body += header(W, 64, story ? 90 : 56, story ? 1.25 : 1.05);
  // the headline: one big number, one line
  const nx = 64;
  const ny = story ? 380 : 236;
  const ns = story ? 170 : 124;
  body += `<text x="${nx}" y="${ny}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${ns}" letter-spacing="${-ns / 28}" fill="url(#num)">${fmt(S.pages)}</text>`;
  body += `<text x="${nx + 4}" y="${ny + (story ? 78 : 58)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${story ? 52 : 40}" letter-spacing="-0.8" fill="#0F172A">businesses advertising on Facebook</text>`;
  body += `<text x="${nx + 4}" y="${ny + (story ? 146 : 108)}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${story ? 52 : 40}" letter-spacing="-0.8" fill="#1A56F0">${esc(S.line2)}</text>`;
  // the map
  const mx = story ? 40 : 150;
  const my = story ? 830 : 420;
  const mw = story ? 1000 : 780;
  const m = map3d(t, focus, mx, my, mw, mw);
  body += m.svg;
  if (m.pinAt) {
    const [px, py] = m.pinAt;
    const ph = story ? 260 : 190;
    body += pin3d(px, py, ph);
    // the name beside the pin's head (right of it, or left when there is no room)
    const sc = story ? 1.3 : 1;
    const title = S.short || S.name;
    const sub = `${fmt(S.pages)} advertising now`;
    const tw = (Math.max(title.length * 15.5, sub.length * 10.5) + 56) * sc;
    const headY = py - ph * 0.64;
    const half = ph * 0.36;
    const tx = px + half + 18 + tw <= W - 32 ? px + half + 18 : px - half - 18 - tw;
    body += tag(Math.max(32, tx), headY - 42 * sc, title, sub, sc);
  } else {
    // the whole country: tags on the three busiest districts
    const top = t.districts.map((q, i) => ({ q, i })).sort((a, b) => b.q.pages - a.q.pages).slice(0, 2);
    top.forEach(({ q }) => {
      const [cx, cy] = m.at(q.lng, q.lat);
      const max = Math.max(1, ...t.districts.map((d) => d.pages));
      const hh = 6 + Math.sqrt(q.pages / max) * mw * 0.34;
      const sc = story ? 1.2 : 0.9;
      const tw = (Math.max(q.en.length * 15.5, `${fmt(q.pages)} advertising`.length * 10.5) + 56) * sc;
      const right = cx + 30 + tw <= W - 40;
      const x = right ? cx + 30 : cx - 30 - tw;
      const y = cy - hh - 6;
      body += `<line x1="${cx}" y1="${cy - hh}" x2="${right ? x : x + tw}" y2="${y + 42 * sc}" stroke="#F59E0B" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="${cx}" cy="${cy - hh}" r="5" fill="#F59E0B"/>`;
      body += tag(x, y, q.en, `${fmt(q.pages)} advertising`, sc);
    });
  }
  // a cloud drifting in front, for depth
  body += cloud(story ? 150 : 110, story ? 1470 : 905, story ? 1.3 : 1, 0.85);
  body += cloud(W - (story ? 120 : 90), story ? 1440 : 880, story ? 1.1 : 0.8, 0.7);
  // three numbers and the address
  if (story) {
    body += glassStats(stats, 64, 1560, W - 128, 1.15);
    body += `<rect x="${W / 2 - 270}" y="${1772}" width="540" height="84" rx="42" fill="url(#num)"/>
      <text x="${W / 2}" y="${1826}" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="32" fill="#FFFFFF">map.specter.monster</text>`;
  } else {
    body += glassStats(stats, 64, 900, W - 128, 0.92);
    body += `<text x="${W / 2}" y="${1050}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="21" fill="#1443C7">See who is advertising near you · map.specter.monster</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

export function posterPng(teaser, focus, size, version) {
  const key = `poster:${focus ? `${focus.type}${focus.i}` : 'bd'}:${size}:${version}`;
  if (cache.has(key)) return cache.get(key);
  const png = new Resvg(posterSvg(teaser, focus, size), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'original' } }).render().asPng();
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  cache.set(key, png);
  return png;
}
