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
