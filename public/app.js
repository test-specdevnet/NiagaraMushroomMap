'use strict';

const $ = id => document.getElementById(id),
  num = new Intl.NumberFormat('en-CA', {
    maximumFractionDigits: 2
  }).format,
  ac = n => n > 0 && n < .01 ? '<0.01' : num(n);
const map = L.map('map', {
  preferCanvas: true,
  zoomControl: false,
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  wheelDebounceTime: 50,
  wheelPxPerZoomLevel: 125,
  zoomAnimation: true,
  zoomAnimationThreshold: 3,
  maxZoom: 19,
  minZoom: 8
}).setView([43.06, -79.35], 10);
L.control.zoom({
  position: 'topright'
}).addTo(map);
const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19
});
const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, GIS Community',
  maxZoom: 19
});
function basemap(s) {
  map.removeLayer(s ? streets : sat);
  (s ? sat : streets).addTo(map);
  $('street').classList.toggle('active', !s);
  $('sat').classList.toggle('active', s);
}
const fromFile = location.protocol === 'file:';
basemap(fromFile);
if (fromFile) {
  $('street').hidden = true;
  $('sat').title = 'Street tiles require a hosted map';
}
$('street').onclick = () => basemap(false);
$('sat').onclick = () => basemap(true);
const owners = ['Unresolved', 'Likely private', 'Likely public'],
  dr = {
    I: 'Imperfect',
    W: 'Well',
    MW: 'Moderately well',
    VP: 'Very poor',
    P: 'Poor',
    NA: 'Unclassified',
    WA: 'Water',
    R: 'Rapid',
    VA: 'Variable'
  };
const layers = [['Parcels', '#10684f', .1, 'Assessment boundaries · NPCA 2020'], ['Wetlands', '#0075cb', .65, 'Mapped wetland area inside each property · Ontario'], ['Woodland', '#f8ae00', .92, 'Largest connected woodland patch outside wetlands and a 30 m margin. See Data & method for criteria.'], ['Tree cover', '#28a44d', .65, 'Trees across the full property, including wetlands · ESA 2021'], ['Deciduous forest', '#687911', .72, 'Deciduous forest, woodland and swamp · NPCA 2020'], ['Cropland', '#cf6c18', .7, 'Mapped cropland · ESA 2021'], ['Seasonal water', '#9142c8', .74, 'Surface water detected in 1–11 months · JRC 2021'], ['Year-round water', '#143890', .82, 'Surface water detected in all 12 months · JRC 2021'], ['Poor drainage', '#9e5141', .64, 'Poor or very poor soil drainage · Ontario soil survey'], ['Slope over 15%', '#da3b78', .72, 'Steeper terrain derived from elevation data · AWS Terrain Tiles']];
const on = layers.map((_, i) => i < 3);
function swatch(i) {
  return '<i style="background:' + layers[i][1] + '"></i>';
}
function layerButton(i, caption = layers[i][0]) {
  return '<button data-layer="' + i + '" title="' + layers[i][3] + '" aria-pressed="' + on[i] + '">' + swatch(i) + caption + '</button>';
}
function syncLegend() {
  document.querySelectorAll('[data-layer]').forEach(el => el.setAttribute('aria-pressed', on[+el.dataset.layer]));
  const active = layers.slice(3).map((_, j) => j + 3).filter(i => on[i]);
  $('activeLayers').innerHTML = $('layerMenu').hidden ? active.map(i => layerButton(i, layers[i][0] + ' ×')).join('') : '';
  $('layersBtn').textContent = $('layerMenu').hidden ? 'Layers +' : 'Close ×';
  $('layersBtn').setAttribute('aria-expanded', !$('layerMenu').hidden);
}
function setupLegend() {
  $('baseLayers').innerHTML = [0, 1, 2].map(i => layerButton(i)).join('');
  $('choices').innerHTML = layers.slice(3).map((l, j) => layerButton(j + 3, l[0] + '<small>' + l[3] + '</small>')).join('');
  $('layersBtn').onclick = () => {
    $('layerMenu').hidden = !$('layerMenu').hidden;
    syncLegend();
  };
  $('restoreLayers').onclick = () => {
    on.forEach((_, i) => on[i] = i < 3);
    syncLegend();
    redraw();
  };
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-layer]');
    if (el) {
      const i = +el.dataset.layer;
      toggleLayer(i);
    }
    if (!$('layerMenu').hidden && !e.target.closest('.legend')) {
      $('layerMenu').hidden = true;
      syncLegend();
    }
  });
  syncLegend();
}
function ecoPanel(d) {
  const acres = d.areas,
    inside = d.inside,
    outside = Math.max(0, acres[0] - inside);
  const line = (i, n, label) => '<button class="ecoRow" data-layer="' + i + '" aria-pressed="' + on[i] + '" title="' + layers[i][3] + '"><span>' + swatch(i) + (label || layers[i][0]) + '</span><b>' + ac(n) + ' ac</b></button>';
  return '<div class="ecoCard"><div class="ecoHeading">Woodland & water</div>' + line(2, d.patch, 'Largest woodland patch') + '<small>Gold shows one connected patch outside the wetland and a 30 m margin. It also meets the slope, drainage and water criteria.</small>' + line(3, acres[0], 'Total tree cover') + '<div class="treeSplit"><span>Inside wetlands <b>' + ac(inside) + ' ac</b></span><span>Outside wetlands <b>' + ac(outside) + ' ac</b></span></div>' + '<details><summary>More ecology layers</summary>' + acres.slice(1).map((a, i) => line(i + 4, a)).join('') + '</details>' + '<small>Click a coloured row to toggle it on the map. Areas can overlap.</small></div>';
}
// Share one request per optional layer. A failed download can be retried.
const overlays = new Map();
function toggleLayer(i) {
  on[i] = !on[i];
  syncLegend();
  redraw();
  if (i < 3 || !on[i] || overlays.has(i)) return;
  const button = $('choices').querySelector('[data-layer="' + i + '"]');
  button.setAttribute('aria-busy', 'true');
  const job = ready.then(() => loadOverlay(i, all)).then(() => {
    if (on[i]) redraw();
  }).catch(error => {
    overlays.delete(i);
    if (on[i]) {
      on[i] = false;
      syncLegend();
      $('layerError').textContent = layers[i][0] + ' failed to load. Select again to retry.';
    }
    console.error(error);
  }).finally(() => button.removeAttribute('aria-busy'));
  $('layerError').textContent = '';
  overlays.set(i, job);
}
let parcelData,
  all = [],
  matches = [],
  current = null,
  onlySaved = false,
  limit = 40,
  prev,
  leads = {};
try {
  leads = JSON.parse(localStorage.getItem('niagara-leads-v1') || '{}') || {};
} catch {}
function persist(updateCount = true) {
  try {
    localStorage.setItem('niagara-leads-v1', JSON.stringify(leads));
  } catch {
    $('help').textContent = 'Storage unavailable. Export your leads before closing.';
  }
  if (updateCount) savedLabel();
}
function savedLabel() {
  $('saved').textContent = '★ Saved (' + Object.keys(leads).filter(id => byId.has(+id)).length + ')';
  $('saved').classList.toggle('active', onlySaved);
}
function fit(rows) {
  if (!rows.length) return;
  let b = L.latLngBounds([]);
  for (let d of rows) b.extend(d.box);
  map.fitBounds(b, {
    padding: [28, 28],
    maxZoom: 17,
    animate: false
  });
}
// Cache world-space paths at a fixed zoom. Leaflet moves the overlay during gestures.
const baseZoom = 16,
  project = pt => map.project(pt, baseZoom);
function layerPath(d, i) {
  if (d.paths[i]) return d.paths[i];
  const rings = d.geo[i];
  if (!rings?.length) return null;
  const path = new Path2D();
  function point(lat, lng, first) {
    const p = project([lat, lng]);
    if (first) path.moveTo(p.x, p.y);else path.lineTo(p.x, p.y);
  }
  for (const ring of rings) {
    visitRing(ring, point);
    path.closePath();
  }
  // Once projected, only the reusable path is needed for drawing and picking.
  d.geo[i] = null;
  return d.paths[i] = path;
}

// Bucket parcel bounds once. Picking still uses exact paths in reverse draw order.
const cells = new Map();
const cell = n => Math.floor(n * 100);
function indexBounds(rows) {
  for (const d of rows) {
    const b = d.box;
    for (let y = cell(b.getSouth()); y <= cell(b.getNorth()); y++) {
      for (let x = cell(b.getWest()); x <= cell(b.getEast()); x++) {
        const key = y * 40000 + x;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(d);
      }
    }
  }
}
let drawId = 0;
const canvas = L.DomUtil.create('canvas', 'leaflet-zoom-animated', map.getPanes().overlayPane);
canvas.style.pointerEvents = 'none';
const ctx = canvas.getContext('2d'),
  hover = L.tooltip({
    direction: 'top',
    offset: [0, -8]
  });
let origin,
  drawZoom,
  frame = 0,
  moving = false,
  inView = [],
  hovered;
function redraw() {
  if (!frame) frame = requestAnimationFrame(render);
}
function render() {
  frame = 0;
  if (moving) return;
  const size = map.getSize(),
    pad = size.multiplyBy(.16).round(),
    pos = pad.multiplyBy(-1);
  const ratio = Math.min(devicePixelRatio || 1, 2),
    dim = size.add(pad.multiplyBy(2));
  drawZoom = map.getZoom();
  origin = map.containerPointToLatLng(pos);
  const offset = map.containerPointToLayerPoint(pos);
  L.DomUtil.setPosition(canvas, offset);
  const width = Math.ceil(dim.x * ratio),
    height = Math.ceil(dim.y * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  } else ctx.clearRect(0, 0, width, height);
  canvas.style.width = dim.x + 'px';
  canvas.style.height = dim.y + 'px';
  const scale = map.getZoomScale(drawZoom, baseZoom),
    o = project(origin);
  ctx.setTransform(scale * ratio, 0, 0, scale * ratio, -o.x * scale * ratio, -o.y * scale * ratio);
  const bounds = map.getBounds().pad(.17);
  inView = matches.filter(d => d !== current && d.box.intersects(bounds));
  if (current) inView.push(current);
  ++drawId;
  inView.forEach((d, rank) => {
    d.drawId = drawId;
    d.rank = rank;
  });
  for (const i of [0, 1, 3, 4, 5, 6, 7, 8, 9, 2]) {
    if (!on[i]) continue;
    const [, color, opacity] = layers[i];
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = (i === 0 ? 1.25 : .65) / scale;
    for (const d of inView) {
      const p = layerPath(d, i);
      if (!p) continue;
      ctx.globalAlpha = opacity;
      ctx.fill(p, 'evenodd');
      if (i < 3) {
        ctx.globalAlpha = .9;
        ctx.stroke(p);
      }
    }
  }
  if (current) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#cb174c';
    ctx.lineWidth = 3 / scale;
    ctx.stroke(layerPath(current, 0));
  }
  ctx.resetTransform();
}
map.on('zoomanim', e => {
  if (!origin) return;
  const scale = map.getZoomScale(e.zoom, drawZoom);
  const dest = map.project(origin, e.zoom).subtract(map.project(e.center, e.zoom)).add(map.getSize().divideBy(2)).add(map.containerPointToLayerPoint([0, 0]));
  L.DomUtil.setTransform(canvas, dest, scale);
});
function hit(ll) {
  const bucket = cells.get(cell(ll.lat) * 40000 + cell(ll.lng));
  if (!bucket) return;
  const p = project(ll);
  let top;
  for (const d of bucket) {
    if (d.drawId !== drawId || top && d.rank <= top.rank || !d.box.contains(ll)) continue;
    if (d.paths.some((path, i) => on[i] && ctx.isPointInPath(path, p.x, p.y, 'evenodd'))) top = d;
  }
  return top;
}
function hideTip() {
  hover.remove();
  hovered = null;
  map.getContainer().style.cursor = '';
}
map.on('movestart zoomstart', () => {
  moving = true;
  hideTip();
});
map.on('moveend', () => {
  moving = false;
  if (!current && $('visible').checked) apply(false);else redraw();
});
map.on('resize', redraw);
map.on('mouseout', hideTip);
map.on('click', e => {
  const d = hit(e.latlng);
  if (d && d !== current) select(d);
});
let pending = false;
map.on('mousemove', e => {
  if (moving || pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    if (moving) return;
    const d = hit(e.latlng);
    if (!d) {
      if (hovered) hideTip();
      return;
    }
    if (hovered !== d) {
      hovered = d;
      map.getContainer().style.cursor = 'pointer';
      hover.setLatLng(e.latlng).setContent('<b>' + d.town + ' · M' + d.id + '</b><br>' + ac(d.wet) + ' wetland ac · ' + d.type + '<br>' + ac(d.areas[0]) + ' tree-covered ac · ' + owners[d.owner]).addTo(map);
    } else hover.setLatLng(e.latlng);
  });
});
let lookup;
async function ownership(d) {
  lookup?.abort();
  if (!d.source) return;
  const request = lookup = new AbortController(),
    timer = setTimeout(() => request.abort(), 10000);
  const box = $('historical');
  try {
    const params = new URLSearchParams({
      objectIds: d.source,
      outFields: 'OBJECTID_1,Owner,Full_Stree,StreetName,StreetType,StreetDir,Municipali,PropCode',
      returnGeometry: 'false',
      f: 'json'
    });
    const response = await fetch('https://services1.arcgis.com/d0ZCwU7eGKVeNiEE/ArcGIS/rest/services/Parcels_Cityview/FeatureServer/0/query?' + params, {
      signal: request.signal,
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    });
    const a = (await response.json()).features?.[0]?.attributes;
    if (!a || Number(a.OBJECTID_1) !== d.source) throw Error();
    if (current !== d || lookup !== request) return;
    box.replaceChildren();
    const parts = [a.Full_Stree, a.StreetName, a.StreetType, a.StreetDir].map(x => String(x || '').trim());
    const address = parts.filter(Boolean).join(' ');
    publicSearch(a, d, parts[1] && /^[1-9]/.test(parts[0]) ? address : '');
    for (const [key, v] of [['Recorded owner', a.Owner], ['Property address', address], ['Municipality', a.Municipali], ['Property code', a.PropCode]]) {
      const label = document.createElement('small'),
        val = document.createElement('strong');
      label.textContent = key;
      val.textContent = String(v ?? '').trim() || 'Not listed';
      box.append(label, val);
    }
  } catch {
    if (current === d && lookup === request) box.textContent = 'Assessment unavailable. Use the source link below.';
  } finally {
    clearTimeout(timer);
  }
}
setupLegend();
const row = (a, b) => '<div class="metric"><span>' + a + '</span><b>' + b + '</b></div>';
function select(d) {
  if (!current) prev = [map.getCenter(), map.getZoom(), $('list').scrollTop];
  current = d;
  $('finder').hidden = true;
  $('detail').hidden = false;
  $('panel').scrollTop = 0;
  let lat = d.lat,
    lon = d.lon,
    lead = leads[d.id];
  $('detail').innerHTML = '<div class="pair"><button id="back">← Results</button><button id="save">' + (lead ? '★ Remove parcel' : '☆ Save parcel') + '</button></div><h2>' + d.town + '</h2>M' + d.id + ' · ' + owners[d.owner] + ' · 2020 estimate' + '<div class="box"><b>' + ac(d.wet) + ' wetland acres</b> of ' + num(d.acres) + ' ac<br>' + d.type + ' · ' + (d.flag ? 'Provincial significance flagged' : 'Provincial status unconfirmed') + '</div>' + ecoPanel(d) + '<h3>Ownership & location</h3><div class=box><strong>NPCA assessment · February 2020</strong><div id=historical>' + (d.source ? 'Loading assessment…' : 'No unique assessment match.') + '</div><small>Historical record, not verified current title. Names may be abbreviated.</small></div>' + (d.source ? '<a target="_blank" rel="noopener" href="https://services1.arcgis.com/d0ZCwU7eGKVeNiEE/ArcGIS/rest/services/Parcels_Cityview/FeatureServer/0/query?objectIds=' + d.source + '&outFields=OBJECTID_1%2COwner%2CFull_Stree%2CMunicipali%2CPropCode&returnGeometry=false&f=html">Open NPCA record #' + d.source + ' ↗</a><br>' : 'Source ID ambiguous. Verify spatially.<br>') + '<div id="related"></div><a target="_blank" rel="noopener" href="https://www.onland.ca/ui/">Verify title via OnLand ↗</a><br><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lon + '">Parcel pin · ' + lat + ', ' + lon + ' ↗</a><small>Reference point only. Verify access and permission.</small>' + '<div id="research"></div><div id="notes"></div><h3>Parcel ecology</h3><small>Estimates for the whole property</small>' + row('Tree cover', d.trees + '%') + row('Deciduous cover', d.deciduous + '%') + row('Cropland', d.crop + '%') + row('Drainage', dr[d.drainage]) + row('Elevation', d.elevation + ' m') + row('Median slope', d.slope + '%') + row('Seasonal water · 2021', d.water + '%') + row('Parcel edge to road', d.road + ' m') + '<p><a href="https://npca.ca/services/permits" target="_blank" rel="noopener">Check NPCA restrictions ↗</a></p>';
  $('save').onclick = () => {
    if (leads[d.id]) {
      if (leads[d.id].note && !confirm('Remove this lead and its notes?')) return;
      delete leads[d.id];
    } else leads[d.id] = {
      stage: 'Research',
      note: ''
    };
    persist();
    notes(d);
  };
  $('back').onclick = back;
  notes(d);
  showResearch(d);
  ownership(d);
  if (map.getZoom() < 14 || !map.getBounds().contains(d.box)) fit([d]);
  redraw();
  $('help').textContent = 'M' + d.id + ' · Selected parcel outlined in red';
}
function notes(d) {
  let l = leads[d.id];
  $('save').textContent = l ? '★ Remove parcel' : '☆ Save parcel';
  $('notes').innerHTML = l ? '<h3>Parcel notes · saved locally</h3><select id="stage"><option>Research</option><option>Verify title</option><option>Contacted</option><option>Visit planned</option><option>Passed</option></select><textarea id="note" placeholder="Access, contact, next steps…" rows="3"></textarea>' : '';
  if (l) {
    $('stage').value = l.stage;
    $('note').value = l.note;
    $('stage').onchange = $('note').oninput = () => {
      l.stage = $('stage').value;
      l.note = $('note').value;
      persist(false);
    };
  }
}
function back() {
  lookup?.abort();
  current = null;
  $('finder').hidden = false;
  $('detail').hidden = true;
  $('help').textContent = 'Click a parcel or select a result to inspect it.';
  if (prev) map.setView(prev[0], prev[1], {
    animate: false
  });
  apply(false);
  $('list').scrollTop = prev?.[2] || 0;
}
function results() {
  $('list').innerHTML = matches.slice(0, limit).map((d, i) => '<button class="result" data-i="' + i + '"><strong>' + ac(d.wet) + ' wetland ac</strong><b>' + (leads[d.id] ? '★ ' : '') + d.town + '</b><small>' + d.type + ' · ' + owners[d.owner] + ' · ' + num(d.acres) + ' ac total' + (leads[d.id] ? ' · ' + leads[d.id].stage : '') + '</small></button>').join('') + (matches.length > limit ? '<button id="next">Load 40 more</button>' : '') || '<div class="empty">' + (onlySaved ? 'No saved parcels match. Click Saved again to browse.' : 'No parcels match. Reset filters or expand the map.') + '</div>';
  if ($('next')) $('next').onclick = () => {
    limit += 40;
    results();
  };
}
$('list').onclick = e => {
  let b = e.target.closest('[data-i]');
  if (b) select(matches[+b.dataset.i]);
};
function apply(recenter) {
  const val = k => $(k).value,
    t = val('town'),
    o = val('owner'),
    type = val('type'),
    s = val('sort'),
    b = map.getBounds();
  const min = +val('min'),
    max = val('max') === '' ? Infinity : +val('max'),
    trees = +val('tree'),
    [farm, near, flag, water, visible] = ['farm', 'near', 'flag', 'water', 'visible'].map(k => $(k).checked);
  matches = all.filter(d => (!onlySaved || leads[d.id]) && (!t || d.town === t) && (!o || d.owner === +o) && (!type || d.type === type) && d.wet >= min && d.wet <= max && d.trees >= trees && (!farm || d.crop >= 5) && (!near || d.road <= 100) && (!flag || !d.flag) && (!water || !d.water) && (!visible || d.box.intersects(b)));
  matches.sort((a, b) => (b[s] - a[s]) * (s === 'road' ? -1 : 1));
  limit = 40;
  $('count').innerHTML = '<b>' + num(matches.length) + '</b> parcels · <b>' + num(Math.round(matches.reduce((v, d) => v + d.wet, 0))) + '</b> wetland ac';
  document.querySelectorAll('[data-min]').forEach(el => el.classList.toggle('active', +el.dataset.min === +val('min') && !val('max')));
  results();
  $('list').scrollTop = 0;
  if (recenter && !$('visible').checked) fit(matches);
  redraw();
}
function reset(saved = false) {
  if (current) back();
  onlySaved = saved;
  savedLabel();
  for (let id of ['town', 'min', 'max', 'type', 'tree']) $(id).value = '';
  for (let id of ['farm', 'near', 'flag', 'water', 'visible']) $(id).checked = false;
  $('owner').value = saved ? '' : '1';
  $('sort').value = 'wet';
  apply(true);
}
$('saved').onclick = () => reset(!onlySaved);
$('reset').onclick = () => reset();
$('fit').onclick = () => fit(matches);
$('region').onclick = () => fit(all);
$('more').onclick = () => {
  $('extra').hidden = !$('extra').hidden;
  $('more').textContent = $('extra').hidden ? 'Ecology +' : 'Done';
};
$('chips').onclick = e => {
  if (e.target.dataset.min != null) {
    $('min').value = e.target.dataset.min;
    $('max').value = '';
    apply(false);
  }
};
$('finder').oninput = e => {
  if (e.target.matches('input,select')) apply(e.target.id === 'town');
};
$('info').onclick = () => $('about').showModal();
$('close').onclick = () => $('about').close();
document.onkeydown = e => {
  if (e.key === 'Escape' && !$('layerMenu').hidden) {
    $('layerMenu').hidden = true;
    syncLegend();
  } else if (e.key === 'Escape' && current && !$('about').open) back();
};
$('export').onclick = () => {
  let rows = [['Map ID', 'Municipality', 'Ownership estimate 2020', 'NPCA ID', 'Wetland type', 'Wetland acres', 'Parcel acres', 'Elevation m', 'Seasonal water %', 'Trees %', 'Deciduous %', 'Crop %', 'Road gap m', 'Drainage', 'Slope %', 'Provincial flag', 'Reference latitude', 'Reference longitude', 'Stage', 'Notes', '2020 property code', 'Historical farm use', 'Same recorded name parcel IDs', 'Group wetland ac without overlaps', 'First business match (unverified)', 'Listing category', 'Match evidence', 'Listed business address', 'Listed phone', 'Listed email', 'Website or profile', 'Source', 'Source URL', 'Overture ID', 'Largest woodland patch ac', 'Tree-covered wetland ac', 'Tree cover outside wetlands ac', ...layers.slice(3).map(l => l[0] + ' ac')], ...matches.map(d => ['M' + d.id, d.town, owners[d.owner], d.source, d.type, d.wet, d.acres, d.elevation, d.water, d.trees, d.deciduous, d.crop, d.road, dr[d.drainage], d.slope, d.flag, d.lat, d.lon, leads[d.id]?.stage, leads[d.id]?.note, ...exportResearch(d), d.patch, d.inside, +Math.max(0, d.areas[0] - d.inside).toFixed(5), ...d.areas])];
  let a = document.createElement('a');
  a.download = 'niagara-wetland-parcels.csv';
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(v => '"' + (typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" : "") + String(v ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n')], {
    type: 'text/csv'
  }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
async function init() {
  const snapshot = await loadSnapshot();
  all = snapshot.rows;
  parcelData = snapshot.research;
  for (const [, rings] of snapshot.towns) {
    const polygons = rings.map(ring => {
      const points = [];
      visitRing(ring, (lat, lng) => points.push([lat, lng]));
      return points;
    });
    L.polygon(polygons, {
      color: '#456157',
      weight: 1,
      dashArray: '5 5',
      fill: false,
      interactive: false
    }).addTo(map);
  }
  indexBounds(all);
  indexParcels(all);
  for (const key of ['town', 'type']) {
    for (const value of [...new Set(all.map(d => d[key]))].sort()) $(key).add(new Option(value, value));
  }
  reset();
}
const ready = init();
ready.catch(e => {
  $('count').textContent = 'Could not load parcel data. Open in a current browser and reload.';
  console.error(e);
});
