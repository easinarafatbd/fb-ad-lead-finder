// The basemap: OpenFreeMap "positron" (free, OpenStreetMap), repainted like Google Maps — the same look as the
// website (mapsite/src/lib/mapStyle.js): grey land, blue water, green parks, yellow / orange main roads, 3D buildings.
const SOURCE = 'https://tiles.openfreemap.org/styles/positron';
let cached = null;

const T = {
  background: '#F5F4F1', land: '#F5F4F1', residential: '#EFEDE8', park: '#CDEBD3', wood: '#C3E5CA', water: '#A9D3F5', waterway: '#9CCBF2',
  building: '#E6E3DD', building3d: '#E2DED6', casing: '#D8D6D1', roadMinor: '#FFFFFF', roadMajor: '#FFF3B8', roadMajorCase: '#F2D480',
  roadMotor: '#FCC77D', roadMotorCase: '#E7A54E', rail: '#CFCBC4', aeroway: '#E3E0EA', boundary: '#A7A3B5',
  label: '#3C4043', labelHalo: '#FFFFFF', labelMinor: '#5F6368', water_label: '#3F7FC1', road_label: '#5F6368', poi: '#6B5E4A',
};
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];

function paint(l) {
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

export async function mapStyle() {
  cached ||= fetch(SOURCE).then((r) => r.json());
  const base = JSON.parse(JSON.stringify(await cached));
  const layers = [];
  for (const l of base.layers) {
    if (/shield|subtle|ne2_shaded/.test(l.id) || l.source === 'ne2_shaded') continue;
    const out = widen({ ...l, paint: paint(l), ...(l.type === 'symbol' && l.layout?.['text-field'] ? { layout: { ...l.layout, 'text-field': NAME } } : {}) });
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
