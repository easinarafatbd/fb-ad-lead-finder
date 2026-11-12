"""Bangladesh from OpenStreetMap, for placing businesses on the map (server/src/geo/land.js, locate.js).

Reads raw/bangladesh-latest.osm.pbf (https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf, ODbL) and
dashboard/public/geo/bd-districts.json, and writes:
  server/src/geo/bd-land.bin.gz      a land grid (1 bit per ~55 m cell): inside Bangladesh and not water
  server/src/geo/bd-osm-places.json.gz  named neighbourhoods, towns, villages, markets and malls, landmarks people
                                        write in addresses (plazas, towers, hospitals, hotels…), with their district;
                                        and postcodes (the middle of everything tagged with each one)
  server/src/geo/bd-osm-roads.json.gz   named roads: their district and points along them (~170 m apart)

Run (no install on the PC — the official Python image):
  docker run --rm -v "$PWD/../..:/w" -w /w/tools/geo python:3.12 \
    sh -c "pip install -q osmium==4.0.2 pillow==11.0.0 numpy==2.1.3 && python build-osm.py"
"""
import gzip
import re
import json
import struct
import time

import osmium
import numpy as np
from PIL import Image, ImageDraw

ROOT = '../..'
PBF = 'raw/bangladesh-latest.osm.pbf'
# the grid: west, north, cell size (degrees); rows go north → south
LON0, LAT0, STEP = 88.0, 26.7, 0.0005
W, H = int((92.75 - LON0) / STEP), int((LAT0 - 20.55) / STEP)

def px(lon, lat):
    return ((lon - LON0) / STEP, (LAT0 - lat) / STEP)

t0 = time.time()
land = Image.new('1', (W, H), 0)
dist = Image.new('L', (W, H), 0)  # district id + 1 (0 = outside Bangladesh)
draw_land, draw_dist = ImageDraw.Draw(land), ImageDraw.Draw(dist)
districts = json.load(open(f'{ROOT}/dashboard/public/geo/bd-districts.json'))['features']
for f in districts:
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for poly in polys:
        for k, ring in enumerate(poly):
            pts = [px(x, y) for x, y in ring]
            if len(pts) < 3:
                continue
            draw_land.polygon(pts, fill=0 if k else 1)
            draw_dist.polygon(pts, fill=0 if k else f['properties']['id'] + 1)
print(f'districts drawn ({time.time() - t0:.0f}s)')

PLACE_KINDS = {'city', 'town', 'suburb', 'quarter', 'neighbourhood', 'city_block', 'village', 'hamlet', 'locality'}
WATER_AREA = lambda t: (
    t.get('natural') == 'water' or t.get('waterway') == 'riverbank' or t.get('landuse') in ('reservoir', 'basin')
)
NAME_KEYS = ('name', 'name:en', 'name:bn', 'alt_name', 'alt_name:en', 'old_name', 'int_name', 'official_name')

places = []
roads = []  # (names, [(lat, lon), …])
postcodes = {}  # '1207' → [(lat, lon), …]
water_areas = river_lines = 0

# landmarks: buildings and spots people name in an address ("Eastern Plaza", "Dhaka Medical College Hospital")
LANDMARK_AMENITY = {'hospital', 'college', 'university', 'bus_station', 'cinema', 'ferry_terminal', 'townhall', 'courthouse'}
LANDMARK_WORDS = re.compile(r'plaza|tower|complex|market|mall|square|cent(er|re)|bhaban|bhavan|mansion|shopping|city|heights|point|trade', re.I)
ROAD_TYPES = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street',
              'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}


def kind_of(t):
    if t.get('shop') == 'mall':
        return 'mall'
    if t.get('amenity') == 'marketplace':
        return 'market'
    if (t.get('amenity') in LANDMARK_AMENITY or t.get('tourism') == 'hotel' or t.get('leisure') in ('stadium', 'park')
            or t.get('railway') == 'station' or t.get('aeroway') == 'aerodrome'):
        return 'landmark'
    b = t.get('building')
    if b and (b in ('commercial', 'retail', 'office') or LANDMARK_WORDS.search(t.get('name', ''))):
        return 'landmark'
    return None


def add_postcode(t, lat, lon):
    pc = (t.get('addr:postcode') or '').strip()
    if re.fullmatch(r'\d{4}', pc):
        postcodes.setdefault(pc, []).append((lat, lon))


def names_of(tags):
    out = []
    for k in NAME_KEYS:
        v = tags.get(k)
        if v:
            for n in v.split(';'):
                n = n.strip()
                if 3 <= len(n) <= 60 and n not in out:
                    out.append(n)
    return out


class Reader(osmium.SimpleHandler):
    def node(self, n):
        t = n.tags
        if 'addr:postcode' in t and n.location.valid():
            add_postcode(t, n.location.lat, n.location.lon)
        kind = t.get('place')
        if kind not in PLACE_KINDS:
            kind = kind_of(t)
        if not kind or 'name' not in t:
            return
        names = names_of(t)
        if names and n.location.valid():
            places.append((names, kind, n.location.lat, n.location.lon))

    def way(self, w):
        global river_lines
        t = w.tags
        kind = kind_of(t)
        if (kind and 'name' in t) or 'addr:postcode' in t:
            try:
                xs = [nd.location.lon for nd in w.nodes]
                ys = [nd.location.lat for nd in w.nodes]
                if kind and 'name' in t:
                    places.append((names_of(t), kind, sum(ys) / len(ys), sum(xs) / len(xs)))
                if 'addr:postcode' in t:
                    add_postcode(t, sum(ys) / len(ys), sum(xs) / len(xs))
            except (osmium.InvalidLocationError, ZeroDivisionError):
                pass
        # named roads: points along them, about 170 m apart
        if t.get('highway') in ROAD_TYPES and 'name' in t:
            try:
                pts, last = [], None
                for nd in w.nodes:
                    p = (nd.location.lat, nd.location.lon)
                    if last is None or abs(p[0] - last[0]) + abs(p[1] - last[1]) > 0.0015:
                        pts.append(p)
                        last = p
                if pts and names_of(t):
                    roads.append((names_of(t), pts))
            except osmium.InvalidLocationError:
                pass
        # rivers drawn only as a line (no river-bank shape): about 110 m wide
        if t.get('waterway') == 'river':
            try:
                pts = [px(nd.location.lon, nd.location.lat) for nd in w.nodes]
            except osmium.InvalidLocationError:
                return
            if len(pts) > 1:
                draw_land.line(pts, fill=0, width=2)
                river_lines += 1

    def area(self, a):
        global water_areas
        if not WATER_AREA(a.tags):
            return
        try:
            for outer in a.outer_rings():
                pts = [px(nd.lon, nd.lat) for nd in outer]
                if len(pts) > 2:
                    draw_land.polygon(pts, fill=0)
                for inner in a.inner_rings(outer):  # islands (chars) stay land
                    ipts = [px(nd.lon, nd.lat) for nd in inner]
                    if len(ipts) > 2:
                        draw_land.polygon(ipts, fill=1)
            water_areas += 1
        except osmium.InvalidLocationError:
            pass


Reader().apply_file(PBF, locations=True, idx='flex_mem')
print(f'osm read: {len(places)} places, {water_areas} water areas, {river_lines} river lines ({time.time() - t0:.0f}s)')

# islands drawn back as land must still be inside Bangladesh
land = Image.fromarray(np.logical_and(np.array(land), np.array(dist) > 0))

# places: their district from the district grid; outside Bangladesh → dropped
out = []
dpx = dist.load()
for names, kind, lat, lon in places:
    x, y = px(lon, lat)
    if not (0 <= x < W and 0 <= y < H):
        continue
    d = dpx[int(x), int(y)]
    if d:
        out.append([names, kind, round(lat, 5), round(lon, 5), d - 1])
# postcodes: the median of everything tagged with one, and how far those things spread (degrees)
pcs = {}
for code, pts in postcodes.items():
    if len(pts) < 3:
        continue
    lat = float(np.median([p[0] for p in pts]))
    lon = float(np.median([p[1] for p in pts]))
    spread = float(np.median([abs(p[0] - lat) + abs(p[1] - lon) for p in pts]))
    pcs[code] = [round(lat, 5), round(lon, 5), len(pts), round(spread, 4)]
with gzip.open(f'{ROOT}/server/src/geo/bd-osm-places.json.gz', 'wt', encoding='utf-8') as f:
    json.dump({'source': 'OpenStreetMap contributors (ODbL), Geofabrik extract', 'places': out, 'postcodes': pcs}, f, ensure_ascii=False, separators=(',', ':'))

# roads: one entry per name and district, its points on a ~200 m grid
road_map = {}
for names, pts in roads:
    if not names:
        continue
    for lat, lon in pts:
        x, y = px(lon, lat)
        if not (0 <= x < W and 0 <= y < H):
            continue
        d = dpx[int(x), int(y)]
        if not d:
            continue
        key = (names[0], d - 1)
        e = road_map.setdefault(key, [names, set()])
        for n in names:
            if n not in e[0]:
                e[0].append(n)
        e[1].add((round(lat / 0.002) * 0.002, round(lon / 0.002) * 0.002))
road_out = [[e[0], k[1], [round(v, 4) for p in sorted(e[1]) for v in p]] for k, e in road_map.items()]
with gzip.open(f'{ROOT}/server/src/geo/bd-osm-roads.json.gz', 'wt', encoding='utf-8') as f:
    json.dump({'source': 'OpenStreetMap contributors (ODbL), Geofabrik extract', 'roads': road_out}, f, ensure_ascii=False, separators=(',', ':'))
print(f'roads {len(road_out)}, postcodes {len(pcs)}')

# the land grid: a small header, then the bits (row by row, north first)
bits = land.convert('1').tobytes()  # PIL packs 1-bit rows, most significant bit first, rows padded to a byte
with gzip.open(f'{ROOT}/server/src/geo/bd-land.bin.gz', 'wb', compresslevel=9) as f:
    f.write(struct.pack('<4sdddii', b'LND1', LON0, LAT0, STEP, W, H))
    f.write(bits)
land_cells = sum(bin(b).count('1') for b in bits)
print(f'grid {W}x{H}, land cells {land_cells}, places kept {len(out)} ({time.time() - t0:.0f}s)')
