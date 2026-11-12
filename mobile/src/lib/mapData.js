// The map's data (every business: position, category, ads, signals; names masked on the free plan), loaded once.
import { api } from './api';
import { categoryColors } from './cats';

let cache = null;
export function loadMapData(force) {
  if (!cache || force) {
    cache = api('/map/data').then((d) => ({ ...d, colors: categoryColors(d.categories.length) }));
    cache.catch(() => (cache = null));
  }
  return cache;
}
export const placeOf = (d, i) => (d.points.area[i] >= 0 ? `${d.areas[d.points.area[i]]}, ` : '') + d.districts[d.points.dist[i]].en;
// the address names only the district: the dot's spot is approximate
export const roughSpot = (d, i) => d.points.acc?.[i] === 2;

/** The district closest to a point (the header's "where am I looking"). */
export function nearestDistrict(d, lng, lat) {
  let best = 0;
  let bd = Infinity;
  d.districts.forEach((x, k) => {
    const v = (x.lng - lng) ** 2 + (x.lat - lat) ** 2;
    if (v < bd) [bd, best] = [v, k];
  });
  return d.districts[best];
}
