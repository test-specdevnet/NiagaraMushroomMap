'use strict';

// Data files are classic scripts so the same snapshot works over HTTPS and file://.
async function unpack(key) {
  const encoded = window[key];
  delete window[key];
  if (typeof encoded !== 'string') throw Error('Missing dataset: ' + key);
  let bytes;
  if (Uint8Array.fromBase64) {
    bytes = Uint8Array.fromBase64(encoded);
  } else {
    const raw = atob(encoded);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

// Delta coordinates restart at the Niagara reference point for each ring.
function visitRing(ring, visit) {
  let lat = 0, lng = 0;
  for (let j = 0; j < ring.length; j += 2) {
    lat += ring[j];
    lng += ring[j + 1];
    visit(43 + lat / 1e5, -79 + lng / 1e5, j === 0);
  }
}

function parcelBounds(rings) {
  let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
  function extend(lat, lng) {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lng);
    east = Math.max(east, lng);
  }
  for (const ring of rings) visitRing(ring, extend);
  if (!Number.isFinite(south)) throw Error('Missing parcel boundary');
  return L.latLngBounds([south, west], [north, east]);
}

function parcel(row, geo) {
  const [id, town, owner, type, patch, road, drainage, elevation, slope, flag, lon, lat,
    acres, source, wet, areas, inside, trees, deciduous, crop, water] = row;
  return {id, town, owner, type, patch, road, drainage, elevation, slope, flag, lon, lat,
    acres, source, wet, areas, inside, trees, deciduous, crop, water,
    box: parcelBounds(geo[0]), geo, paths: []};
}

async function loadSnapshot() {
  const [rows, shapes, towns, research] = await Promise.all(
    ['parcels', 'boundaries', 'municipal', 'directoryData'].map(unpack)
  );
  if (rows.length !== shapes.length) throw Error('Mismatched parcel geometry');
  return {rows: rows.map((row, i) => parcel(row, shapes[i])), towns, research};
}

function loadOverlay(index, rows) {
  const key = 'overlay' + (index - 3);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'data/' + key + '.js';
    script.onload = () => {
      script.remove();
      resolve(unpack(key));
    };
    script.onerror = () => {
      script.remove();
      reject(Error('Could not load ' + key));
    };
    document.head.append(script);
  }).then(shapes => {
    if (shapes.length !== rows.length) throw Error('Mismatched ' + key);
    rows.forEach((row, i) => { row.geo[index] = shapes[i]; });
  });
}
