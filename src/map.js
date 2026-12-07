import * as Leaflet from 'https://unpkg.com/leaflet@1.9.4/dist/leaflet-src.esm.js';
import { escapeSheetText } from './main.js';
import { buildCategoryIconHtml, buildCategoryColorStyleHtml } from './icons.js';

const CAMPUS_CENTER = [42.4477, -76.4823]; // for when map first loads

const PIN_SIZE = 30;
const PIN_SIZE_PHONE = 24;

let map;
let pins;
let userDot;
let openPopup = null; // popup that's open right now
const pinByLocation = new Map(); // location -> pin

export function initMap(el) {
  map = Leaflet.map(el).setView(CAMPUS_CENTER, 15);
  Leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: 'ENGRC 3500 Team 4',
  }).addTo(map);
  pins = Leaflet.layerGroup().addTo(map);

  // Add user location
  map.on('locationfound', (e) => {
    if (userDot) {
      userDot.setLatLng(e.latlng);
    } else {
      userDot = Leaflet.circleMarker(e.latlng, {
        radius: 8,
        color: '#fff',
        weight: 3,
        fillColor: '#1a73e8',
        fillOpacity: 1,
        interactive: false,
      }).addTo(map);
    }
    map.setView(e.latlng, Math.max(map.getZoom(), 17));
  });

  map.on('locationerror', () => {
    alert('Location fetch failed');
  });

  map.on('popupopen', (e) => {
    el.classList.add('popup-open');
    openPopup = e.popup;
    fitPopupToMap(e.popup);
  });

  map.on('popupclose', () => {
    el.classList.remove('popup-open');
    openPopup = null;
  });

  // refit open popup when map size changes (list opened/closed on phone, window resized)
  map.on('resize', () => {
    if (openPopup) {
      fitPopupToMap(openPopup);
    }
  });
}

// size popup to the map, pin goes near the bottom so the popup has room above it
function fitPopupToMap(popup) {
  const size = map.getSize();
  const pinY = size.y - 60;

  let width;
  let tallest;
  if (isPhoneScreen()) {
    width = size.x - 76;
    tallest = 480;
  } else {
    width = Math.min(400, size.x - 76);
    tallest = 480;
  }
  popup.options.minWidth = width;
  popup.options.maxWidth = width;
  popup.options.maxHeight = Math.min(tallest, pinY - 80);
  popup.update();

  const pinPoint = map.latLngToContainerPoint(popup.getLatLng());
  const target = Leaflet.point(size.x / 2, pinY);
  map.panBy(pinPoint.subtract(target));
}

export function locateUser() {
  map.locate({ enableHighAccuracy: true });
}

// Resize map when container changes (e.g. open location list on movile)
export function resizeMap() {
  map.invalidateSize();
}

export function showPins(locations) {
  pins.clearLayers();
  pinByLocation.clear();

  const byPoint = new Map();
  for (const place of locations) {
    if (place.lat == null || place.lng == null) {
      continue;
    }
    const key = place.lat + ',' + place.lng;
    if (!byPoint.has(key)) {
      byPoint.set(key, []);
    }
    byPoint.get(key).push(place);
  }

  for (const group of byPoint.values()) {
    const pin = Leaflet.marker([group[0].lat, group[0].lng], { icon: createPinIcon(group) });

    pin.bindPopup(() => buildPopupHtml(group), {
      autoPan: false,
    });
    pin.addTo(pins);

    for (const place of group) {
      pinByLocation.set(place, pin);
    }
  }
}

// open pin's popup
export function openLocation(place) {
  const pin = pinByLocation.get(place);
  if (pin) {
    pin.openPopup();
  }
}

function createPinIcon(group) {
  const categories = [];
  for (const place of group) {
    if (!categories.includes(place.category)) {
      categories.push(place.category);
    }
  }

  let dots = '';
  for (const category of categories) {
    dots += `<span class="pin-dot"${buildCategoryColorStyleHtml(category)}>${buildCategoryIconHtml(category)}</span>`;
  }

  const size = getPinSize();
  const width = size * categories.length;
  return Leaflet.divIcon({
    className: 'pin',
    html: dots,
    iconSize: [width, size],
    iconAnchor: [width / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function getPinSize() {
  if (isPhoneScreen()) {
    return PIN_SIZE_PHONE;
  }
  return PIN_SIZE;
}

function isPhoneScreen() {
  return window.matchMedia('(max-width: 800px)').matches;
}

function buildPopupHtml(group) {
  const lat = group[0].lat;
  const lng = group[0].lng;
  const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;

  let items = '';
  for (const place of group) {
    const category = place.category;
    items += `
      <li>
        <p class="popup-category">${buildCategoryIconHtml(category)}${escapeSheetText(category.title)}</p>
        <h2>${escapeSheetText(place.name)}</h2>
        <p class="row-subtitle">${escapeSheetText(place.address)}</p>
        ${buildSectionHtml('About this location', place.notes)}
        ${buildSectionHtml('About ' + category.title, category.about)}
        ${buildLinksHtml(place.links.concat(category.links))}
      </li>`;
  }

  return `
    <div class="popup">
      <ul class="popup-spots">${items}</ul>
      <a class="maps-button" href="${mapsUrl}" target="_blank" rel="noopener">
        Open in Google Maps
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M15 3h6v6" />
          <path d="M10 14 21 3" />
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        </svg>
      </a>
    </div>`;
}

function buildSectionHtml(heading, paragraphs) {
  if (paragraphs.length === 0) {
    return '';
  }
  let html = `<h3>${escapeSheetText(heading)}</h3>`;
  for (const p of paragraphs) {
    html += `<p>${escapeSheetText(p)}</p>`;
  }
  return html;
}

function buildLinksHtml(links) {
  if (links.length === 0) {
    return '';
  }
  const shownUrls = [];
  let html = '<div class="popup-links">';
  for (const link of links) {
    if (shownUrls.includes(link.url)) {
      continue;
    }
    shownUrls.push(link.url);

    html += `
      <a class="popup-link" href="${escapeSheetText(link.url)}" target="_blank" rel="noopener">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
          <path d="M2 12h20" />
        </svg>
        ${escapeSheetText(getWebsiteName(link.url))}
      </a>`;
  }
  html += '</div>';
  return html;
}

// turns "https://www.terracycle.com/en-US/" into "terracycle.com"
function getWebsiteName(url) {
  let name;
  try {
    name = new URL(url).hostname;
  } catch (error) {
    return url;
  }
  if (name.startsWith('www.')) {
    name = name.slice(4);
  }
  return name;
}
