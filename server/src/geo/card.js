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

function bubbles(t, focus, x, y, w, h) {
  const { d, at } = outline(x, y, w, h);
  const max = Math.max(1, ...t.districts.map((q) => q.pages));
  const order = t.districts.map((q, i) => ({ ...q, i })).sort((a, b) => a.pages - b.pages); // small first, big on top
  const hot = new Set(t.districts.map((q, i) => ({ q, i })).sort((a, b) => b.q.pages - a.q.pages).slice(0, 5).map((o) => o.i));
  let out = `<path d="${d}" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-linejoin="round"/>`;
  for (const q of order) {
    if (!q.pages) continue;
    const [cx, cy] = at(q.lng, q.lat);
    const r = 3 + Math.sqrt(q.pages / max) * (w / 9);
    const on = focus != null ? q.i === focus : hot.has(q.i);
    out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${on ? 'rgba(245,158,11,0.85)' : 'rgba(255,255,255,0.32)'}" stroke="${on ? '#FFE3A3' : 'rgba(255,255,255,0.75)'}" stroke-width="${on ? 2.5 : 1.2}"/>`;
  }
  if (focus != null) {
    const q = t.districts[focus];
    const [cx, cy] = at(q.lng, q.lat);
    const lw = 30 + q.en.length * 12;
    out += `<rect x="${cx + 14}" y="${cy - 54}" width="${lw}" height="36" rx="18" fill="#FFFFFF"/><text x="${cx + 14 + lw / 2}" y="${cy - 30}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="18" fill="#0F172A">${esc(q.en)}</text>`;
  }
  return out;
}

/** Up to three lines (the poster's title is longer than a card's name). */
function threeLines(text, max) {
  const out = [''];
  for (const w of String(text).split(/\s+/)) {
    const cur = out[out.length - 1];
    if ((cur + ' ' + w).trim().length <= max) out[out.length - 1] = (cur + ' ' + w).trim();
    else out.push(w);
  }
  return out.slice(0, 3);
}

function listCard(rows, title, x, y, w) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${86 + rows.length * 58}" rx="28" fill="#FFFFFF"/>
    <text x="${x + 28}" y="${y + 46}" font-family="Inter" font-weight="700" font-size="20" fill="#64748B">${esc(title)}</text>`;
  rows.forEach(([label, n], k) => {
    const ry = y + 100 + k * 58;
    out += `<text x="${x + 28}" y="${ry}" font-family="Inter" font-weight="700" font-size="21" fill="#0F172A">${esc(label.length > 22 ? `${label.slice(0, 21)}…` : label)}</text>
      <text x="${x + w - 28}" y="${ry}" text-anchor="end" font-family="Plus Jakarta Sans" font-weight="800" font-size="21" fill="#1A56F0">${fmt(n)}</text>
      <rect x="${x + 28}" y="${ry + 12}" width="${w - 56}" height="8" rx="4" fill="#EDF1F7"/>
      <rect x="${x + 28}" y="${ry + 12}" width="${Math.max(8, ((w - 56) * Math.log1p(n)) / Math.log1p(max))}" height="8" rx="4" fill="#3170FF"/>`;
  });
  return out;
}

function statStrip(stats, x, y, w) {
  const bw = (w - 24) / stats.length;
  let out = `<rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="124" rx="30" fill="#FFFFFF"/>`;
  stats.forEach(([big, small], k) => {
    const bx = x + k * (bw + 12);
    out += `<rect x="${bx}" y="${y}" width="${bw}" height="100" rx="22" fill="#F5F7FB"/>
      <text x="${bx + 22}" y="${y + 50}" font-family="Plus Jakarta Sans" font-weight="800" font-size="32" fill="#1A56F0">${esc(big)}</text>
      <text x="${bx + 22}" y="${y + 80}" font-family="Inter" font-weight="500" font-size="18" fill="#64748B">${esc(small)}</text>`;
  });
  return out;
}

function posterSvg(t, focus, size) {
  const [W, H] = size === 'story' ? [1080, 1920] : [1080, 1080];
  const T = t.totals;
  const q = focus != null ? t.districts[focus] : null;
  const title = q ? `${fmt(q.pages)} businesses in ${q.en} are advertising on Facebook` : `${fmt(T.businesses)} businesses are advertising on Facebook in Bangladesh`;
  const rows = q
    ? (q.top || []).filter(([c]) => c !== 'Other').slice(0, 3).map(([c, n]) => [c, n]).concat((q.areas || []).slice(0, 2).map(([a, n]) => [`Area: ${a}`, n]))
    : [...t.districts].sort((a, b) => b.pages - a.pages).slice(0, 5).map((d) => [d.en, d.pages]);
  const stats = q
    ? [[fmt(q.ads), 'ads collected'], [`+${fmt(q.new7 || 0)}`, 'new this week'], [`${Math.round(((q.sig?.noWebsite || 0) / Math.max(1, q.pages)) * 100)}%`, 'have no website']]
    : [[fmt(T.ads), 'ads collected'], ['64', 'districts covered'], [`+${fmt(T.newThisWeek || 0)}`, 'new this week']];
  let body = background(W, H);
  body += brand(64, 56, 1.1);
  body += `<rect x="${W - 64 - 250}" y="62" width="250" height="44" rx="22" fill="rgba(255,255,255,0.18)"/><circle cx="${W - 64 - 226}" cy="84" r="6" fill="#34D399"/>
    <text x="${W - 64 - 210}" y="91" font-family="Inter" font-weight="700" font-size="18" fill="#FFFFFF">LIVE · ${esc(today())}</text>`;
  const tl = threeLines(title, size === 'story' ? 22 : 30);
  const ts = size === 'story' ? 66 : 54;
  const y0 = size === 'story' ? 240 : 190;
  tl.forEach((l, k) => (body += `<text x="64" y="${y0 + k * ts * 1.12}" font-family="Plus Jakarta Sans" font-weight="800" font-size="${ts}" letter-spacing="${-ts / 40}" fill="#FFFFFF">${esc(l)}</text>`));
  const top = y0 + tl.length * ts * 1.12;
  if (size === 'story') {
    body += bubbles(t, focus, 120, top + 20, 840, 720);
    body += listCard(rows, q ? `What ${q.en} advertises` : 'Most active districts', 64, top + 770, W - 128);
    body += statStrip(stats, 76, H - 330, W - 152);
    body += `<text x="${W / 2}" y="${H - 120}" text-anchor="middle" font-family="Inter" font-weight="500" font-size="28" fill="#FFFFFF" opacity="0.9">See who is advertising near you</text>
      <rect x="${W / 2 - 230}" y="${H - 96}" width="460" height="64" rx="32" fill="#FFFFFF"/>
      <text x="${W / 2}" y="${H - 54}" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="28" fill="#1A56F0">map.specter.monster</text>`;
  } else {
    body += bubbles(t, focus, 40, top + 4, 600, 640 - (top - 230));
    body += listCard(rows, q ? `What ${q.en} advertises` : 'Most active districts', 640, top + 20, 376);
    body += statStrip(stats, 76, H - 230, W - 152);
    body += `<text x="${W / 2}" y="${H - 50}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="22" fill="#FFFFFF">See who is advertising near you → map.specter.monster</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

export function posterPng(teaser, focus, size, version) {
  const key = `poster:${focus ?? 'bd'}:${size}:${version}`;
  if (cache.has(key)) return cache.get(key);
  const png = new Resvg(posterSvg(teaser, focus, size), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'original' } }).render().asPng();
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  cache.set(key, png);
  return png;
}
