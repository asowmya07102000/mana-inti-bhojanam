// Address picker: a map with a fixed centre pin (like delivery apps), "use my current location",
// automatic area/pincode lookup, and the flat / building / street / area / landmark / pincode fields.
// Usage: container.innerHTML = addressFieldsHTML('k', addr); mountAddressPicker('k', addr);  …  readAddress('k')

const PICK = {}; // per-form state: { map, lat, lng, accuracy, located, auto: {field: lastAutoValue} }
const DEFAULT_CENTER = [17.385, 78.4867]; // Hyderabad

function addressFieldsHTML(k, a = {}) {
  const v = (x) => esc(a[x] || '');
  return `
    <div class="loc-box">
      <div class="map-wrap" id="${k}MapWrap">
        <div class="map" id="${k}Map" role="application" aria-label="Map: move it so the pin sits on your building"></div>
        <div class="map-pin" aria-hidden="true"><svg viewBox="0 0 40 52" width="40" height="52"><path d="M20 51s17-17.3 17-30A17 17 0 0 0 3 21c0 12.7 17 30 17 30z" fill="#b3261e"/><circle cx="20" cy="20" r="7" fill="#fff"/></svg><i></i></div>
        <div class="map-tip" id="${k}Tip">Move the map to put the pin on your door</div>
        <button type="button" class="locate-btn" id="${k}Locate"><span class="locate-ico" aria-hidden="true"></span>Use my current location</button>
      </div>
      <p class="loc-found" id="${k}Found" aria-live="polite">${a.lat ? `📍 Pinned${a.located ? ': ' + esc(a.located) : ''}` : '📍 Tap “Use my current location” or drag the map.'}</p>
    </div>
    <div class="form-row">
      <div class="field"><label for="${k}Flat">Flat / house no. *</label><input id="${k}Flat" maxlength="60" value="${v('flat') || (a.flat === undefined ? v('line1') : '')}" placeholder="e.g. Flat 302 or H.No 4-12" autocomplete="address-line1"></div>
      <div class="field"><label for="${k}Bldg">Building / apartment</label><input id="${k}Bldg" maxlength="80" value="${v('building')}" placeholder="e.g. Sai Residency"></div>
    </div>
    <div class="field"><label for="${k}Street">Street / road</label><input id="${k}Street" maxlength="100" value="${v('street')}" placeholder="e.g. Road No 5" autocomplete="address-line2"></div>
    <div class="form-row">
      <div class="field"><label for="${k}Area">Area / locality *</label><input id="${k}Area" maxlength="80" value="${v('area')}" placeholder="e.g. Kukatpally"></div>
      <div class="field"><label for="${k}Land">Landmark</label><input id="${k}Land" maxlength="100" value="${v('landmark')}" placeholder="e.g. Near Ganesh temple"></div>
    </div>
    <div class="form-row">
      <div class="field"><label for="${k}City">City</label><input id="${k}City" maxlength="60" value="${v('city') || 'Hyderabad'}" autocomplete="address-level2"></div>
      <div class="field"><label for="${k}Pin">Pincode *</label><input id="${k}Pin" inputmode="numeric" maxlength="6" value="${v('pincode')}" placeholder="500072" autocomplete="postal-code"></div>
    </div>`;
}

function readAddress(k) {
  const g = (id) => ($('#' + k + id)?.value || '').trim();
  const st = PICK[k] || {};
  return { flat: g('Flat'), building: g('Bldg'), street: g('Street'), area: g('Area'), landmark: g('Land'), city: g('City'), pincode: g('Pin'),
    lat: st.lat ?? null, lng: st.lng ?? null, accuracy: st.accuracy ?? null, located: st.located || '' };
}

function mountAddressPicker(k, a = {}) {
  if (PICK[k]?.map) { try { PICK[k].map.remove(); } catch {} } // a redrawn form replaces its old map
  const st = PICK[k] = { lat: a.lat ?? null, lng: a.lng ?? null, accuracy: a.accuracy ?? null, located: a.located || '', auto: {} };
  const wrap = $('#' + k + 'MapWrap');
  const setFound = (t) => { const f = $('#' + k + 'Found'); if (f) f.textContent = t; };
  if (!window.L || window.NO_MAP) {
    // no map here (e.g. the preview): typing the address still works
    wrap.classList.add('no-map');
    wrap.innerHTML = `<div class="map-off">🗺️ The map and current location work on the live site.<br>Type your address below.</div>`;
    return;
  }
  const start = st.lat != null ? [st.lat, st.lng] : DEFAULT_CENTER;
  const map = L.map(k + 'Map', { zoomControl: true, attributionControl: true }).setView(start, st.lat != null ? 18 : 12);
  st.map = map;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  let accCircle = null, geoTimer = null, userMoved = false;
  setTimeout(() => map.invalidateSize(), 60);

  // fill a field from the lookup unless the customer has typed something else in it
  const autofill = (id, val) => {
    const el = $('#' + k + id);
    if (!el || !val) return;
    if (!el.value.trim() || el.value.trim() === st.auto[id]) { el.value = val; st.auto[id] = val; }
  };
  const lookup = () => {
    clearTimeout(geoTimer);
    geoTimer = setTimeout(async () => {
      try {
        const r = await api(`/api/geo/reverse?lat=${st.lat.toFixed(6)}&lng=${st.lng.toFixed(6)}`);
        if (!r.place) return;
        const p = r.place;
        st.located = p.display || '';
        setFound(`📍 ${p.display || 'Location pinned'}${st.accuracy ? ` · accurate to about ${st.accuracy} m` : ''}`);
        autofill('Area', p.area); autofill('Street', p.street); autofill('Pin', p.pincode); autofill('City', p.city); autofill('Bldg', p.building);
      } catch { /* lookup is optional */ }
    }, 600);
  };
  map.on('dragstart', () => { userMoved = true; });
  map.on('moveend', () => {
    if (!userMoved && st.lat == null) return; // ignore the initial city view
    const c = map.getCenter();
    st.lat = c.lat; st.lng = c.lng;
    if (userMoved) { st.accuracy = null; if (accCircle) { accCircle.remove(); accCircle = null; } }
    const tip = $('#' + k + 'Tip'); if (tip) tip.hidden = true;
    setFound('📍 Finding the address…');
    lookup();
  });

  const btn = $('#' + k + 'Locate');
  const locate = (auto) => {
    if (!navigator.geolocation) { setFound('Your browser can’t share location. Drag the map to your building instead.'); return; }
    if (!btn.isConnected) return;
    btn.disabled = true; btn.classList.add('busy'); setFound('📍 Getting your location…');
    navigator.geolocation.getCurrentPosition((pos) => {
      btn.disabled = false; btn.classList.remove('busy');
      const { latitude, longitude, accuracy } = pos.coords;
      st.accuracy = Math.round(accuracy); userMoved = false;
      if (accCircle) accCircle.remove();
      accCircle = L.circle([latitude, longitude], { radius: Math.min(accuracy, 300), color: '#b3261e', weight: 1, fillOpacity: 0.08 }).addTo(map);
      st.lat = latitude; st.lng = longitude;
      map.setView([latitude, longitude], accuracy > 100 ? 16 : 18);
      lookup();
      if (accuracy > 100) toast(`Location is approximate (about ${Math.round(accuracy)} m). Drag the map so the pin sits on your building.`);
    }, (err) => {
      btn.disabled = false; btn.classList.remove('busy');
      if (auto) { setFound('📍 Tap “Use my current location” or drag the map.'); return; }
      setFound(err.code === 1
        ? 'Location permission is off. Allow location for this site in your browser settings, or drag the map to your building.'
        : 'Couldn’t get your location. Drag the map so the pin sits on your building.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };
  btn.onclick = () => locate(false);
  if (st.lat == null) locate(true); // ask straight away, like delivery apps do
}
