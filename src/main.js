import { loadSheet } from './sheet.js';
import { initMap, showPins, openLocation, locateUser, resizeMap } from './map.js';
import { buildCategoryIconHtml } from './icons.js';

const filters = document.getElementById('filters');
const search = document.getElementById('search-input');
const locateButton = document.getElementById('locate');
const list = document.getElementById('list');
const sidebar = document.getElementById('sidebar');
const toggle = document.getElementById('sheet-toggle');
const filterToggle = document.getElementById('filter-toggle');
const filterPanel = document.getElementById('filter-panel');
const filterCount = document.getElementById('filter-count');
const filterClear = document.getElementById('filter-clear');
const headerLinks = document.getElementById('header-links');
const menuButton = document.getElementById('menu-button');
const linkList = document.getElementById('link-list');

const selected = new Set();
const openInfo = new Set(); // categories with their info showing

initMap(document.getElementById('map'));
const { categories, locations } = await loadSheet();
locations.sort((a, b) => a.name.localeCompare(b.name)); // optional sort by alphabetical order, can remove later to keep google sheet
render();

function render() {
  const visible = visibleLocations();
  showPins(visible);
  renderCategoryFilters();
  renderLocationList(visible);

  // Update "[X] Locations" text
  if (visible.length === 1) {
    toggle.textContent = '1 location';
  } else {
    toggle.textContent = visible.length + ' locations';
  }

  // number of filters on, next to "Filter"
  filterCount.textContent = selected.size;
  if (selected.size > 0) {
    filterCount.classList.add('on');
  } else {
    filterCount.classList.remove('on');
  }
}

function visibleLocations() {
  const query = search.value.toLowerCase().trim();
  const res = [];
  // build locations text, then filter
  for (const place of locations) {
    if (selected.size > 0 && !selected.has(place.category.title)) {
      continue;
    }
    // add name and address
    let text = place.name + '\n' + place.address;
    for (const note of place.notes) {
      text += '\n' + note;
    }
    // add category title
    text += '\n' + place.category.title;
    text = text.toLowerCase();


    if (query !== '' && !text.includes(query)) {
      continue;
    }
    res.push(place);
  }

  return res;
}

function renderCategoryFilters() {
  // generate HTML body for filter buttons, customize later
  filters.innerHTML = '';

  // One button per category from category sheet
  for (const category of categories) {
    const button = document.createElement('button');
    button.className = 'filter';
    button.innerHTML = buildCategoryIconHtml(category) + escapeSheetText(category.title);
    if (selected.has(category.title)) {
      button.classList.add('selected');
    }
    // click to toggle on/off
    button.onclick = () => {
      if (selected.has(category.title)) {
        selected.delete(category.title);
      } else {
        selected.add(category.title);
      }
      // re-render after toggle
      render();
    };
    filters.append(button);

    // info button, shows the category's about text underneath
    const infoButton = document.createElement('button');
    infoButton.className = 'filter-info';
    infoButton.setAttribute('aria-label', 'About ' + category.title);
    infoButton.setAttribute('aria-expanded', openInfo.has(category.title));
    infoButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>`;
    infoButton.onclick = () => {
      if (openInfo.has(category.title)) {
        openInfo.delete(category.title);
      } else {
        openInfo.add(category.title);
      }
      renderCategoryFilters();
    };
    filters.append(infoButton);

    if (openInfo.has(category.title)) {
      const info = document.createElement('div');
      info.className = 'filter-blurb';
      info.innerHTML = buildCategoryInfoHtml(category);
      filters.append(info);
    }
  }
}

// about text and links for a category, from the category sheet
function buildCategoryInfoHtml(category) {
  if (category.about.length === 0 && category.links.length === 0) {
    return '<p class="blurb-empty">No details for this category yet.</p>';
  }
  let html = '';
  for (const line of category.about) {
    html += `<p>${escapeSheetText(line)}</p>`;
  }
  for (const link of category.links) {
    html += `<a href="${escapeSheetText(link.url)}" target="_blank" rel="noopener">${escapeSheetText(link.text)} ↗</a>`;
  }
  return html;
}

// List of locations, grouped by exact match on name if found
function renderLocationList(visible) {
  list.innerHTML = '';

  const groups = new Map();
  for (const place of visible) {
    if (!groups.has(place.name)) {
      groups.set(place.name, []);
    }
    groups.get(place.name).push(place);
  }

  for (const [name, group] of groups) {
    if (group.length === 1) {
      list.append(createLocationButton(name, group[0]));
      continue;
    }
    // details tag for expanding a group of multiple locations
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.innerHTML = `<span class="row-title">${escapeSheetText(name)}</span><span class="row-subtitle">${group.length} locations</span>`;
    details.append(summary);
    for (const place of group) {
      details.append(createLocationButton(place.category.title, place));
    }
    list.append(details);
  }
}
// render location button to request location
function createLocationButton(title, place) {
  const button = document.createElement('button');
  button.className = 'row';
  button.innerHTML = `<span class="row-title">${escapeSheetText(title)}</span><span class="row-subtitle">${escapeSheetText(place.address)}</span>`;
  button.onclick = () => openLocation(place);
  return button;
}
locateButton.onclick = () => {
  locateUser();
};

// misc event listeners
search.oninput = () => {
  render();
};

search.onkeydown = (e) => {
  if (e.key === 'Escape') {
    search.value = '';
    render();
  }
};

toggle.onclick = () => {
  sidebar.classList.toggle('open');
  resizeMap();
};

// filter dropdown
filterToggle.onclick = () => {
  filterPanel.classList.toggle('open');
  filterToggle.classList.toggle('open');
};

filterClear.onclick = () => {
  selected.clear();
  render();
};

// header links, each opens its panel
for (const link of document.querySelectorAll('.header-link')) {
  link.onclick = () => {
    const panel = document.getElementById(link.dataset.panel);
    const wasOpen = panel.classList.contains('open');
    // close the menu and any other panel first
    for (const open of headerLinks.querySelectorAll('.open')) {
      open.classList.remove('open');
    }
    if (!wasOpen) {
      panel.classList.add('open');
      link.classList.add('open');
    }
  };
}

// phone only: menu with the header links
menuButton.onclick = () => {
  const wasOpen = menuButton.classList.contains('open');
  for (const open of headerLinks.querySelectorAll('.open')) {
    open.classList.remove('open');
  }
  if (!wasOpen) {
    menuButton.classList.add('open');
    linkList.classList.add('open');
  }
};

// click outside or Escape closes the dropdowns
document.onpointerdown = (e) => {
  if (!filterPanel.contains(e.target) && !filterToggle.contains(e.target)) {
    filterPanel.classList.remove('open');
    filterToggle.classList.remove('open');
  }
  if (!headerLinks.contains(e.target)) {
    for (const open of headerLinks.querySelectorAll('.open')) {
      open.classList.remove('open');
    }
  }
};

document.onkeydown = (e) => {
  if (e.key === 'Escape') {
    filterPanel.classList.remove('open');
    filterToggle.classList.remove('open');
    for (const open of headerLinks.querySelectorAll('.open')) {
      open.classList.remove('open');
    }
  }
};

// make sheet text safe to put inside HTML
export function escapeSheetText(text) {
  if (text == null) {
    return '';
  }
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
