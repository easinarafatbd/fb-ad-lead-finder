"""Bangladesh from OpenStreetMap, for placing businesses on the map (server/src/geo/land.js, locate.js).

Reads raw/bangladesh-latest.osm.pbf (https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf, ODbL) and
dashboard/public/geo/bd-districts.json, and writes:
  server/src/geo/bd-land.bin.gz      a land grid (1 bit per ~55 m cell): inside Bangladesh and not water
  server/src/geo/bd-osm-places.json.gz  named neighbourhoods, towns, villages, markets and malls, with their district

Run (no install on the PC — the official Python image):
  docker run --rm -v "$PWD/../..:/w" -w /w/tools/geo python:3.12 \
    sh -c "pip install -q osmium==4.0.2 pillow==11.0.0 numpy==2.1.3 && python build-osm.py"
"""
import gzip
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
water_areas = river_lines = 0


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
        kind = t.get('place')
        if kind not in PLACE_KINDS:
            kind = 'mall' if t.get('shop') == 'mall' else 'market' if t.get('amenity') == 'marketplace' else None
        if not kind or 'name' not in t:
            return
        names = names_of(t)
        if names and n.location.valid():
            places.append((names, kind, n.location.lat, n.location.lon))

    def way(self, w):
        global river_lines
        t = w.tags
        kind = 'mall' if t.get('shop') == 'mall' else 'market' if t.get('amenity') == 'marketplace' else None
        if kind and 'name' in t:
            try:
                xs = [nd.location.lon for nd in w.nodes]
                ys = [nd.location.lat for nd in w.nodes]
                places.append((names_of(t), kind, sum(ys) / len(ys), sum(xs) / len(xs)))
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
with gzip.open(f'{ROOT}/server/src/geo/bd-osm-places.json.gz', 'wt', encoding='utf-8') as f:
    json.dump({'source': 'OpenStreetMap contributors (ODbL), Geofabrik extract', 'places': out}, f, ensure_ascii=False, separators=(',', ':'))

# the land grid: a small header, then the bits (row by row, north first)
bits = land.convert('1').tobytes()  # PIL packs 1-bit rows, most significant bit first, rows padded to a byte
with gzip.open(f'{ROOT}/server/src/geo/bd-land.bin.gz', 'wb', compresslevel=9) as f:
    f.write(struct.pack('<4sdddii', b'LND1', LON0, LAT0, STEP, W, H))
    f.write(bits)
land_cells = sum(bin(b).count('1') for b in bits)
print(f'grid {W}x{H}, land cells {land_cells}, places kept {len(out)} ({time.time() - t0:.0f}s)')
