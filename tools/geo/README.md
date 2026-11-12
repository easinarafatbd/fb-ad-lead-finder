# Bangladesh places for the Market Map

`build-bd-places.mjs` makes the two kinds of files the Market Map uses:

- `server/src/geo/bd-places.json`: 8 divisions, 64 districts, ~540 upazilas / city thanas and the city neighbourhoods
  people write in addresses (Banani, Agrabad…), in English, Bangla and common spellings, each with a centre point.
  `server/src/geo/locate.js` reads Page addresses with it.
- `dashboard/public/geo/bd-districts.json` and `bd-divisions.json`: the shapes the admin map draws.

## Rebuild

Put these files next to the script, then run it:

| File | Source |
|---|---|
| `ADM1.geojson`, `ADM2.geojson`, `ADM3.geojson` | geoBoundaries gbOpen BGD, simplified: `https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM1/` (and ADM2, ADM3), field `simplifiedGeometryGeoJSON` |
| `divisions.json`, `districts.json`, `upazilas.json` | `https://github.com/nuhil/bangladesh-geocode` (Bangla names) |

```bash
node build-bd-places.mjs out/bd-places.json out/web
```

Then copy `out/bd-places.json` to `server/src/geo/` and `out/web/*.json` to `dashboard/public/geo/`.
If the place list changes, raise `GEO_VERSION` in `locate.js` so every address is read again.

Licences: district and upazila boundaries BBS / OCHA ROAP (CC BY 3.0 IGO), divisions geoBoundaries (CC0).

# OpenStreetMap places, landmarks, roads, postcodes

`build-osm.py` reads Geofabrik's `bangladesh-latest.osm.pbf` (put it in `raw/`) and writes, in `server/src/geo/`:

- `bd-land.bin.gz`: the land grid (businesses are never placed in water)
- `bd-osm-places.json.gz`: neighbourhoods, towns, villages, markets, malls and landmarks (plazas, towers, hospitals,
  hotels, colleges…), each with its district; plus OpenStreetMap's postcodes
- `bd-osm-roads.json.gz`: named roads, points along each one, per district

It takes ~15 minutes, in the official Python image (nothing installed on the PC):

```bash
docker run --rm -v "$PWD/../..:/w" -w /w/tools/geo python:3.12 \
  sh -c "pip install -q osmium==4.0.2 pillow==11.0.0 numpy==2.1.3 && python build-osm.py"
```

`build-postcodes.mjs` then learns where each postcode is from the Page addresses themselves (the ones that name a
postcode and an exact place) → `server/src/geo/bd-postcodes.json`. How to run it is at the top of the file.

How addresses are read is described at the top of `server/src/geo/locate.js`; `server/test/geo-addresses.test.mjs` holds
~180 real addresses with where they really are. After changing the rules or the files, raise `GEO_VERSION`.
