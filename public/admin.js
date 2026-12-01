const $ = (s) => document.querySelector(s);
const root = $('#root');
$('#brandMark').innerHTML = BRAND_MARK;
const A = { subs: [], customers: [], cq: '', tab: 'dash', tomorrow: null, settings: null, menuDate: null, items: [], note: '', published: false, recent: [], orderDate: null, orders: [], dirty: false };
const aapi = (p, o = {}) => api(p, { ...o, admin: true });

const QUICK = [
  ['Tomato Dal', 'dal'], ['Dal Fry', 'dal'], ['Palakura Pappu', 'dal'], ['Sambar', 'sambar'], ['Rasam', 'rasam'],
  ['Tomato Rasam', 'rasam'], ['Bendakaya Fry', 'curry'], ['Aloo Fry', 'curry'], ['Cabbage Poriyal', 'curry'],
  ['Beans Curry', 'curry'], ['Vankaya Curry', 'curry'], ['Mixed Veg Curry', 'curry'], ['Mango Chutney', 'chutney'], ['Sweet Chutney', 'chutney'],
  ['Gongura Pickle', 'chutney'], ['Coconut Chutney', 'chutney'], ['White Rice', 'rice'], ['Jeera Rice', 'rice'],
  ['Chapati', 'roti'], ['Curd', 'curd'], ['Payasam', 'sweet'], ['Papad', 'side'],
];

async function boot() {
  if (!localStorage.getItem('ak_admin')) return renderLogin();
  try {
    const o = await aapi('/api/admin/overview');
    A.tomorrow = o.tomorrow; A.settings = o.settings; A.customerCount = o.customers; A.now = o.now;
    A.menuDate ||= o.tomorrow; A.orderDate ||= o.tomorrow;
    $('#brandName').textContent = o.settings.kitchenName;
    $('#logout').classList.remove('hidden');
    await loadMenu(); await loadOrders(); A.menuPublished = A.published;
    await loadActivity(true);
    render();
    setInterval(pollActivity, 15000);
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem('ak_admin'); renderLogin(); } else toast(e.message, true);
  }
}
$('#logout').onclick = () => { localStorage.removeItem('ak_admin'); location.reload(); };

// ---------------- NEW-ORDER ALERTS ----------------
// The dashboard checks for new activity every 15 seconds. New orders pop up on screen,
// play a chime and (if allowed) show a phone/computer notification.
A.events = []; A.since = 0; A.unseen = 0;
const EVENT_ICON = { order: '🛒', order_change: '✏️', order_cancel: '❌', plan_start: '🗓', plan_skip: '⏸', plan_change: '➕', signup: '👋' };
let audioCtx = null;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175].forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * 0.18;
      o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.4);
    });
  } catch {}
}
async function loadActivity(initial) {
  try {
    const r = await aapi('/api/admin/activity?since=' + A.since);
    const fresh = r.events.filter((e) => !A.events.some((x) => x.id === e.id));
    A.events = A.events.concat(fresh).slice(-60);
    if (A.events.length) A.since = A.events[A.events.length - 1].at;
    return initial ? [] : fresh;
  } catch { return []; }
}
async function pollActivity() {
  const fresh = await loadActivity(false);
  if (!fresh.length) return;
  const important = fresh.filter((e) => ['order', 'order_change', 'order_cancel', 'plan_start', 'plan_skip', 'plan_change'].includes(e.type));
  if (important.length) {
    A.unseen += important.length;
    document.title = `(${A.unseen}) New orders · Kitchen`;
    const e = important[important.length - 1];
    toast(`${EVENT_ICON[e.type] || '🔔'} ${e.name}: ${e.text}`);
    chime();
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(`${EVENT_ICON[e.type] || '🔔'} ${e.name}`, { body: e.text, icon: 'logo-128.png', tag: e.id }); } catch {}
    }
  }
  if (A.tab === 'orders' || A.tab === 'dash') { await loadOrders(); render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { A.unseen = 0; document.title = 'Kitchen Dashboard'; } });
function alertsBar() {
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  if (perm === 'granted') return '';
  return `<div class="alert-bar"><span>🔔 Get an alert with sound when a new order comes in.</span>
    ${perm === 'denied' ? '<small>Notifications are blocked for this site. Allow them in your browser settings. Sound alerts still work while this page is open.</small>'
      : `<button class="btn btn-primary btn-sm" id="enableAlerts">${perm === 'unsupported' ? 'Turn on sound alerts' : 'Turn on order alerts'}</button>`}</div>`;
}
function bindAlerts() {
  const b = $('#enableAlerts');
  if (b) b.onclick = async () => {
    chime(); // also unlocks sound on phones
    if ('Notification' in window) { try { await Notification.requestPermission(); } catch {} }
    toast('Alerts are on. Keep this page open to hear new orders.');
    render();
  };
}
function activityCard() {
  const list = A.events.slice(-12).reverse();
  return `<div class="card activity"><h3>🔔 Latest activity <small>updates every 15 seconds</small></h3>
    ${list.length ? `<ul>${list.map((e) => `<li><span class="ev-ico">${EVENT_ICON[e.type] || '•'}</span>
      <div><b>${esc(e.name)}</b> <a class="muted" href="tel:${esc(e.phone)}">${esc(e.phone)}</a><br><span>${esc(e.text)}</span></div>
      <time>${new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></li>`).join('')}</ul>`
      : '<p class="muted">New orders, plan changes and sign-ups will show up here.</p>'}</div>`;
}

function renderLogin() {
  root.innerHTML = `<div class="login"><div class="card">
    <img src="logo-128.png" alt="" width="88" height="88" style="border-radius:50%;margin:0 auto 6px">
    <h2 style="margin-top:8px">Kitchen sign-in</h2><p class="sub">For the cook and owner only</p>
    <form id="adminForm" class="form" style="text-align:left;margin-top:18px" autocomplete="on">
      <div class="field"><label for="au">Username</label><input id="au" autocomplete="username" required></div>
      <div class="field"><label for="ap">Password</label><input id="ap" type="password" autocomplete="current-password" required></div>
      <button class="btn btn-primary btn-block">Open kitchen</button>
    </form></div></div>`;
  $('#au').focus();
  $('#adminForm').onsubmit = async (e) => {
    e.preventDefault();
    try { const r = await api('/api/admin/login', { method: 'POST', body: { username: $('#au').value, password: $('#ap').value } });
      localStorage.setItem('ak_admin', r.token); boot();
    } catch (err) { toast(err.message, true); $('#ap').value = ''; $('#ap').focus(); }
  };
}

async function loadMenu() {
  const r = await aapi('/api/admin/menu?date=' + A.menuDate);
  A.items = r.menu ? r.menu.items.map((i) => ({ ...i, price: itemPrice(i) })) : [];
  A.note = r.menu?.note || ''; A.published = r.menu ? r.menu.published : false;
  A.recent = r.recent; A.dirty = false;
}
async function loadCustomers() { A.customers = (await aapi('/api/admin/customers')).customers; }
async function loadSubs() { A.subs = (await aapi('/api/admin/subscriptions')).subscriptions; }
async function loadOrders() { A.orders = (await aapi('/api/admin/orders?date=' + A.orderDate)).orders; }

function render() {
  const active = A.orders.filter((o) => !['cancelled', 'skipped'].includes(o.status));
  root.innerHTML = `<div class="wrap">
    <div class="tabs">
      <button class="tab ${A.tab === 'dash' ? 'on' : ''}" data-tab="dash">🏠 Dashboard</button>
      <button class="tab ${A.tab === 'orders' ? 'on' : ''}" data-tab="orders">📋 Orders ${active.length ? `<span class="cnt">${active.length}</span>` : ''}</button>
      <button class="tab ${A.tab === 'menu' ? 'on' : ''}" data-tab="menu">🍲 Menu planner</button>
      <button class="tab ${A.tab === 'plans' ? 'on' : ''}" data-tab="plans">🗓 Plans</button>
      <button class="tab ${A.tab === 'customers' ? 'on' : ''}" data-tab="customers">👥 Customers</button>
      <button class="tab ${A.tab === 'settings' ? 'on' : ''}" data-tab="settings">⚙️ Settings</button>
    </div>
    <div id="pane"></div><div style="height:60px"></div></div>`;
  root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = async () => {
    if (A.dirty && A.tab === 'menu' && !confirm('You have unsaved menu changes. Leave anyway?')) return;
    A.tab = b.dataset.tab; if (A.tab === 'orders' || A.tab === 'dash') await loadOrders(); if (A.tab === 'plans') await loadSubs(); if (A.tab === 'customers') await loadCustomers(); render();
  });
  ({ dash: renderDash, menu: renderMenu, orders: renderOrders, plans: renderPlansTab, customers: renderCustomers, settings: renderSettings })[A.tab]();
}

// ---------------- MENU ----------------
function renderMenu() {
  const pane = $('#pane');
  const isTomorrow = A.menuDate === A.tomorrow;
  pane.innerHTML = `<div class="grid2">
    <div class="card">
      <div class="toolbar">
        <div><h2 style="font-size:1.6rem">${isTomorrow ? "Tomorrow's menu" : 'Menu for ' + fmtDate(A.menuDate, { day: 'numeric', month: 'short' })}</h2>
        <p class="sub" style="margin:2px 0 0">${fmtDate(A.menuDate)}</p></div>
        <div style="flex:1"></div>
        <input type="date" id="mdate" value="${A.menuDate}" min="${A.tomorrow}">
      </div>
      <div id="items">${A.items.length ? '' : `<div class="empty" style="padding:28px"><div class="big">🥘</div><h3>What are you cooking?</h3><p>Tap dishes below to add them, or type your own.</p></div>`}</div>
      <button class="add-addr" id="addItem" style="margin-top:4px">+ Add a dish</button>
      <h3 style="margin:22px 0 10px">Quick add</h3>
      <div class="quick">${QUICK.map(([n, k]) => `<button class="qchip" data-q="${esc(n)}" data-k="${k}"><i style="background:${kindOf(k).color};box-shadow:0 0 0 1.5px ${kindOf(k).rim}"></i>${esc(n)}</button>`).join('')}</div>
      <div class="field" style="margin-top:22px"><label for="mnote">Note for customers (optional)</label>
        <textarea id="mnote" maxlength="200" placeholder="e.g. Special Gongura pickle made fresh this week!">${esc(A.note)}</textarea></div>
    </div>
    <div class="side-stack">
      <div class="card">
        <div class="full-meal"><span>Full meal, per person</span><b id="fullMeal">${rupee(perHead(A.items.filter((x) => x.name.trim())))}</b></div>
        <h3>Publish</h3>
        <div class="switch ${A.published ? 'on' : ''}" id="pubSw" role="switch" aria-checked="${A.published}" tabindex="0">
          <div><b>${A.published ? 'Visible to customers' : 'Hidden (draft)'}</b><small>${A.published ? 'Customers can see & order' : 'Only you can see this menu'}</small></div><span class="tog"></span></div>
        <button class="btn btn-primary btn-block" id="saveMenu" style="margin-top:14px">${A.dirty ? 'Save changes' : 'Saved ✓'}</button>
        <button class="btn btn-soft btn-block" id="waShare" style="margin-top:8px" ${A.items.length ? '' : 'disabled'}>Share on WhatsApp</button>
        <p class="hint">Orders close at ${fmtTime(A.settings.cutoffTime)} the night before.</p>
      </div>
      ${A.recent.length ? `<div class="card"><h3>Reuse a past menu</h3><div class="recent">${A.recent.map((r) => `<button data-copy="${r.date}"><b>${fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b>${r.items.map((i) => esc(i.name)).join(' · ')}</button>`).join('')}</div></div>` : ''}
    </div></div>`;

  const itemsEl = $('#items');
  if (A.items.length) itemsEl.innerHTML = A.items.map((it, i) => `
    <div class="item-row" data-i="${i}">${bowlSVG(it.kind, 44)}
      <div class="item-fields">
        <input data-f="name" value="${esc(it.name)}" placeholder="Dish name" maxlength="50">
        <select data-f="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${it.kind === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        <label class="price-in"><span>₹</span><input data-f="price" type="number" min="0" step="1" inputmode="numeric" value="${esc(it.price)}" aria-label="Price per person"><em>/ person</em></label>
        <input class="desc" data-f="desc" value="${esc(it.desc)}" placeholder="Short description (optional) — e.g. Toor dal tempered with garlic & ghee" maxlength="120">
      </div>
      <div class="row-actions">
        <button class="spicy-t ${it.spicy ? 'on' : ''}" data-act="spicy" title="Spicy">🌶</button>
        <button class="icon-btn" data-act="up" title="Move up" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button class="icon-btn" data-act="down" title="Move down" ${i === A.items.length - 1 ? 'disabled' : ''}>▼</button>
        <button class="icon-btn" data-act="del" title="Remove">✕</button>
      </div></div>`).join('');

  const dirty = () => { A.dirty = true; const b = $('#saveMenu'); if (b) b.textContent = 'Save changes'; };
  itemsEl.querySelectorAll('.item-row').forEach((row) => {
    const i = +row.dataset.i;
    row.querySelectorAll('[data-f]').forEach((f) => {
      f.oninput = () => {
        const key = f.dataset.f, prevKind = A.items[i].kind;
        A.items[i][key] = key === 'price' ? (f.value === '' ? 0 : Math.max(0, Math.round(+f.value))) : f.value; dirty();
        if (key === 'kind') {
          row.querySelector('.bowl').outerHTML = bowlSVG(f.value, 44);
          // keep the price in step with the dish type unless it was customised
          if (A.items[i].price === (KIND_PRICE[prevKind] || 0)) { A.items[i].price = KIND_PRICE[f.value] || 0; row.querySelector('[data-f=price]').value = A.items[i].price; }
        }
        const fm = $('#fullMeal'); if (fm) fm.textContent = rupee(perHead(A.items.filter((x) => x.name.trim())));
      };
    });
    row.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'spicy') A.items[i].spicy = !A.items[i].spicy;
      if (a === 'del') A.items.splice(i, 1);
      if (a === 'up' && i > 0) [A.items[i - 1], A.items[i]] = [A.items[i], A.items[i - 1]];
      if (a === 'down' && i < A.items.length - 1) [A.items[i + 1], A.items[i]] = [A.items[i], A.items[i + 1]];
      A.dirty = true; renderMenu();
    });
  });
  $('#addItem').onclick = () => { A.items.push({ name: '', kind: 'curry', desc: '', spicy: false, price: KIND_PRICE.curry }); A.dirty = true; renderMenu(); itemsEl.querySelector('.item-row:last-child input')?.focus(); };
  pane.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => {
    if (A.items.some((x) => x.name.toLowerCase() === b.dataset.q.toLowerCase())) return toast('Already on the menu');
    A.items.push({ name: b.dataset.q, kind: b.dataset.k, desc: '', spicy: false, price: KIND_PRICE[b.dataset.k] || 0 }); A.dirty = true; renderMenu();
  });
  $('#mnote').oninput = (e) => { A.note = e.target.value; dirty(); };
  $('#mdate').onchange = async (e) => {
    if (A.dirty && !confirm('Discard unsaved changes?')) { e.target.value = A.menuDate; return; }
    A.menuDate = e.target.value || A.tomorrow; await loadMenu(); renderMenu();
  };
  const sw = $('#pubSw');
  sw.onclick = () => { A.published = !A.published; A.dirty = true; renderMenu(); };
  sw.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); sw.click(); } };
  $('#saveMenu').onclick = saveMenu;
  $('#waShare').onclick = () => {
    const site = location.origin + '/';
    const txt = `🍛 *${A.settings.kitchenName}* — Lunch for ${fmtDate(A.menuDate)}\n\n${A.items.filter((i) => i.name).map((i) => `• ${i.name}${i.spicy ? ' 🌶' : ''}`).join('\n')}\n${A.note ? '\n' + A.note + '\n' : ''}\nBook before ${fmtTime(A.settings.cutoffTime)} tonight 👉 ${site}`;
    window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  };
  pane.querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => {
    const r = A.recent.find((x) => x.date === b.dataset.copy);
    A.items = r.items.map((i) => ({ ...i, id: undefined, price: itemPrice(i) })); A.dirty = true; renderMenu(); toast('Menu copied — edit and save');
  });
}

async function saveMenu() {
  const items = A.items.filter((i) => i.name.trim());
  if (A.published && !items.length) return toast('Add at least one dish before publishing', true);
  try {
    await aapi('/api/admin/menu', { method: 'PUT', body: { date: A.menuDate, items, note: A.note, published: A.published } });
    await loadMenu(); if (A.menuDate === A.tomorrow) A.menuPublished = A.published; renderMenu();
    toast(A.published ? 'Menu is live! 🎉' : 'Draft saved');
  } catch (e) { toast(e.message, true); }
}

// ---------------- ORDERS ----------------
function renderOrders() {
  const pane = $('#pane');
  const active = A.orders.filter((o) => !['cancelled', 'skipped'].includes(o.status));
  const planCount = active.filter((o) => o.source === 'plan').length;
  const meals = active.reduce((a, o) => a + o.people, 0);
  const revenue = active.reduce((a, o) => a + (o.total || 0), 0);
  const delivered = A.orders.filter((o) => o.status === 'delivered').length;
  pane.innerHTML = `
    <div class="toolbar">
      <div><h2 style="font-size:1.6rem">Orders</h2><p class="sub" style="margin:2px 0 0">Lunch on ${fmtDate(A.orderDate)}</p></div>
      <div style="flex:1"></div>
      <input type="date" id="odate" value="${A.orderDate}">
      <button class="btn btn-soft btn-sm" id="refresh">↻ Refresh</button>
      <button class="btn btn-soft btn-sm" id="print">🖨 Print list</button>
    </div>
    <h2 class="print-only" style="margin-bottom:12px">${esc(A.settings.kitchenName)} — ${fmtDate(A.orderDate)}</h2>
    <div class="stats">
      <div class="stat hl"><small>Meals to cook</small><b>${meals}</b></div>
      <div class="stat"><small>Orders</small><b>${active.length}</b>${planCount ? `<span class="stat-sub">${planCount} from plans</span>` : ''}</div>
      <div class="stat"><small>Delivered</small><b>${delivered}/${active.length}</b></div>
      <div class="stat"><small>Collect</small><b>${rupee(revenue)}</b></div>
    </div>
    ${cookList(active)}
    <div class="orders">${A.orders.length ? A.orders.map(orderCard).join('') : `<div class="empty"><div class="big">📭</div><h3>No orders yet</h3><p>${A.orderDate === A.tomorrow ? 'Share the menu on WhatsApp to get the first orders rolling in!' : 'No orders for this day.'}</p></div>`}</div>`;
  $('#odate').onchange = async (e) => { A.orderDate = e.target.value || A.tomorrow; await loadOrders(); render(); };
  $('#refresh').onclick = async () => { await loadOrders(); render(); toast('Up to date'); };
  $('#print').onclick = () => window.print();
  pane.querySelectorAll('[data-pay]').forEach((b) => b.onclick = async () => {
    const [oid, v] = b.dataset.pay.split(':');
    try { await aapi('/api/admin/orders/' + oid, { method: 'PATCH', body: { paid: v === '1' } }); await loadOrders(); render(); toast(v === '1' ? 'Marked as paid' : 'Marked as not paid'); } catch (e) { toast(e.message, true); }
  });
  pane.querySelectorAll('[data-status]').forEach((b) => b.onclick = async () => {
    const [oid, status] = b.dataset.status.split(':');
    if (status === 'cancelled' && !confirm('Cancel this order?')) return;
    try { await aapi('/api/admin/orders/' + oid, { method: 'PATCH', body: { status } }); await loadOrders(); render(); } catch (e) { toast(e.message, true); }
  });
}

// How many plates of each dish to prepare
function cookList(active) {
  if (!active.length) return '';
  const counts = {};
  active.forEach((o) => o.items.forEach((n) => (counts[n] = (counts[n] || 0) + o.people)));
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return `<div class="card cook"><h3>🍳 Cook list <small>plates of each dish</small></h3>
    <div class="cook-grid">${rows.map(([n, c]) => `<div class="cook-row"><span>${esc(n)}</span><b>${c}</b></div>`).join('')}</div></div>`;
}

function orderCard(o) {
  const addr = addrText(o.address);
  const wa = `https://wa.me/91${o.phone}?text=${encodeURIComponent(`Hi ${o.name}, your lunch from ${A.settings.kitchenName} is on the way! 🍛`)}`;
  return `<div class="ocard ${o.status}">
    <div class="ppl"><div><b>${o.people}</b><small>${o.people === 1 ? 'MEAL' : 'MEALS'}</small></div></div>
    <div><h4>${esc(o.name)} <span class="st ${o.status}">${o.status === 'skipped' ? 'skipped by customer' : o.status}</span>${o.source !== 'plan' && o.total && !['cancelled', 'skipped'].includes(o.status) ? (o.paid ? '<span class="st delivered">paid</span>' : '<span class="st due">payment pending</span>') : ''}${o.source === 'plan' ? `<span class="st plan">${esc(o.planName)} plan</span>` : ''}</h4>
      <p>📞 ${esc(o.phone)} · #${esc(o.id)}${o.source === 'plan'
        ? ` · ${o.planPeople} on plan${o.extraPeople ? ` + ${o.extraPeople} extra` : ''}${o.total ? ` · collect <b>${rupee(o.total)}</b> for extras` : ' · nothing to collect'}`
        : o.total ? ` · ${rupee(o.price)} × ${o.people} = <b>${rupee(o.total)}</b>` : ''}</p>
      <p>🍲 ${o.items.map((n) => `<span class="ichip ${(o.extraItems || []).includes(n) ? 'extra' : ''}">${esc(n)}${(o.extraItems || []).includes(n) ? ' · added' : ''}</span>`).join(' ')}</p>
      <p>📍 <b>${esc(o.address.label)}:</b> ${esc(addr)}</p>
      ${o.note ? `<div class="onote">💬 ${esc(o.note)}</div>` : ''}
      <div class="olinks"><a href="tel:${esc(o.phone)}">Call</a><a href="${wa}" target="_blank">WhatsApp</a>
        <a href="${mapsLink(o.address)}" target="_blank" rel="noopener">${o.address.lat != null ? '📍 Exact location' : 'Open in Maps'}</a></div>
    </div>
    <div class="oact" style="display:flex;flex-direction:column;gap:6px">
      ${o.source !== 'plan' && o.total && !['cancelled', 'skipped'].includes(o.status) ? (o.paid ? `<button class="btn btn-ghost btn-sm" data-pay="${o.id}:0">Paid ✓ (undo)</button>` : `<button class="btn btn-soft btn-sm" data-pay="${o.id}:1">₹ Mark paid</button>`) : ''}
      ${o.status === 'confirmed' ? `<button class="btn btn-primary btn-sm" data-status="${o.id}:delivered">✓ Delivered</button><button class="btn btn-ghost btn-sm" data-status="${o.id}:cancelled">Cancel</button>` : ''}
      ${o.status !== 'confirmed' ? `<button class="btn btn-ghost btn-sm" data-status="${o.id}:confirmed">Undo</button>` : ''}
    </div></div>`;
}

// ---------------- DASHBOARD ----------------
function renderDash() {
  const live = A.orders.filter((o) => ['confirmed', 'delivered'].includes(o.status));
  const skipped = A.orders.filter((o) => o.status === 'skipped');
  const meals = live.reduce((a, o) => a + o.people, 0);
  const addrKey = (o) => addrText(o.address).toLowerCase().replace(/\s+/g, ' ');
  const stops = new Map();
  live.forEach((o) => { const k = addrKey(o); if (!stops.has(k)) stops.set(k, []); stops.get(k).push(o); });
  const collect = live.reduce((a, o) => a + (o.total || 0), 0);
  const paidSum = live.filter((o) => o.paid).reduce((a, o) => a + (o.total || 0), 0);
  const planMeals = live.filter((o) => o.source === 'plan').reduce((a, o) => a + o.people, 0);
  const hour = +(A.now?.time || '12:00').slice(0, 2);
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const isTomorrow = A.orderDate === A.tomorrow;
  const byArea = [...stops.values()].sort((x, y) => (x[0].address.area || '').localeCompare(y[0].address.area || '') || x[0].name.localeCompare(y[0].name));
  $('#pane').innerHTML = `
    <div class="toolbar">
      <div><h2 style="font-size:1.8rem">${hello}, Revathi 👩‍🍳</h2>
        <p class="sub" style="margin:2px 0 0">${isTomorrow ? 'Here is everything for tomorrow’s lunch' : 'Lunch on'}: <b>${fmtDate(A.orderDate)}</b></p></div>
      <div style="flex:1"></div>
      <input type="date" id="ddate" value="${A.orderDate}" aria-label="Day">
      <button class="btn btn-soft btn-sm" id="drefresh">↻ Refresh</button>
    </div>
    ${isTomorrow && !A.menuPublished ? `<div class="warn">⚠️ Tomorrow’s menu isn’t published yet, so customers can’t order and plan lunches aren’t booked. <button class="linkbtn" id="goMenu">Open the menu planner</button></div>` : ''}
    <div class="stats">
      <div class="stat hl"><small>Meals to cook</small><b>${meals}</b><span class="stat-sub">${planMeals} from plans · ${meals - planMeals} one-day</span></div>
      <div class="stat"><small>Addresses to deliver</small><b>${stops.size}</b><span class="stat-sub">${live.length} orders</span></div>
      <div class="stat"><small>Customers</small><b>${new Set(live.map((o) => o.phone)).size}</b><span class="stat-sub">${skipped.length ? `${skipped.length} skipped by plan customers` : 'no skips'}</span></div>
      <div class="stat"><small>To collect</small><b>${rupee(collect - paidSum)}</b><span class="stat-sub">${paidSum ? `${rupee(paidSum)} already paid` : 'cash or UPI'}</span></div>
    </div>
    ${alertsBar()}
    ${activityCard()}
    ${cookList(live) || `<div class="empty"><div class="big">🍳</div><h3>Nothing to cook yet</h3><p>Orders and plan lunches will appear here.</p></div>`}
    ${stops.size ? `<div class="card" style="margin-top:16px">
      <h3>🛵 Delivery list <small style="color:var(--ink-3);font-weight:600">${stops.size} ${stops.size === 1 ? 'stop' : 'stops'}, grouped by area</small></h3>
      <div class="table-wrap"><table class="dtable">
        <thead><tr><th>#</th><th>Customer</th><th>Address</th><th class="ncol">Meals</th><th>Dishes</th><th class="ncol">Collect</th></tr></thead>
        <tbody>${byArea.map((list, i) => {
          const o = list[0], ppl = list.reduce((a, x) => a + x.people, 0), due = list.reduce((a, x) => a + (x.total || 0), 0);
          const names = [...new Set(list.map((x) => x.name))];
          const dishes = [...new Set(list.flatMap((x) => x.items))];
          return `<tr class="${list.every((x) => x.status === 'delivered') ? 'done' : ''}">
            <td>${i + 1}</td>
            <td><b>${names.map(esc).join(', ')}</b><br><a href="tel:${esc(o.phone)}" class="muted">${esc(o.phone)}</a>
              ${list.some((x) => x.source === 'plan') ? '<br><span class="st plan" style="margin:4px 0 0">plan</span>' : ''}</td>
            <td><b>${esc(o.address.label)}</b> · ${esc(addrText(o.address))}
              <br><a class="muted" target="_blank" rel="noopener" href="${mapsLink(o.address)}">${o.address.lat != null ? '📍 Exact pin in Maps ↗' : 'Search in Maps ↗'}</a>
              ${list.filter((x) => x.note).map((x) => `<div class="onote" style="margin-top:6px">💬 ${esc(x.note)}</div>`).join('')}</td>
            <td class="ncol"><b>${ppl}</b></td>
            <td>${dishes.map((d) => `<span class="ichip">${esc(d)}</span>`).join(' ')}</td>
            <td class="ncol">${due ? rupee(due) : '—'}</td></tr>`;
        }).join('')}</tbody></table></div></div>` : ''}`;
  $('#ddate').onchange = async (e) => { A.orderDate = e.target.value || A.tomorrow; await loadOrders(); render(); };
  $('#drefresh').onclick = async () => { await loadOrders(); render(); toast('Up to date'); };
  const gm = $('#goMenu'); if (gm) gm.onclick = () => { A.tab = 'menu'; render(); };
  bindAlerts();
}

// ---------------- CUSTOMERS ----------------
function renderCustomers() {
  const q = A.cq.trim().toLowerCase();
  const list = A.customers.filter((c) => !q || [c.name, c.phone, ...c.addresses.map(addrText)].join(' ').toLowerCase().includes(q));
  const onPlan = A.customers.filter((c) => c.plan).length;
  $('#pane').innerHTML = `
    <div class="toolbar">
      <div><h2 style="font-size:1.6rem">Customers</h2><p class="sub" style="margin:2px 0 0">${A.customers.length} accounts · ${onPlan} on a monthly plan</p></div>
      <div style="flex:1"></div>
      <input type="search" id="cq" value="${esc(A.cq)}" placeholder="Search name, phone or area" aria-label="Search customers" class="search">
    </div>
    <div class="orders">${list.length ? list.map((c) => `
      <div class="ocard">
        <div class="ppl" title="People at home"><div><b>${c.household}</b><small>AT HOME</small></div></div>
        <div><h4>${esc(c.name)} ${c.plan ? `<span class="st plan">${esc(c.plan.planName)} · ${c.plan.left}/${c.plan.meals} left</span>` : ''}
            ${c.plan && !c.plan.paid ? '<span class="st due">payment due</span>' : ''} ${c.onboarded ? '' : '<span class="st skipped">setup not finished</span>'}</h4>
          <p>📞 <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a> · ${c.orders} ${c.orders === 1 ? 'lunch' : 'lunches'} so far</p>
          ${c.addresses.length ? c.addresses.map((a) => `<p>📍 <b>${esc(a.label)}${a.id === c.defaultAddressId ? ' (default)' : ''}:</b> ${esc(addrText(a))}
            · <a class="muted" target="_blank" rel="noopener" href="${mapsLink(a)}">${a.lat != null ? 'exact pin ↗' : 'search map ↗'}</a></p>`).join('') : '<p class="muted">No address yet</p>'}
          <p>🍽 Tomorrow: ${c.tomorrow ? (c.tomorrow.status === 'skipped' ? '<b>skipped</b>' : `<b>${c.tomorrow.people} ${c.tomorrow.people === 1 ? 'meal' : 'meals'}</b> · ${c.tomorrow.items.map(esc).join(', ')}`) : '<span class="muted">no order</span>'}</p>
        </div>
      </div>`).join('') : `<div class="empty"><div class="big">👥</div><h3>${q ? 'No matches' : 'No customers yet'}</h3><p>${q ? 'Try a different name, number or area.' : 'Customers appear here once they create an account.'}</p></div>`}</div>`;
  const inp = $('#cq');
  inp.oninput = () => { A.cq = inp.value; const pos = inp.selectionStart; renderCustomers(); const n = $('#cq'); n.focus(); n.setSelectionRange(pos, pos); };
}

// ---------------- PLANS ----------------
const planSuggest = (kinds) => (kinds.includes('dal') ? 45 : 0) + (kinds.includes('curry') ? 45 : 0)
  + (kinds.includes('sambar') || kinds.includes('rasam') ? 40 : 0) + (kinds.includes('chutney') ? 40 : 0);
const PLAN_KINDS = ['dal', 'curry', 'sambar', 'rasam', 'chutney', 'rice', 'roti', 'curd', 'sweet', 'side'];

function renderPlansTab() {
  const subs = A.subs;
  const active = subs.filter((s) => s.state === 'active');
  const due = active.filter((s) => !s.paid).reduce((a, s) => a + s.amount, 0);
  const plans = A.editPlans || (A.editPlans = A.settings.plans.map((p) => ({ ...p, kinds: p.kinds.slice() })));
  $('#pane').innerHTML = `
    <div class="toolbar"><div><h2 style="font-size:1.6rem">Monthly plans</h2><p class="sub" style="margin:2px 0 0">Subscribers are booked automatically every day you publish a menu.</p></div></div>
    <div class="stats">
      <div class="stat hl"><small>Active plans</small><b>${active.length}</b></div>
      <div class="stat"><small>People on plans</small><b>${active.reduce((a, s) => a + s.people, 0)}</b></div>
      <div class="stat"><small>Payment due</small><b>${rupee(due)}</b></div>
      <div class="stat"><small>All time</small><b>${subs.length}</b></div>
    </div>
    <div class="orders">${subs.length ? subs.map(subCard).join('') : `<div class="empty"><div class="big">🗓</div><h3>No subscribers yet</h3><p>Customers can start a plan from the Monthly plans section of the site.</p></div>`}</div>
    <div class="card" style="margin-top:24px">
      <h3 style="font-size:1.2rem">Plan options <small style="color:var(--ink-3);font-weight:600">what customers can choose</small></h3>
      <div id="planEd">${plans.map((p, i) => `
        <div class="plan-ed" data-pi="${i}">
          <div class="form-row">
            <div class="field"><label>Plan name</label><input data-pf="name" value="${esc(p.name)}" maxlength="40"></div>
            <div class="field"><label>Short description</label><input data-pf="desc" value="${esc(p.desc)}" maxlength="120"></div>
          </div>
          <div class="field"><label>Dishes included every day</label><div class="label-chips">${PLAN_KINDS.map((k) => `<button type="button" class="lchip ${p.kinds.includes(k) ? 'on' : ''}" data-pk="${k}">${esc(kindOf(k).label)}</button>`).join('')}</div></div>
          <div class="form-row">
            <div class="field"><label>Price per person per day (₹)</label><input data-pf="dailyPrice" type="number" min="0" value="${p.dailyPrice}">
              <p class="hint" style="margin-top:4px">From dish prices: ${rupee(planSuggest(p.kinds))} · <button type="button" class="linkbtn" data-use="${i}">Use this</button></p></div>
            <div class="field"><label>Lunches in the plan</label><input data-pf="meals" type="number" min="1" max="60" value="${p.meals}"></div>
          </div>
          <div class="plan-ed-foot"><span>Customer pays <b>${rupee(p.dailyPrice * p.meals)}</b> per person</span>
            <button type="button" class="btn btn-ghost btn-sm danger" data-delplan="${i}" ${plans.length < 2 ? 'disabled' : ''}>Remove plan</button></div>
        </div>`).join('')}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
        <button class="btn btn-soft" id="addPlan" ${plans.length >= 6 ? 'disabled' : ''}>+ Add a plan</button>
        <button class="btn btn-primary" id="savePlans">Save plan options</button></div>
      <p class="hint">Changes apply to new subscribers. Existing subscribers keep the plan they bought.</p>
    </div>`;

  const pane = $('#pane');
  pane.querySelectorAll('.plan-ed').forEach((row) => {
    const p = plans[+row.dataset.pi];
    row.querySelectorAll('[data-pf]').forEach((f) => f.oninput = () => {
      p[f.dataset.pf] = ['dailyPrice', 'meals'].includes(f.dataset.pf) ? Math.max(0, Math.round(+f.value || 0)) : f.value;
      if (f.dataset.pf !== 'name' && f.dataset.pf !== 'desc') row.querySelector('.plan-ed-foot b').textContent = rupee(p.dailyPrice * p.meals);
    });
    row.querySelectorAll('[data-pk]').forEach((b) => b.onclick = () => {
      const k = b.dataset.pk; p.kinds = p.kinds.includes(k) ? p.kinds.filter((x) => x !== k) : p.kinds.concat(k); renderPlansTab();
    });
  });
  pane.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { const p = plans[+b.dataset.use]; p.dailyPrice = planSuggest(p.kinds); renderPlansTab(); });
  pane.querySelectorAll('[data-delplan]').forEach((b) => b.onclick = () => { plans.splice(+b.dataset.delplan, 1); renderPlansTab(); });
  $('#addPlan').onclick = () => { plans.push({ id: '', name: 'New plan', desc: '', kinds: ['dal', 'curry'], dailyPrice: 90, meals: 26 }); renderPlansTab(); };
  $('#savePlans').onclick = async () => {
    try { const r = await aapi('/api/admin/plans', { method: 'PUT', body: { plans } }); A.settings = r.settings; A.editPlans = null; renderPlansTab(); toast('Plan options saved ✓'); }
    catch (e) { toast(e.message, true); }
  };
  pane.querySelectorAll('[data-sub]').forEach((b) => b.onclick = async () => {
    const [sid, act] = b.dataset.sub.split(':');
    if (act === 'cancel' && !b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to end plan'; return; }
    const body = act === 'paid' ? { paid: true } : act === 'unpaid' ? { paid: false } : act === 'cancel' ? { status: 'cancelled' } : { status: 'active' };
    try { await aapi('/api/admin/subscriptions/' + sid, { method: 'PATCH', body }); await loadSubs(); renderPlansTab(); } catch (e) { toast(e.message, true); }
  });
}

function subCard(s) {
  const pct = Math.round((s.left / s.meals) * 100);
  const t = s.tomorrow;
  return `<div class="ocard sub ${s.state}">
    <div class="ppl"><div><b>${s.left}</b><small>LEFT</small></div></div>
    <div><h4>${esc(s.name)} <span class="st plan">${esc(s.planName)}</span> <span class="st ${s.state === 'active' ? 'confirmed' : 'cancelled'}">${s.state}</span>
        ${s.paid ? '<span class="st delivered">paid</span>' : '<span class="st due">payment due</span>'}</h4>
      <p>📞 ${esc(s.phone)} · ${s.people} ${s.people === 1 ? 'person' : 'people'} · ${rupee(s.amount)} · started ${fmtDate(s.startDate, { day: 'numeric', month: 'short' })}</p>
      <div class="meter" title="${s.left} of ${s.meals} lunches left"><i style="width:${pct}%"></i></div>
      <p>${s.used} of ${s.meals} lunches used · ${s.left} left${t ? ` · tomorrow: <b>${t.status === 'skipped' ? 'skipped' : t.status === 'confirmed' ? `${t.people} ${t.people === 1 ? 'meal' : 'meals'}${t.total ? `, collect ${rupee(t.total)}` : ''}` : t.status}</b>` : ''}</p>
      <p>📍 <b>${esc(s.address.label)}:</b> ${esc(addrText(s.address))} · <a class="muted" target="_blank" rel="noopener" href="${mapsLink(s.address)}">${s.address.lat != null ? 'exact pin ↗' : 'search map ↗'}</a></p>
    </div>
    <div class="oact" style="display:flex;flex-direction:column;gap:6px">
      ${s.paid ? `<button class="btn btn-ghost btn-sm" data-sub="${s.id}:unpaid">Mark unpaid</button>` : `<button class="btn btn-primary btn-sm" data-sub="${s.id}:paid">✓ Mark paid</button>`}
      ${s.state === 'active' ? `<button class="btn btn-ghost btn-sm danger" data-sub="${s.id}:cancel">End plan</button>` : s.state === 'cancelled' ? `<button class="btn btn-ghost btn-sm" data-sub="${s.id}:active">Restart</button>` : ''}
    </div></div>`;
}

// ---------------- SETTINGS ----------------
function renderSettings() {
  const s = A.settings;
  $('#pane').innerHTML = `<div class="card" style="max-width:640px">
    <h2 style="font-size:1.6rem;margin-bottom:16px">Kitchen settings</h2>
    <form class="form" id="setForm">
      <div class="field"><label>Kitchen name</label><input name="kitchenName" value="${esc(s.kitchenName)}" maxlength="40"></div>
      <div class="field"><label>Tagline</label><input name="tagline" value="${esc(s.tagline)}" maxlength="100"></div>
      <div class="form-row">
        <div class="field"><label>Max people per order</label><input name="maxPeople" type="number" min="1" max="10" value="${s.maxPeople}"></div>
        <div class="field"><label>Delivery charge for one-day orders (₹)</label><input name="deliveryCharge" type="number" min="0" value="${s.deliveryCharge || 0}">
          <p class="hint" style="margin-top:4px">Monthly plans always deliver free.</p></div>
      </div>
      <div class="form-row">
        <div class="field"><label>Orders close at (night before)</label><input name="cutoffTime" type="time" value="${s.cutoffTime}"></div>
        <div class="field"><label>Delivery window</label><input name="deliveryWindow" value="${esc(s.deliveryWindow)}" maxlength="40"></div>
      </div>
      <div class="field"><label>Kitchen phone (shown to customers)</label><input name="phone" value="${esc(s.phone)}" maxlength="15" placeholder="+91 98765 43210"></div>
      <fieldset class="ob-sec"><legend>💳 Payment QR</legend>
        <div class="form-row">
          <div class="field"><label>UPI ID</label><input name="upiId" value="${esc(s.upiId || '')}" maxlength="60" placeholder="yourname@okaxis"></div>
          <div class="field"><label>Name shown in the UPI app</label><input name="upiName" value="${esc(s.upiName || '')}" maxlength="50" placeholder="${esc(s.kitchenName)}"></div>
        </div>
        <p class="hint" style="margin:0">${s.upiId ? 'Customers see a real UPI QR for the exact amount after ordering.' : 'Until you add a UPI ID, customers see a sample QR and are told the kitchen will call to arrange payment.'}</p>
      </fieldset>
      <button class="btn btn-primary">Save settings</button>
    </form>
    <p class="hint" style="margin-top:16px">${A.customerCount} registered customer${A.customerCount === 1 ? '' : 's'} so far.</p></div>`;
  $('#setForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try { const r = await aapi('/api/admin/settings', { method: 'PUT', body }); A.settings = r.settings; $('#brandName').textContent = r.settings.kitchenName; toast('Settings saved ✓'); }
    catch (err) { toast(err.message, true); }
  };
}

boot();
