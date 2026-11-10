// Market Map: everything the page shows is counted here, in the browser, from the point columns the server sends —
// so changing a filter or playing the timeline is instant. One point = one Facebook Page.

/** The colour of a value from 0 (none) to 1 (the most): deep violet → fuchsia → amber. */
const SCALE = [
  [46, 30, 120],
  [91, 63, 214],
  [139, 92, 246],
  [192, 38, 211],
  [244, 114, 182],
  [251, 191, 36],
];
export function scaleColor(t, alpha = 235) {
  const x = Math.max(0, Math.min(1, t)) * (SCALE.length - 1);
  const i = Math.min(SCALE.length - 2, Math.floor(x));
  const f = x - i;
  const [a, b] = [SCALE[i], SCALE[i + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, alpha];
}
export const SCALE_CSS = `linear-gradient(90deg, ${SCALE.map((c) => `rgb(${c.join(',')})`).join(', ')})`;

/** One colour per category (the last one, "Other", is grey). */
export function categoryColors(n) {
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return [148, 145, 170];
    const h = (i * 137.508 + 250) % 360; // golden angle: neighbours get far-apart hues
    return hsl(h, 78, 64);
  });
}
function hsl(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}

export const hasBit = (mask, bit) => Math.floor(mask / 2 ** bit) % 2 === 1;

/** The day the first Page was collected. */
export function firstDayOf(data) {
  let min = data.today;
  for (const d of data.points.day) if (d < min) min = d;
  return min;
}

/**
 * filters: { cat: -1 | category index, ws: -1 | user index, upTo: day number, period: 0 | days, active, contact }
 * → the visible points and every count the page needs.
 */
export function compute(data, f) {
  const p = data.points;
  const n = p.lng.length;
  const nd = data.districts.length;
  const out = {
    idx: [],
    dist: { pages: new Float64Array(nd), ads: new Float64Array(nd), contact: new Float64Array(nd), active: new Float64Array(nd) },
    cats: new Float64Array(data.categories.length),
    ws: new Float64Array(data.workspaces.length),
    div: new Float64Array(data.divisions.length),
    totals: { pages: 0, ads: 0, contact: 0, active: 0, area: 0, newToday: 0 },
    weeks: [],
  };
  const firstDay = firstDayOf(data);
  const startWeek = Math.floor(firstDay / 7);
  const weeks = new Float64Array(Math.max(1, Math.floor(data.today / 7) - startWeek + 1));
  const from = f.period ? data.today - f.period : -Infinity;

  for (let i = 0; i < n; i++) {
    const fl = p.flags[i];
    if (f.cat >= 0 && p.cat[i] !== f.cat) continue;
    if (f.ws >= 0 && !hasBit(p.ws[i], f.ws)) continue;
    if (f.active && !(fl & 2)) continue;
    if (f.contact && !(fl & 1)) continue;
    const day = p.day[i];
    if (day < from) continue;
    // the growth chart ignores the timeline position, so it always shows the whole story
    weeks[Math.max(0, Math.floor(day / 7) - startWeek)]++;
    if (day > f.upTo) continue;
    out.idx.push(i);
    const d = p.dist[i];
    out.dist.pages[d]++;
    out.dist.ads[d] += p.ads[i];
    if (fl & 1) out.dist.contact[d]++;
    if (fl & 2) out.dist.active[d]++;
    out.cats[p.cat[i]]++;
    for (let b = 0; b < data.workspaces.length; b++) if (hasBit(p.ws[i], b)) out.ws[b]++;
    out.div[data.districts[d].div]++;
    out.totals.pages++;
    out.totals.ads += p.ads[i];
    if (fl & 1) out.totals.contact++;
    if (fl & 2) out.totals.active++;
    if (fl & 4) out.totals.area++;
    if (day >= data.today) out.totals.newToday++;
  }
  out.maxDist = Math.max(1, ...out.dist.pages);
  out.weeks = Array.from(weeks, (v, i) => ({ week: startWeek + i, pages: v }));
  out.firstDay = firstDay;
  return out;
}

/** Day number → "12 Oct" */
export function dayLabel(data, day, withYear = false) {
  return new Date(data.epoch + day * 86400e3).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

/** Which district a map point falls in (for clicks on hexagons and dots). */
export function districtAt(features, [x, y]) {
  for (const ft of features) {
    for (const poly of ft.geometry.coordinates) {
      let inside = false;
      const r = poly[0];
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
      }
      if (inside) return ft.properties.id;
    }
  }
  return null;
}
