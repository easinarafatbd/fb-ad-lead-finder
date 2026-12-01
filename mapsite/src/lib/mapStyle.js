// The basemap: OpenFreeMap's "positron" vector style (free, no key, OpenStreetMap data), repainted to read like
// Google Maps — light grey land, blue water, green parks, white streets with grey edges, yellow / orange main roads,
// shop and landmark names up close and 3D buildings in the city. "night" is the same map in deep navy.
const SOURCE = 'https://tiles.openfreemap.org/styles/positron';
let cached = null;

const THEMES = {
  day: {
    background: '#F5F4F1', land: '#F5F4F1', residential: '#EFEDE8', park: '#CDEBD3', wood: '#C3E5CA', water: '#A9D3F5', waterway: '#9CCBF2',
    building: '#E6E3DD', building3d: '#E2DED6', casing: '#D8D6D1', roadMinor: '#FFFFFF', roadMajor: '#FFF3B8', roadMajorCase: '#F2D480',
    roadMotor: '#FCC77D', roadMotorCase: '#E7A54E', rail: '#CFCBC4', aeroway: '#E3E0EA', boundary: '#A7A3B5',
    label: '#3C4043', labelHalo: '#FFFFFF', labelMinor: '#5F6368', water_label: '#3F7FC1', road_label: '#5F6368', poi: '#6B5E4A',
  },
  night: {
    background: '#0E1626', land: '#111B2E', residential: '#14203A', park: '#13312A', wood: '#122D27', water: '#10223F', waterway: '#132A4C',
    building: '#1B2741', building3d: '#22304E', casing: '#0B1220', roadMinor: '#1E2A40', roadMajor: '#2C3B5A', buildingLine: 'rgba(255,255,255,0.12)', buildingOpacity: 0.6, roadMajorCase: '#1C2740',
    roadMotor: '#7A6431', roadMotorCase: '#3F3420', rail: '#2A3550', aeroway: '#1D2840', boundary: '#5E6E96',
    label: '#E3E8F2', labelHalo: '#0E1626', labelMinor: '#A5B0C6', water_label: '#6FA8DC', road_label: '#B5BED0', poi: '#C7B998',
  },
};

function paint(layer, t) {
  const id = layer.id;
  const p = { ...(layer.paint || {}) };
  if (layer.type === 'background') p['background-color'] = t.background;
  else if (layer.type === 'fill') {
    if (id === 'water') p['fill-color'] = t.water;
    else if (id === 'park') p['fill-color'] = t.park;
    else if (id.startsWith('landcover')) p['fill-color'] = t.wood;
    else if (id === 'building') {
      p['fill-color'] = t.building;
      if (t.buildingLine) p['fill-outline-color'] = t.buildingLine; // night: faint outlines, not bright white ones
    }
    else if (id.startsWith('aeroway')) p['fill-color'] = t.aeroway;
    else if (id.startsWith('landuse')) p['fill-color'] = t.residential;
    else p['fill-color'] = t.land;
    if (id === 'water' || id === 'park') p['fill-opacity'] = 1;
  } else if (layer.type === 'line') {
    const casing = id.includes('casing');
    if (id.startsWith('waterway')) p['line-color'] = t.waterway;
    else if (id.startsWith('boundary')) p['line-color'] = t.boundary;
    else if (id.includes('rail')) p['line-color'] = t.rail;
    else if (id.startsWith('aeroway')) p['line-color'] = t.aeroway;
    else if (id.includes('motorway')) p['line-color'] = casing ? t.roadMotorCase : t.roadMotor;
    else if (id.includes('major')) p['line-color'] = casing ? t.roadMajorCase : t.roadMajor;
    else p['line-color'] = casing ? t.casing : t.roadMinor;
  } else if (layer.type === 'symbol') {
    p['text-color'] = id.startsWith('water') ? t.water_label : id.startsWith('highway') ? t.road_label : /city|country|state|town/.test(id) ? t.label : t.labelMinor;
    p['text-halo-color'] = t.labelHalo;
    p['text-halo-width'] = 1.5;
  }
  return p;
}

// streets: a little wider than positron's hairlines, so the city reads like a real street map
function widen(l) {
  if (l.type !== 'line' || !/^highway_(minor|major|motorway)/.test(l.id)) return l;
  const minor = l.id.includes('minor');
  const edge = l.id.includes('casing') ? 2 : 0; // the grey edge shows 1 px on each side
  const w = minor ? [0.3, 2, 14] : [0.9, 3.5, 22];
  return { ...l, paint: { ...l.paint, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, w[0] + edge / 4, 13, w[1] + edge, 18, w[2] + edge] } };
}

/** The style object for MapLibre: { theme: 'night' | 'day', labels: false hides street names (the landing hero) }. */
export async function mapStyle(theme = 'day', { labels = true, buildings3d = true } = {}) {
  cached ||= fetch(SOURCE).then((r) => r.json());
  const base = structuredClone(await cached);
  const t = THEMES[theme] || THEMES.day;
  const src = 'openmaptiles';
  const layers = [];
  for (const l of base.layers) {
    if (!labels && l.type === 'symbol') continue;
    // road shields, the shaded relief and the grey "subtle" road copies don't fit the look
    if (/shield|subtle|ne2_shaded/.test(l.id) || l.source === 'ne2_shaded') continue;
    const out = widen({
      ...l,
      paint: paint(l, t),
      // place names in English (the map's fonts have no Bangla letters; local names in other scripts look broken)
      ...(l.type === 'symbol' && l.layout?.['text-field']
        ? { layout: { ...l.layout, 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']] } }
        : {}),
    });
    layers.push(out);
    // up close: buildings stand up in 3D, softly shaded
    if (l.id === 'building' && buildings3d) {
      out.maxzoom = 15.5;
      layers.push({
        id: 'building-3d',
        type: 'fill-extrusion',
        source: src,
        'source-layer': 'building',
        minzoom: 15,
        paint: {
          'fill-extrusion-color': t.building3d,
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_height'], 8]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': t.buildingOpacity ?? 0.85,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    }
    // shops, markets, hospitals, schools… by name, like Google Maps (only close in, so the map stays calm)
    if (l.id === 'label_other' && labels) {
      layers.splice(layers.length - 1, 0, {
        id: 'poi-label',
        type: 'symbol',
        source: src,
        'source-layer': 'poi',
        minzoom: 15,
        filter: ['all', ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 99], 40]],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-max-width': 8,
          'text-padding': 4,
          'text-optional': true,
        },
        paint: { 'text-color': t.poi, 'text-halo-color': t.labelHalo, 'text-halo-width': 1.4 },
      });
    }
  }
  base.layers = layers;
  return base;
}

export const MAP_COLORS = THEMES;
