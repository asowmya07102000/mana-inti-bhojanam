const $ = (s) => document.querySelector(s);
const S = { info: null, me: null, want: null, people: 1, picked: new Set(), addressId: null, note: '', editing: false, busy: false, loadedAt: Date.now() };

$('#brandMark').innerHTML = BRAND_MARK;

async function boot() {
  try {
    S.info = await api('/api/menu');
  } catch (e) { toast('Could not load the menu. Please refresh.', true); return; }
  S.loadedAt = Date.now();
  pickAll();
  if (localStorage.getItem('ak_token')) await loadMe();
  renderAll();
  if (S.me && !S.me.user.onboarded) openOnboarding(renderAll); // finish first-time setup
  setInterval(renderStatus, 30000);
}

async function loadMe() {
  try {
    S.me = await api('/api/me');
    const u = S.me.user;
    if (S.me.current) {
      S.want = true; S.people = S.me.current.people; S.note = S.me.current.note || '';
      if (S.me.current.itemIds) S.picked = new Set(S.me.current.itemIds.filter((id) => menuItems().some((i) => i.id === id)));
      S.addressId = u.addresses.find((a) => a.id === S.me.current.address.id)?.id || u.defaultAddressId;
    } else {
      if (!u.addresses.find((a) => a.id === S.addressId)) S.addressId = u.defaultAddressId;
      S.people = Math.min(u.household || 1, S.info.settings.maxPeople);
    }
    syncPlanEdits();
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem('ak_token'); S.me = null; }
  }
}

const menuItems = () => S.info?.menu?.items || [];
function pickAll() { S.picked = new Set(menuItems().map((i) => i.id)); }
const pickedItems = () => menuItems().filter((i) => S.picked.has(i.id));

function renderAll() {
  const st = S.info.settings;
  document.title = `${st.kitchenName} — Tomorrow's Lunch`;
  $('#brandName').textContent = st.kitchenName; $('#footName').textContent = st.kitchenName;
  $('#footPhone').innerHTML = st.phone ? ` · <a href="tel:${esc(st.phone)}">${esc(st.phone)}</a>` : '';
  if (st.tagline) $('#tagline').textContent = st.tagline.replace(/[.!]?\s*$/, (m) => (m.trim() || '.')) + ' See what\'s cooking and reserve your plate before the kitchen closes tonight.';
  renderUser(); renderStatus(); renderHero(); renderMenu(); renderOrder(); renderPlans();
}

function renderUser() {
  const el = $('#userArea');
  if (!S.me) { el.innerHTML = `<button class="btn btn-soft btn-sm" id="signInBtn">Sign in</button>`; $('#signInBtn').onclick = () => openAuthModal(); return; }
  const n = S.me.user.name;
  el.innerHTML = `<div class="chip-user"><span class="nm">Hi, ${esc(n.split(' ')[0])}</span><span class="avatar">${esc(n[0] || '?').toUpperCase()}</span>
    <button class="icon-btn" id="logoutBtn" title="Sign out">Sign out</button></div>`;
  $('#logoutBtn').onclick = async () => {
    try { await api('/api/logout', { method: 'POST' }); } catch {}
    localStorage.removeItem('ak_token'); S.me = null; S.want = null; S.addressId = null; S.editing = false; pickAll(); syncPlanEdits(); renderAll(); toast('Signed out');
  };
}

function minutesLeft() {
  const { now, settings, date } = S.info;
  const [ch, cm] = settings.cutoffTime.split(':').map(Number);
  const [nh, nm] = now.time.split(':').map(Number);
  // menu date is tomorrow → cutoff is today at cutoffTime
  let mins = ch * 60 + cm - (nh * 60 + nm);
  if (date > addDaysISO(now.date, 1)) mins += 24 * 60;
  return mins - Math.floor((Date.now() - S.loadedAt) / 60000);
}
function addDaysISO(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

function renderStatus() {
  const { menu, open, settings } = S.info;
  const el = $('#status'), t = $('#statusText');
  const left = minutesLeft();
  if (!menu) { el.classList.add('closed'); t.textContent = "Tomorrow's menu is being planned"; return; }
  if (!open || left <= 0) { el.classList.add('closed'); t.textContent = 'Orders closed for tomorrow'; return; }
  el.classList.remove('closed');
  const h = Math.floor(left / 60), m = left % 60;
  t.textContent = `Taking orders · closes in ${h ? h + 'h ' : ''}${m}m (${fmtTime(settings.cutoffTime)})`;
}

function renderHero() {
  const { menu, date, settings } = S.info;
  $('#thaliWrap').innerHTML = `<img class="hero-logo" src="logo.png" alt="${esc(settings.kitchenName)} logo" width="320" height="320">`;
  const pills = [
    ['📅', 'Lunch for', fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' })],
    ['🛵', 'Delivered', settings.deliveryWindow],
  ];
  if (menu && perHead(menu.items)) pills.push(['🍛', 'Full meal', rupee(perHead(menu.items)) + ' / person']);
  const P = S.me?.plan;
  if (P) {
    // subscriber home: greet them and show what's left on their plan
    pills.splice(2, 1, ['🗓', 'Lunches left', `${P.left} of ${P.meals}`]);
    $('#heroTitle').innerHTML = `Hi ${esc(S.me.user.name.split(' ')[0])},<br><em>lunch is sorted.</em>`;
    const t = P.tomorrow;
    $('#tagline').textContent = `You're on the ${P.planName} plan with ${P.left} ${P.left === 1 ? 'lunch' : 'lunches'} left. ` +
      (t && t.status === 'skipped' ? 'You cancelled tomorrow’s lunch. You can still bring it back.' : menu && t ? 'Tomorrow’s lunch is booked. Add a dish or a guest, or skip the day.' : 'We’ll book your lunch as soon as the menu is posted.');
    $('#heroCta').textContent = 'Manage tomorrow’s lunch →';
    $('#plansCta').hidden = true;
  } else {
    $('#heroTitle').innerHTML = 'Tomorrow\'s lunch,<br><em>cooked at home</em> with love.';
    $('#heroCta').textContent = 'Reserve my lunch →';
    $('#plansCta').hidden = false;
  }
  $('#heroMeta').innerHTML = pills.map(([i, s, b]) => `<div class="meta-pill"><span class="meta-ico">${i}</span><div><small>${s}</small><b>${esc(b)}</b></div></div>`).join('');
  $('#heroCta').hidden = !menu && !P;
}

function renderMenu() {
  const { menu, date } = S.info;
  $('#menuDate').textContent = `Lunch for ${fmtDate(date)}`;
  if (!menu) {
    $('#menuBody').innerHTML = `<div class="empty"><div class="big">👩‍🍳</div><h3>We're planning tomorrow's menu</h3>
      <p>The menu usually goes up in the evening. Check back a little later — it'll be worth it!</p></div>`;
    return;
  }
  $('#menuBody').innerHTML = `<div class="menu-grid">${menu.items.map((it, i) => `
    <article class="dish" style="animation-delay:${i * 0.06}s">${bowlSVG(it.kind)}
      <div><h3>${esc(it.name)}</h3>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}
      <div class="tags">${itemPrice(it) ? `<span class="tag price">${rupee(itemPrice(it))} / person</span>` : ''}<span class="tag">${esc(kindOf(it.kind).label)}</span>${it.spicy ? '<span class="tag spicy">🌶 Spicy</span>' : ''}</div></div>
    </article>`).join('')}</div>
    ${menu.note ? `<div class="chef-note"><span style="font-size:1.4rem">💬</span><div><b>A note from the kitchen</b><br>${esc(menu.note)}</div></div>` : ''}`;
}

// ---------------- ORDER ----------------
function renderOrder() {
  const { menu, open } = S.info;
  const body = $('#orderBody');
  const current = S.me?.current;
  if (S.me?.plan) return renderPlanHome();
  $('#orderTitle').textContent = 'Book your meal';
  $('#orderSub').textContent = 'Four quick steps. Takes less than a minute.';
  if (!menu) { body.innerHTML = `<div class="empty"><div class="big">⏳</div><h3>Booking opens soon</h3><p>As soon as tomorrow's menu is posted you can book your meal right here.</p></div>`; return; }
  if (current && !S.editing) return renderSuccess(current);
  if (!open || minutesLeft() <= 0) { body.innerHTML = `<div class="empty"><div class="big">🌙</div><h3>Orders are closed for tomorrow</h3><p>The kitchen has started preparing. Come back tomorrow evening to book the next lunch!</p></div>`; return; }

  const st = S.info.settings;
  const s1done = S.want !== null, sIdone = S.want === true && S.picked.size > 0, s2done = S.want === true, s3done = !!(S.me && S.addressId);
  const all = menuItems();
  body.innerHTML = `<div class="order-shell">
    <div class="card">
      <div class="step ${s1done ? 'done' : ''}">
        <p class="step-title"><span class="num">${s1done ? '✓' : 1}</span>Do you want lunch tomorrow?</p>
        <div class="choice-row">
          <button class="choice ${S.want === true ? 'on' : ''}" data-want="yes"><span class="emo">😋</span><div><b>Yes, I need lunch</b><span>Count me in for tomorrow</span></div></button>
          <button class="choice no ${S.want === false ? 'on no' : ''}" data-want="no"><span class="emo">🙅</span><div><b>Not tomorrow</b><span>Maybe another day</span></div></button>
        </div>
        ${S.want === false ? `<p class="hint" style="font-size:.95rem">No worries! We'll be cooking again soon — check back tomorrow evening for the next menu. 🙏</p>` : ''}
      </div>
      <div class="step ${S.want !== true ? 'locked' : ''} ${sIdone ? 'done' : ''}">
        <p class="step-title"><span class="num">${sIdone ? '✓' : 2}</span>Pick the items you want</p>
        <div class="pick-grid">${all.map((it) => `
          <button class="pick ${S.picked.has(it.id) ? 'on' : ''}" data-pick="${esc(it.id)}" aria-pressed="${S.picked.has(it.id)}">${bowlSVG(it.kind, 40)}
            <span class="pick-txt"><b>${esc(it.name)}</b><small>${itemPrice(it) ? `<span class="pp-price">${rupee(itemPrice(it))}</span> / person` : esc(kindOf(it.kind).label)}${it.spicy ? ' · 🌶' : ''}</small></span><span class="pcheck"></span></button>`).join('')}</div>
        <p class="hint">${S.picked.size === all.length ? 'All items selected. Tap any item you don\'t want to remove it.' : S.picked.size ? `${S.picked.size} of ${all.length} items selected · <button class="linkbtn" id="pickAll">Select all</button>` : '<b style="color:var(--chili)">Pick at least one item.</b> <button class="linkbtn" id="pickAll">Select all</button>'}</p>
      </div>
      <div class="step ${S.want !== true ? 'locked' : ''} ${s2done ? 'done' : ''}">
        <p class="step-title"><span class="num">${s2done ? '✓' : 3}</span>How many people are eating?</p>
        <div class="people" style="--n:${st.maxPeople}">${Array.from({ length: st.maxPeople }, (_, i) => i + 1).map((n) => `
          <button class="pp ${S.people === n ? 'on' : ''}" data-people="${n}"><span class="plates">${'<i></i>'.repeat(n)}</span><b>${n}</b><small>${n === 1 ? 'person' : 'people'}</small></button>`).join('')}</div>
        <p class="hint">We can prepare meals for up to ${st.maxPeople} people per order.</p>
      </div>
      <div class="step ${S.want !== true ? 'locked' : ''} ${s3done ? 'done' : ''}">
        <p class="step-title"><span class="num">${s3done ? '✓' : 4}</span>${S.me ? 'Where should we deliver?' : 'Tell us who you are'}</p>
        <div id="step3"></div>
      </div>
    </div>
    <aside class="card summary">${summaryHTML()}</aside>
  </div>`;

  body.querySelectorAll('[data-want]').forEach((b) => b.onclick = () => { S.want = b.dataset.want === 'yes'; renderOrder(); });
  body.querySelectorAll('[data-people]').forEach((b) => b.onclick = () => { S.people = +b.dataset.people; renderOrder(); });
  body.querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => {
    const id = b.dataset.pick; S.picked.has(id) ? S.picked.delete(id) : S.picked.add(id); renderOrder();
  });
  const pa = $('#pickAll'); if (pa) pa.onclick = () => { pickAll(); renderOrder(); };
  renderStep3();
  const cb = $('#confirmBtn'); if (cb) cb.onclick = confirmOrder;
  const ce = $('#cancelEdit'); if (ce) ce.onclick = () => { S.editing = false; renderOrder(); };
}

function summaryHTML() {
  const { menu, date, settings } = S.info;
  const ready = S.want === true && S.picked.size > 0 && S.me && S.addressId;
  const shown = S.want === true ? pickedItems() : menu.items;
  const addr = S.me?.user.addresses.find((a) => a.id === S.addressId);
  return `<h3>Your lunch</h3><p class="date">${fmtDate(date)} · ${esc(settings.deliveryWindow)}</p>
    <ul class="sum-items">${shown.length ? '' : '<li style="color:var(--ink-3)">No items selected yet</li>'}${shown.map((i) => `<li><i style="background:${kindOf(i.kind).color};box-shadow:0 0 0 2px ${kindOf(i.kind).rim}33"></i><span style="flex:1">${esc(i.name)}</span>${itemPrice(i) ? `<span class="sum-price">${rupee(itemPrice(i))}</span>` : ''}</li>`).join('')}</ul>
    <div class="sum-line"><span>Per person</span><b>${shown.length ? rupee(perHead(shown)) : '—'}</b></div>
    <div class="sum-line"><span>People</span><b>${S.want === true ? '× ' + S.people : '—'}</b></div>
    <div class="sum-line"><span>Deliver to</span><b style="text-align:right;max-width:60%;overflow-wrap:anywhere">${addr ? esc(addr.label) : '—'}</b></div>
    <div class="sum-line"><span>Delivery</span><b>${settings.deliveryCharge ? rupee(settings.deliveryCharge) : 'Free'}</b></div>
    <div class="sum-line sum-total"><span>Total</span><b>${S.want === true && shown.length ? rupee(S.people * perHead(shown) + (settings.deliveryCharge || 0)) : '—'}</b></div>
    ${settings.deliveryCharge ? `<p class="hint" style="margin:0 0 4px">Free delivery on <a href="#plans">monthly plans</a>.</p>` : ''}
    <div class="field" style="margin:12px 0 14px"><label for="note">Note for the kitchen (optional)</label>
      <textarea id="note" maxlength="200" placeholder="Less spicy, no onion, call on arrival…" ${S.want !== true ? 'disabled' : ''}>${esc(S.note)}</textarea></div>
    <button class="btn btn-primary btn-block" id="confirmBtn" ${ready && !S.busy ? '' : 'disabled'}>${S.busy ? 'Confirming…' : S.editing ? 'Update my order' : 'Confirm my lunch'}</button>
    ${S.editing ? `<button class="btn btn-ghost btn-block" id="cancelEdit" style="margin-top:6px">Keep my existing order</button>` : ''}
    <p class="pay-note">${!S.want ? 'Choose “Yes” to start your order' : !S.picked.size ? 'Pick at least one item' : !S.me ? 'Sign in to choose an address' : !S.addressId ? 'Add a delivery address to continue' : 'Pay on delivery · Cash or UPI'}</p>`;
}

function renderStep3() {
  const el = $('#step3');
  if (!S.me) {
    el.innerHTML = authFormHTML('o');
    bindAuthForm('o', () => renderStep3(), afterSignIn);
    return;
  }
  const u = S.me.user;
  el.innerHTML = `<div class="addr-list">${u.addresses.map((a) => `
    <div class="addr ${S.addressId === a.id ? 'on' : ''}" data-addr="${a.id}" role="radio" aria-checked="${S.addressId === a.id}" tabindex="0">
      <span class="radio"></span>
      <div class="addr-body"><b>${esc(a.label)} ${u.defaultAddressId === a.id ? '<span class="badge">Default</span>' : ''}</b><p>${esc(addrText(a))}</p></div>
      <div class="addr-actions">
        <button class="icon-btn" data-edit="${a.id}" title="Edit address">Edit</button>
        ${u.defaultAddressId !== a.id ? `<button class="icon-btn" data-default="${a.id}" title="Make default">Set default</button>` : ''}
        <button class="icon-btn" data-del="${a.id}" title="Remove">✕</button></div>
    </div>`).join('')}
    <button class="add-addr" id="addAddr">+ Add a new address</button></div>`;
  el.querySelectorAll('[data-addr]').forEach((d) => {
    d.onclick = (e) => { if (e.target.closest('button')) return; S.addressId = d.dataset.addr; renderOrder(); };
    d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.click(); } };
  });
  el.querySelectorAll('[data-default]').forEach((b) => b.onclick = async () => {
    try { const r = await api('/api/addresses/' + b.dataset.default, { method: 'PATCH', body: { makeDefault: true } }); S.me.user = r.user; S.addressId = b.dataset.default; renderOrder(); toast('Default address updated'); } catch (e) { toast(e.message, true); }
  });
  el.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    if (!confirm('Remove this address?')) return;
    try { const r = await api('/api/addresses/' + b.dataset.del, { method: 'DELETE' }); S.me.user = r.user;
      if (S.addressId === b.dataset.del) S.addressId = r.user.defaultAddressId; renderOrder(); } catch (e) { toast(e.message, true); }
  });
  $('#addAddr').onclick = () => openAddressModal();
  el.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openAddressModal(null, u.addresses.find((x) => x.id === b.dataset.edit)));
}

// Add or edit an address. onDone: what to show after saving or cancelling (default: the booking form)
function openAddressModal(onDone, existing) {
  const root = $('#modalRoot');
  const first = !S.me.user.addresses.length;
  let label = existing ? existing.label : first ? 'Home' : (S.me.user.addresses.some((x) => x.label === 'Work') ? 'Other' : 'Work');
  root.innerHTML = `<div class="modal-bg" id="mbg"><div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="mt">
    <h3 id="mt">${existing ? 'Edit address' : first ? 'Where should we deliver?' : 'Add a new address'}</h3>
    <p class="sub">Put the pin on your building so the delivery reaches the right door.</p>
    <form class="form" id="addrForm">
      <div class="field"><label>Save as</label><div class="label-chips">${['Home', 'Work', 'Other'].map((l) => `<button type="button" class="lchip ${l === label ? 'on' : ''}" data-l="${l}">${l === 'Home' ? '🏠' : l === 'Work' ? '🏢' : '📍'} ${l}</button>`).join('')}</div></div>
      ${addressFieldsHTML('ad', existing || {})}
      ${first || existing ? '' : `<label class="check"><input type="checkbox" id="mkdef"> Make this my default address</label>`}
      <button class="btn btn-primary" type="submit">${existing ? 'Save address' : 'Save &amp; use this address'}</button>
      <button class="btn btn-ghost" type="button" id="mclose">Cancel</button>
    </form></div></div>`;
  mountAddressPicker('ad', existing || {});
  const close = () => { root.innerHTML = ''; if (onDone) onDone(); };
  $('#mclose').onclick = close;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') close(); };
  root.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { label = b.dataset.l; root.querySelectorAll('[data-l]').forEach((x) => x.classList.toggle('on', x === b)); });
  $('#addrForm').onsubmit = async (e) => {
    e.preventDefault();
    const addr = { ...readAddress('ad'), label };
    try {
      const r = existing
        ? await api('/api/addresses/' + existing.id, { method: 'PATCH', body: { address: addr } })
        : await api('/api/addresses', { method: 'POST', body: { ...addr, makeDefault: $('#mkdef')?.checked } });
      S.me.user = r.user; S.addressId = existing ? existing.id : r.address.id;
      close(); if (!onDone) renderOrder(); toast('Address saved 📍');
    } catch (err) { toast(err.message, true); }
  };
}

async function confirmOrder() {
  S.note = $('#note').value;
  S.busy = true; renderOrder();
  try {
    const r = await api('/api/orders', { method: 'POST', body: { people: S.people, addressId: S.addressId, note: S.note, items: [...S.picked] } });
    const wasEdit = S.editing;
    S.me.current = r.order; S.editing = false; S.busy = false;
    S.info = await api('/api/menu'); S.loadedAt = Date.now();
    renderOrder(); renderStatus();
    $('#order').scrollIntoView({ behavior: 'smooth' });
    toast(wasEdit ? 'Order updated ✓' : 'Order placed! 🎉');
  } catch (e) { S.busy = false; renderOrder(); toast(e.message, true); }
}

function renderSuccess(o) {
  const { open, settings } = S.info;
  const canChange = open && minutesLeft() > 0;
  $('#orderBody').innerHTML = `<div class="card success">
    <svg class="tick" viewBox="0 0 84 84"><circle cx="42" cy="42" r="42"/><path d="M26 43 l11 11 l21 -23"/></svg>
    <h3>Order placed!</h3>
    <p>Thank you, ${esc(o.name.split(' ')[0])}. The kitchen has your order and will call you on <b>${esc(o.phone)}</b> to confirm.
      We'll deliver ${o.people} ${o.people === 1 ? 'meal' : 'meals'} on <b>${fmtDate(o.date)}</b> between ${esc(settings.deliveryWindow)}.</p>
    <div class="success-grid">
      <div class="ticket">
        <div class="ticket-row"><span>Order no.</span><b>#${esc(o.id)}</b></div>
        <div class="ticket-row"><span>Your items</span><b>${o.items.map(esc).join(', ')}</b></div>
        <div class="ticket-row"><span>People</span><b>${o.people}</b></div>
        <div class="ticket-row"><span>Deliver to</span><b>${esc(o.address.label)} · ${esc(addrText(o.address))}</b></div>
        ${o.note ? `<div class="ticket-row"><span>Note</span><b>${esc(o.note)}</b></div>` : ''}
        ${o.delivery ? `<div class="ticket-row"><span>Food + delivery</span><b>${rupee(o.food)} + ${rupee(o.delivery)}</b></div>` : ''}
        <div class="ticket-row" style="border-top:1px dashed var(--line);margin-top:6px;padding-top:12px"><span>Total</span><b style="font-size:1.15rem">${rupee(o.total)}</b></div>
        <div class="ticket-row"><span>Payment</span><b>${o.paid ? '<span class="pill ok">Paid ✓</span>' : '<span class="pill due">Pending</span>'}</b></div>
      </div>
      ${o.paid ? '' : payQRHTML(settings, o.total, o.id)}
    </div>
    ${canChange ? `<div class="actions"><button class="btn btn-soft" id="editOrder">✏️ Change order</button><button class="btn btn-ghost" id="cancelOrder">Cancel order</button></div>
      <p class="hint">You can change or cancel until ${fmtTime(settings.cutoffTime)} tonight.</p>` : `<p class="hint">The kitchen is preparing your meal. For changes, please call us${settings.phone ? ' on ' + esc(settings.phone) : ''}.</p>`}
  </div>`;
  if (!canChange) return;
  $('#editOrder').onclick = () => { S.editing = true; S.want = true; renderOrder(); };
  $('#cancelOrder').onclick = async () => {
    if (!confirm('Cancel your lunch for tomorrow?')) return;
    try { await api('/api/orders/' + o.id, { method: 'DELETE' }); S.me.current = null; S.want = null; pickAll(); renderOrder(); toast('Order cancelled'); }
    catch (e) { toast(e.message, true); }
  };
}

boot();

// ---------- sign in / create account ----------
let AUTH_MODE = 'signin';
function authFormHTML(k) {
  const up = AUTH_MODE === 'signup';
  return `<div class="auth">
    <div class="auth-tabs" role="tablist">
      <button type="button" role="tab" class="auth-tab ${up ? '' : 'on'}" aria-selected="${!up}" data-mode="signin">Sign in</button>
      <button type="button" role="tab" class="auth-tab ${up ? 'on' : ''}" aria-selected="${up}" data-mode="signup">Create account</button>
    </div>
    <form class="form" id="${k}Auth" autocomplete="on">
      <div class="field"><label for="${k}User">${up ? 'Username (your name)' : 'Username or mobile number'}</label>
        <input id="${k}User" autocomplete="username" maxlength="40" required placeholder="${up ? 'e.g. Priya' : 'e.g. Mouli'}"></div>
      ${up ? `<div class="field"><label for="${k}Phone">Mobile number</label><input id="${k}Phone" inputmode="numeric" autocomplete="tel" maxlength="14" required placeholder="98765 43210"></div>` : ''}
      <div class="field"><label for="${k}Pass">Password</label>
        <input id="${k}Pass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required minlength="${up ? 4 : 1}" placeholder="${up ? 'At least 4 characters' : ''}"></div>
      <button class="btn btn-primary" type="submit">${up ? 'Create my account' : 'Sign in'}</button>
      <p class="hint" style="margin:0">${up ? 'We use your mobile number to call you on delivery.' : 'New here? Tap “Create account” above.'}</p>
    </form></div>`;
}
// rerender: redraws the form when switching tabs; done: called after a successful sign-in
function bindAuthForm(k, rerender, done) {
  document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { AUTH_MODE = b.dataset.mode; rerender(); });
  if (k !== 'o') setTimeout(() => $('#' + k + 'User')?.focus(), 30); // focus only inside pop-ups, so the page doesn't jump on load
  $('#' + k + 'Auth').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const up = AUTH_MODE === 'signup';
      const r = await api(up ? '/api/signup' : '/api/login', { method: 'POST',
        body: up ? { username: $('#' + k + 'User').value, phone: $('#' + k + 'Phone').value, password: $('#' + k + 'Pass').value }
                 : { username: $('#' + k + 'User').value, password: $('#' + k + 'Pass').value } });
      localStorage.setItem('ak_token', r.token);
      AUTH_MODE = 'signin';
      await loadMe();
      done(r.user);
    } catch (err) { toast(err.message, true); btn.disabled = false; }
  };
}
function openAuthModal(then) {
  const draw = () => {
    $('#modalRoot').innerHTML = `<div class="modal-bg" id="mbg"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="amt">
      <img class="modal-logo" src="logo-128.png" alt="" width="64" height="64">
      <h3 id="amt">${AUTH_MODE === 'signup' ? 'Create your account' : 'Welcome back'}</h3>
      <p class="sub">${AUTH_MODE === 'signup' ? 'Takes 30 seconds. Then tell us where to deliver.' : 'Sign in to order lunch or manage your plan.'}</p>
      ${authFormHTML('m')}<button class="btn btn-ghost btn-block" type="button" id="mclose" style="margin-top:6px">Not now</button></div></div>`;
    bindAuthForm('m', draw, (u) => { closeModal(); afterSignIn(u, then); });
    $('#mclose').onclick = closeModal;
    $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  };
  draw();
}
// after signing in: first-time setup if needed, then continue
function afterSignIn(u, then) {
  const go = () => {
    if (S.me.plan) toast(`Welcome back, ${S.me.user.name.split(' ')[0]}! Here is your monthly plan.`);
    else if (S.me.current) toast('Welcome back! You already have an order for tomorrow.');
    else toast(`Hi ${S.me.user.name.split(' ')[0]}! 👋`);
    renderAll();
    if (then) then();
  };
  if (!S.me.user.onboarded) openOnboarding(go); else go();
}

// ---------- first-time setup: home address → work address → people at home ----------
function openOnboarding(done) {
  const u = S.me.user, st = S.info.settings;
  const OB = { step: 1, home: u.addresses.find((a) => a.label === 'Home') || null, work: u.addresses.find((a) => a.label === 'Work') || null,
    skipWork: false, household: u.household || 1 };
  const steps = ['Home address', 'Work address', 'People at home'];
  const draw = () => {
    const dots = steps.map((t, i) => `<li class="${i + 1 < OB.step ? 'done' : i + 1 === OB.step ? 'on' : ''}"><span>${i + 1 < OB.step ? '✓' : i + 1}</span>${t}</li>`).join('');
    let body;
    if (OB.step === 1) body = `<p class="sub">Where do you live? Put the pin on your building.</p>${addressFieldsHTML('obh', OB.home || {})}
      <button class="btn btn-primary" type="submit">Save home address →</button>`;
    else if (OB.step === 2) body = `<p class="sub">Want lunch at work on some days? Add your office too. You can skip this.</p>${addressFieldsHTML('obw', OB.work || {})}
      <button class="btn btn-primary" type="submit">Save work address →</button>
      <button class="btn btn-ghost" type="button" id="obSkip">Skip, I only need home delivery</button>`;
    else body = `<p class="sub">How many people usually eat at home? We'll use this as your usual number of lunches. You can change it on any order.</p>
      <div class="people" style="--n:${st.maxPeople}">${Array.from({ length: st.maxPeople }, (_, i) => i + 1).map((n) => `
        <button type="button" class="pp ${OB.household === n ? 'on' : ''}" data-obp="${n}"><span class="plates">${'<i></i>'.repeat(n)}</span><b>${n}</b><small>${n === 1 ? 'person' : 'people'}</small></button>`).join('')}</div>
      <button class="btn btn-primary" type="submit">Finish setup</button>`;
    $('#modalRoot').innerHTML = `<div class="modal-bg"><div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="obt">
      <h3 id="obt">${OB.step === 1 ? `Welcome, ${esc(u.name.split(' ')[0])}! 👋` : steps[OB.step - 1]}</h3>
      <ol class="ob-steps">${dots}</ol>
      <form class="form" id="obForm">${body}
        ${OB.step > 1 ? `<button class="btn btn-ghost" type="button" id="obBack">← Back</button>` : ''}</form></div></div>`;
    if (OB.step === 1) mountAddressPicker('obh', OB.home || {});
    if (OB.step === 2) mountAddressPicker('obw', OB.work || {});
    document.querySelectorAll('[data-obp]').forEach((b) => b.onclick = () => { OB.household = +b.dataset.obp; draw(); });
    const back = $('#obBack'); if (back) back.onclick = () => { OB.step -= 1; draw(); };
    const skip = $('#obSkip'); if (skip) skip.onclick = () => { OB.skipWork = true; OB.work = null; OB.step = 3; draw(); };
    $('#obForm').onsubmit = async (e) => {
      e.preventDefault();
      if (OB.step === 1) {
        OB.home = readAddress('obh');
        if (!OB.home.flat || !OB.home.area) return toast('Please fill in your flat / house number and area.', true);
        OB.step = 2; return draw();
      }
      if (OB.step === 2) {
        OB.work = readAddress('obw'); OB.skipWork = false;
        if (!OB.work.flat || !OB.work.area) return toast('Please fill in the work address, or tap Skip.', true);
        OB.step = 3; return draw();
      }
      try {
        const r = await api('/api/profile', { method: 'POST', body: { home: OB.home, work: OB.skipWork ? null : OB.work, household: OB.household } });
        S.me.user = r.user; S.addressId = r.user.defaultAddressId; S.people = Math.min(r.user.household, st.maxPeople); PM.people = S.people;
        closeModal(); toast('Saved! You\'re all set 🎉'); done();
      } catch (err) {
        toast(err.message, true);
        if (/^Home/.test(err.message)) { OB.step = 1; draw(); } else if (/^Work/.test(err.message)) { OB.step = 2; draw(); }
      }
    };
  };
  draw();
}
