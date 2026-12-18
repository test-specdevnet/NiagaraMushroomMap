# Niagara Mushroom Map

A static map for screening Niagara properties that intersect mapped wetlands. Version 2 uses the [December 2026 snapshot](https://github.com/test-specdevnet/mushroommap/tree/f51b619392784158a9eb12b03856346c871b510f) and keeps the original parcel IDs, filters, contact matches and CSV columns.

## Run the map

Open `public/index.html` in a modern browser with DecompressionStream support, or serve `public/` over HTTP. The local file opens with satellite imagery. Online basemaps and historical NPCA assessments require an internet connection. No build step, API keys or database are needed.

For Cloudflare Pages, leave the build command blank and use `public` for the output directory. For Workers Static Assets, run `npx wrangler deploy` from the repository root. The configuration names a separate worker, `niagara-mushroom-map`.

Saved leads and notes use the existing `niagara-leads-v1` key in browser local storage. A different domain or browser cannot read the old site's notes. Export the saved list to CSV before changing domains or clearing site data.

## Snapshot and rendering

The 9,081 assessments include 7,942 classified as likely private. Their wetland areas total 45,331 acres rounded. Overlapping assessments can count land twice. Verify current ownership, access, restrictions and site conditions independently. See **Data & method** for source dates, attribution and limitations.

- `public/data.js` decodes gzip-compressed JSON stored in classic scripts so the map also works from a local file. Its parcel function defines the column order.
- `public/data/parcels.js` supplies the filter, detail and export metrics. The parcel, wetland and woodland outlines are in `boundaries.js`. Municipality outlines are in `municipal.js`.
- `overlay0.js` through `overlay6.js` load on first use. They represent tree cover, deciduous forest, cropland, seasonal water, year-round water, poor drainage and slopes above 15%, in that order.
- Parcel rows, boundaries and overlay arrays share the same ordering. Update these together. Each ring starts at 43°N, 79°W and stores alternating latitude and longitude deltas in hundred-thousandths of a degree.
- `directoryData.js` contains business matches, property codes, shared assessment-name groups and group acreages adjusted for overlap. Historical owner names come from NPCA when a parcel opens.

V2 omits the unused inventory, superseded business directory and retired sales script. The map projects paths once, reuses the canvas and uses a spatial grid to narrow down candidates for pointer events. The initial local assets total about 2.09 MB before HTTP compression, excluding external tiles.

## Release checks

Select All ownership with no additional filters and confirm a CSV export contains 9,081 parcel rows. Toggle all seven optional layers and check that Reset layers restores the three defaults. Open a result, select another parcel on the map, check the assessment, then save a test lead and confirm its stage and notes survive a reload on the same origin.

Leaflet and CDLA license files are included in `public/`. Review source terms before redistributing the data.
