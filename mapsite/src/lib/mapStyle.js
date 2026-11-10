// The basemap: OpenFreeMap's "positron" vector style (free, no key, OpenStreetMap data), recoloured into the brand —
// a deep-violet night or a soft lavender day. Road, place and water names stay, so it reads like Google Maps.
const SOURCE = 'https://tiles.openfreemap.org/styles/positron';
let cached = null;

const THEMES = {
  night: {
    background: '#0B0A18', land: '#100D22', residential: '#141030', park: '#11182a', water: '#1E1850', waterway: '#2a2370',
    building: '#1b1638', roadMinor: '#262046', roadMajor: '#3a2f7a', roadMotor: '#5a46c8', rail: '#2a2350',
    boundary: '#6b5cc4', label: '#c9c2f5', labelHalo: '#0B0A18', labelMinor: '#8c84bd', water_label: '#7f74d9',
  },
  day: {
    background: '#F6F4FF', land: '#F6F4FF', residential: '#EEEAFD', park: '#E3F3E8', water: '#C9D9FB', waterway: '#B5C9F6',
    building: '#E6E1FA', roadMinor: '#FFFFFF', roadMajor: '#FFFFFF', roadMotor: '#D9D1FF', rail: '#DAD5EE',
    boundary: '#9F89FF', label: '#3D3A54', labelHalo: '#FFFFFF', labelMinor: '#6E6A88', water_label: '#5B6FB5',
  },
};

function paint(layer, t) {
  const id = layer.id;
  const p = { ...(layer.paint || {}) };
  if (layer.type === 'background') p['background-color'] = t.background;
  else if (layer.type === 'fill') {
    if (id === 'water') p['fill-color'] = t.water;
    else if (id === 'park' || id.startsWith('landcover')) p['fill-color'] = t.park;
    else if (id === 'building') p['fill-color'] = t.building;
    else if (id.startsWith('landuse')) p['fill-color'] = t.residential;
    else p['fill-color'] = t.land;
  } else if (layer.type === 'line') {
    if (id.startsWith('waterway')) p['line-color'] = t.waterway;
    else if (id.startsWith('boundary')) p['line-color'] = t.boundary;
    else if (id.includes('rail')) p['line-color'] = t.rail;
    else if (id.includes('motorway')) p['line-color'] = t.roadMotor;
    else if (id.includes('major')) p['line-color'] = t.roadMajor;
    else p['line-color'] = t.roadMinor;
  } else if (layer.type === 'symbol') {
    p['text-color'] = id.startsWith('water') ? t.water_label : id.includes('city') || id.includes('country') || id.includes('state') ? t.label : t.labelMinor;
    p['text-halo-color'] = t.labelHalo;
    p['text-halo-width'] = 1.4;
  }
  return p;
}

/** The style object for MapLibre: { theme: 'night' | 'day', labels: false hides street names (the landing hero) }. */
export async function mapStyle(theme = 'night', { labels = true } = {}) {
  cached ||= fetch(SOURCE).then((r) => r.json());
  const base = structuredClone(await cached);
  const t = THEMES[theme];
  base.layers = base.layers
    .filter((l) => labels || l.type !== 'symbol')
    // road shields and the shaded relief don't fit the look
    .filter((l) => !/shield|ne2_shaded/.test(l.id) && l.source !== 'ne2_shaded')
    .map((l) => ({
      ...l,
      paint: paint(l, t),
      // place names in English (the map's fonts have no Bangla letters; local names in other scripts look broken)
      ...(l.type === 'symbol' && l.layout?.['text-field']
        ? { layout: { ...l.layout, 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']] } }
        : {}),
    }));
  return base;
}
