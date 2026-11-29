// The basemap: OpenFreeMap "positron" (free, OpenStreetMap), repainted like Google Maps — the same look as the
// website (mapsite/src/lib/mapStyle.js): grey land, blue water, green parks, yellow / orange main roads, 3D buildings.
// "night" is the same map in deep navy (the same colours as the website's night map).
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
    background: '#0E1626', land: '#111B2E', residential: '#14203A', park: '#13312A', wood: '#122D27', water: '#0A2B4E', waterway: '#0F3863',
    building: '#1B2741', building3d: '#22304E', casing: '#0B1220', roadMinor: '#26324C', roadMajor: '#3B4A6B', roadMajorCase: '#1C2740',
    roadMotor: '#7A6431', roadMotorCase: '#3F3420', rail: '#2A3550', aeroway: '#1D2840', boundary: '#5E6E96',
    label: '#E3E8F2', labelHalo: '#0E1626', labelMinor: '#A5B0C6', water_label: '#6FA8DC', road_label: '#B5BED0', poi: '#C7B998',
  },
};
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];

function paint(l, T) {
  const id = l.id;
  const p = { ...(l.paint || {}) };
  if (l.type === 'background') p['background-color'] = T.background;
  else if (l.type === 'fill') {
    p['fill-color'] = id === 'water' ? T.water : id === 'park' ? T.park : id.startsWith('landcover') ? T.wood : id === 'building' ? T.building : id.startsWith('aeroway') ? T.aeroway : id.startsWith('landuse') ? T.residential : T.land;
    if (id === 'water' || id === 'park') p['fill-opacity'] = 1;
  } else if (l.type === 'line') {
    const cas = id.includes('casing');
    p['line-color'] = id.startsWith('waterway') ? T.waterway : id.startsWith('boundary') ? T.boundary : id.includes('rail') ? T.rail : id.startsWith('aeroway') ? T.aeroway
      : id.includes('motorway') ? (cas ? T.roadMotorCase : T.roadMotor) : id.includes('major') ? (cas ? T.roadMajorCase : T.roadMajor) : cas ? T.casing : T.roadMinor;
  } else if (l.type === 'symbol') {
    p['text-color'] = id.startsWith('water') ? T.water_label : id.startsWith('highway') ? T.road_label : /city|country|state|town/.test(id) ? T.label : T.labelMinor;
    p['text-halo-color'] = T.labelHalo;
    p['text-halo-width'] = 1.5;
  }
  return p;
}
function widen(l) {
  if (l.type !== 'line' || !/^highway_(minor|major|motorway)/.test(l.id)) return l;
  const minor = l.id.includes('minor');
  const edge = l.id.includes('casing') ? 2 : 0;
  const w = minor ? [0.3, 2, 14] : [0.9, 3.5, 22];
  return { ...l, paint: { ...l.paint, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, w[0] + edge / 4, 13, w[1] + edge, 18, w[2] + edge] } };
}

/** The style for MapLibre; theme: 'day' | 'night'. */
export async function mapStyle(theme = 'day') {
  const T = THEMES[theme] || THEMES.day;
  cached ||= fetch(SOURCE).then((r) => r.json());
  const base = JSON.parse(JSON.stringify(await cached));
  const layers = [];
  for (const l of base.layers) {
    if (/shield|subtle|ne2_shaded/.test(l.id) || l.source === 'ne2_shaded') continue;
    const out = widen({ ...l, paint: paint(l, T), ...(l.type === 'symbol' && l.layout?.['text-field'] ? { layout: { ...l.layout, 'text-field': NAME } } : {}) });
    layers.push(out);
    if (l.id === 'building') {
      out.maxzoom = 15.5;
      layers.push({
        id: 'building-3d', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 15,
        paint: { 'fill-extrusion-color': T.building3d, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_height'], 8]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 },
      });
    }
    if (l.id === 'label_other') {
      layers.splice(layers.length - 1, 0, {
        id: 'poi-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 15,
        filter: ['all', ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 99], 40]],
        layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 8, 'text-padding': 4, 'text-optional': true },
        paint: { 'text-color': T.poi, 'text-halo-color': T.labelHalo, 'text-halo-width': 1.4 },
      });
    }
  }
  base.layers = layers;
  return base;
}
