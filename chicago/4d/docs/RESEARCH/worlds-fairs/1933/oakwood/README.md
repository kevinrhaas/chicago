# Register the 1933 Oakwood shoreline

The April Sanborn registration fixes the mainland shore and lagoon through the south entrance. The July 1933 U.S. Lake Survey chart continues the shoreline to Oakwood Boulevard. The registered chart, graticule residuals, April seam checks and terrain controls live beside the pixel readings. [Registration and source notes](../../../century_progress_1933_oakwood.md)

Download the chart and NADCON grid to a scratch directory using the filenames and URLs in `chart-picks.json`. Install NumPy, PyProj and Shapely in the Python environment used for the registration. The command verifies the chart and datum grid against their archived SHA-256 hashes. [NOAA chart 752](https://www.historicalcharts.noaa.gov/image.php?filename=LC00752_07_1933_LS) · [NOAA datum grid](https://cdn.proj.org/us_noaa_nadcon5_nad27_nad83_1986_conus.tif)

From `chicago/4d`, run the chart registration against the archived April mask and levels.

```sh
study=docs/RESEARCH/worlds-fairs/1933/oakwood
python3 "$study/register_oakwood.py" \
    --archives /path/to/source-downloads \
    --base-epoch "$study/april-inputs" \
    --sanborn-traces data/traces/century_progress_1933 \
    --out /path/to/reproduction \
    --verify-raster
cmp /path/to/reproduction/e1933_burnham_park/water_mask.geojson data/terrain/epochs/e1933_burnham_park/water_mask.geojson
cmp /path/to/reproduction/e1933_burnham_park/terrain_spec.json data/terrain/epochs/e1933_burnham_park/terrain_spec.json
cmp /path/to/reproduction/chart_shore.local.geojson "$study/chart_shore.local.geojson"
cmp /path/to/reproduction/oakwood_measurements.json "$study/oakwood_measurements.json"
```

The same run emits the registered chart road readings for the companion streetscape work. The scene uses its own terrain and water meshes built by `python3 generators/fair_terrain_emit.py --epoch e1933_burnham_park`.
