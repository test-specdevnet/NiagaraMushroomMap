'use strict';

const byId = new Map(),
  related = new Map();
function indexParcels(rows) {
  for (const d of rows) byId.set(d.id, d);
  parcelData.groups.forEach((ids, i) => {
    const rows = ids.map(id => byId.get(id)).filter(Boolean).sort((a, b) => b.wet - a.wet);
    const group = {
      rows,
      acres: parcelData.areas[i]
    };
    for (const d of rows) related.set(d.id, group);
  });
}
const farmTypes = {
  200: 'Farm land without buildings',
  201: 'Farm with residence',
  210: 'Farm with outbuildings',
  211: 'Farm with residence and outbuildings',
  220: 'Farm with commercial activity',
  221: 'Farm with commercial activity',
  222: 'Farm with winery',
  223: 'Grain or feed operation',
  228: 'Farm with gravel pit',
  230: 'Intensive farm',
  231: 'Intensive farm',
  232: 'Greenhouse operation',
  233: 'Swine operation',
  234: 'Poultry operation',
  235: 'Agricultural research',
  260: 'Partly farmed land',
  261: 'Partly farmed land',
  262: 'Partly farmed land'
};
const listingsFor = d => parcelData.contacts[d.id] || [];
function matchReason(mask) {
  return [mask & 4 ? 'Recorded business name' : '', mask & 2 ? 'Street address' : '', mask & 1 ? 'Map point inside parcel' : ''].filter(Boolean).join(' + ');
}
function node(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function external(parent, title, url) {
  if (!/^(https?:\/\/|tel:|mailto:)/i.test(url)) return;
  const a = node(parent, 'a', title);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function relatedPanel(d) {
  const root = $('related'),
    g = related.get(d.id);
  if (!g) {
    node(root, 'small', 'No other wetland parcel linked by recorded name.');
    return;
  }
  const details = node(root, 'details', null, 'recordGroup');
  node(details, 'summary', 'Same name in 2020 · ' + g.rows.length + ' parcels · ' + ac(g.acres) + ' wetland ac');
  node(details, 'small', 'Same recorded name in 2020, including this parcel across all municipalities. Overlaps counted once. Names may be shared or abbreviated.');
  for (const other of g.rows) {
    const b = node(details, 'button', other.town + ' · M' + other.id + ' · ' + ac(other.wet) + ' ac');
    b.disabled = other === d;
    b.onclick = () => {
      select(other);
      fit([other]);
      $('related').querySelector('details').open = true;
    };
  }
}
function showBusiness(parent, r) {
  const [name, category, address, tel, email, web, source, url, mask, status, checked, id] = r;
  const card = node(parent, 'article', null, 'listing');
  node(card, 'strong', name);
  node(card, 'div', category.replaceAll('_', ' '));
  node(card, 'small', matchReason(mask) + (mask === 1 ? ' only' : mask === 4 ? ' only · site unconfirmed' : ''));
  if (address) {
    node(card, 'small', 'Listed business address');
    external(card, address, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address + ', Canada'));
  }
  if (tel) external(card, tel, 'tel:' + tel.replace(/[^+0-9]/g, ''));
  if (email) external(card, email, 'mailto:' + encodeURIComponent(email));
  if (web) external(card, /facebook\.com|instagram\.com/i.test(web) ? 'Business profile ↗' : 'Website ↗', web);
  if (checked) node(card, 'small', 'Business website lists this ' + checked + '.');
  const src = node(card, 'details');
  node(src, 'summary', 'Source · ' + source);
  external(src, id ? 'Open listing location ↗' : 'Open source record ↗', url);
  if (id) node(src, 'small', 'Overture Places · Dec 2026 · ' + id);
  if (status === 'open') node(src, 'small', 'Directory status was open when published.');
}
function showResearch(d) {
  relatedPanel(d);
  const root = $('research'),
    code = parcelData.codes[d.id],
    list = listingsFor(d);
  const ag = list.filter(r => /^(farm|winery|vineyard|orchard|greenhouse|poultry_farm|dairy_farm|urban_farm|agriculture|farmyard|plant_nursery|equestrian_facility)$/.test(r[1]) && r[8] !== 4);
  node(root, 'h3', 'Agricultural use');
  node(root, 'div', farmTypes[code] || 'No farm classification identified');
  if (code) external(root, '2020 property code ' + code + ' ↗', 'https://www.mpac.ca/en/PropertyTypes/FindYourPropertyType/Propertycodes');
  node(root, 'small', d.crop + '% mapped cropland in 2021 · ' + num(d.crop * d.acres / 100) + ' ac estimated across the property.');
  if (ag.length) node(root, 'p', 'Possible operator' + (ag.length > 1 ? 's' : '') + ' · ' + ag.map(v => v[0]).join(', '));
  node(root, 'h3', 'Business contacts');
  if (!list.length) node(root, 'div', 'No matching public listing found.');else {
    node(root, 'small', 'Directory matches only. Confirm who operates the site and where to send mail.');
    showBusiness(root, list[0]);
    if (list.length > 1) {
      const more = node(root, 'details');
      node(more, 'summary', 'Other matches (' + (list.length - 1) + ')');
      for (const r of list.slice(1)) showBusiness(more, r);
    }
  }
  const check = node(root, 'details', null, 'checks');
  node(check, 'summary', 'Check other public sources');
  node(check, 'div', null, 'queries').id = 'queries';
  external(check, 'Niagara Business Directory ↗', 'https://niagaracanada.com/niagara-advantage/niagara-business-directory/');
  node(check, 'small', 'Search links share the displayed business or address with the search provider only when opened.');
}
function publicSearch(a, d, address) {
  const holder = $('queries'),
    name = String(a.Owner || '').trim();
  const search = (label, q) => external(holder, label + ' ↗', 'https://www.google.com/search?q=' + encodeURIComponent(q));
  if (/\b(inc|limited|ltd|corp|corporation|farms|vineyards|orchards|greenhouses|winery|llc)\b/i.test(name) && !/[;@]/.test(name)) {
    search('Find the recorded business', '"' + name + '" Niagara Ontario contact');
    if (address) search('Search name and property', '"' + name + '" "' + address + '" Ontario');
  }
  if (address) search('Find businesses at this address', '"' + address + '" ' + d.town + ' Ontario farm business contact');
}
function exportResearch(d) {
  const g = related.get(d.id),
    r = listingsFor(d)[0],
    code = parcelData.codes[d.id];
  return [code, farmTypes[code] || '', g?.rows.map(x => 'M' + x.id).join(' ') || '', g?.acres ?? '', ...(r ? [r[0], r[1], matchReason(r[8]), r[2], r[3], r[4], r[5], r[6], r[7], r[11]] : Array(10).fill(''))];
}
