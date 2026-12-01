// Mana Inti Bhojanam — all business logic (menus, orders, monthly plans).
// Used by server.js (Node) and by the in-browser demo, so both behave identically.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('crypto'));
  else root.KitchenCore = factory(null);
})(typeof self !== 'undefined' ? self : this, function (nodeCrypto) {
  'use strict';

  const KIND_KEYS = ['dal', 'curry', 'sambar', 'rasam', 'chutney', 'rice', 'roti', 'curd', 'sweet', 'side'];
  // Default per-person price by dish type: dal & fry ₹45, sambar/rasam & chutney ₹40
  const KIND_PRICE = { dal: 45, curry: 45, sambar: 40, rasam: 40, chutney: 40 };

  const DEFAULT_PLANS = [
    { id: 'full', name: 'Full Meal', desc: 'Dal, fry, sambar or rasam and chutney, every day',
      kinds: ['dal', 'curry', 'sambar', 'rasam', 'chutney', 'rice', 'roti', 'curd'], dailyPrice: 170, meals: 26 },
    { id: 'basic', name: 'Dal & Fry', desc: "The day's dal and fry. Add other dishes any day you like",
      kinds: ['dal', 'curry', 'rice', 'roti'], dailyPrice: 90, meals: 26 },
  ];

  const DEFAULT_SETTINGS = {
    kitchenName: 'Mana Inti Bhojanam',
    tagline: 'Homemade meals. Happiness in every bite!',
    maxPeople: 4,
    deliveryCharge: 20, // per one-day order; monthly plans deliver free
    cutoffTime: '21:00', // orders for tomorrow close at this time today
    deliveryWindow: '12:30 PM – 1:30 PM',
    phone: '',
    upiId: '',   // e.g. yourname@okaxis. Until set, customers see a sample QR
    upiName: '', // name shown in the UPI app
    plans: DEFAULT_PLANS,
  };

  const STARTER_MENU = [
    { id: 'tdal', name: 'Tomato Dal', kind: 'dal', price: 45, desc: 'Toor dal cooked with ripe tomatoes, tempered with garlic & curry leaves', spicy: false },
    { id: 'bfry', name: 'Bendakaya Fry', kind: 'curry', price: 45, desc: 'Crispy okra fry with a touch of peanut masala', spicy: true },
    { id: 'rsm', name: 'Rasam', kind: 'rasam', price: 40, desc: 'Tangy, peppery tamarind rasam', spicy: false },
    { id: 'mchut', name: 'Mango Chutney', kind: 'chutney', price: 40, desc: 'Sweet & tangy raw mango chutney', spicy: false },
  ];

  const clone = (x) => JSON.parse(JSON.stringify(x));

  // ---------- passwords ----------
  // Passwords are never stored as typed: we keep a salted, repeated SHA-256 of them.
  // A small pure-JS SHA-256 is used so the browser demo and the Node server agree.
  const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const ror = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256(str) {
    const msg = new TextEncoder().encode(str);
    const len = msg.length, size = ((len + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(size); buf.set(msg); buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(size - 4, (len * 8) >>> 0); dv.setUint32(size - 8, Math.floor((len * 8) / 4294967296));
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const W = new Uint32Array(64);
    for (let i = 0; i < size; i += 64) {
      for (let t = 0; t < 16; t++) W[t] = dv.getUint32(i + t * 4);
      for (let t = 16; t < 64; t++) {
        const x = W[t - 15], y = W[t - 2];
        W[t] = (W[t - 16] + (ror(x, 7) ^ ror(x, 18) ^ (x >>> 3)) + W[t - 7] + (ror(y, 17) ^ ror(y, 19) ^ (y >>> 10))) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K256[t] + W[t]) >>> 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, '0')).join('');
  }
  function hashPassword(password, salt = null) {
    salt = salt || randomHexLate(8);
    let h = salt + ':' + String(password);
    for (let i = 0; i < 2000; i++) h = sha256(h + ':' + salt);
    return 'h1$' + salt + '$' + h;
  }
  function checkPassword(password, stored) {
    if (!stored || !stored.startsWith('h1$')) return false;
    const salt = stored.split('$')[1];
    const a = hashPassword(password, salt), b = stored;
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
  const userKey = (name) => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const clean = (s, max = 200) => String(s ?? '').trim().slice(0, max);
  const normPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);
  const int = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
  const itemPrice = (i) => (Number.isFinite(i.price) ? i.price : KIND_PRICE[i.kind] || 0);
  const sumPrice = (items) => items.reduce((a, i) => a + itemPrice(i), 0);
  function randomHexLate(n) { return randomHex(n); }
  function randomHex(n) {
    if (nodeCrypto) return nodeCrypto.randomBytes(n).toString('hex');
    return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function addDays(iso, n) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function nowParts(tz) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
  }

  function freshData(tz = 'Asia/Kolkata') {
    const d = { settings: clone(DEFAULT_SETTINGS), menus: {}, users: {}, sessions: {}, orders: [], subscriptions: [] };
    // First run: a ready-made menu for tomorrow so the site isn't empty
    d.menus[addDays(nowParts(tz).date, 1)] = { items: clone(STARTER_MENU), note: '', published: true, updatedAt: Date.now() };
    return d;
  }

  function cleanPlan(p) {
    const kinds = (Array.isArray(p.kinds) ? p.kinds : []).filter((k) => KIND_KEYS.includes(k));
    return {
      id: clean(p.id, 20).replace(/[^\w-]/g, '') || randomHex(3),
      name: clean(p.name, 40) || 'Monthly plan',
      desc: clean(p.desc, 120),
      kinds: kinds.length ? kinds : ['dal', 'curry'],
      dailyPrice: int(p.dailyPrice, 0, 5000, 0),
      meals: int(p.meals, 1, 60, 26),
    };
  }

  function createKitchen({ db, save = () => {}, adminUser = 'admin', adminPassword = null, adminPasswordHash = null, tz = 'Asia/Kolkata' }) {
    // fill in anything older data files are missing
    db.settings = { ...clone(DEFAULT_SETTINGS), ...(db.settings || {}) };
    if (!Array.isArray(db.settings.plans) || !db.settings.plans.length) db.settings.plans = clone(DEFAULT_PLANS);
    delete db.settings.pricePerMeal;
    for (const k of ['menus', 'users', 'sessions']) db[k] = db[k] || {};
    for (const k of ['orders', 'subscriptions', 'events']) db[k] = db[k] || [];
    // forget expired sign-ins (customers 60 days, kitchen 14 days)
    const SESSION_DAYS = { user: 60, admin: 14 };
    const expired = (sn) => !sn || Date.now() - (sn.at || 0) > SESSION_DAYS[sn.role] * 864e5;
    for (const [t, sn] of Object.entries(db.sessions)) if (expired(sn)) delete db.sessions[t];
    // the kitchen's activity feed (newest last, last 500 kept)
    function logEvent(type, who, text, extra = {}) {
      db.events.push({ id: randomHex(6), at: Date.now(), type, name: who.name, phone: who.phone, text, ...extra });
      if (db.events.length > 500) db.events.splice(0, db.events.length - 500);
    }

    // pass either the password (server, from env) or an already-hashed one (demo, so the password isn't in the page source)
    const adminHash = adminPasswordHash || (adminPassword ? hashPassword(adminPassword) : null);
    const now = () => nowParts(tz);
    const tomorrow = () => addDays(now().date, 1);
    function ordersOpen(date) {
      const { date: today, time } = now();
      const menu = db.menus[date];
      if (!menu || !menu.published || !menu.items.length) return false;
      if (date !== addDays(today, 1)) return date > addDays(today, 1);
      return time < db.settings.cutoffTime;
    }
    const publishedMenu = (date) => { const m = db.menus[date]; return m && m.published && m.items.length ? m : null; };

    const ok = (body) => ({ status: 200, body });
    const fail = (status, error, extra) => ({ status, body: { error, ...extra } });
    const publicUser = (u) => ({ name: u.name, username: u.username || u.name, phone: u.phone, addresses: u.addresses,
      defaultAddressId: u.defaultAddressId, household: u.household || 1, onboarded: !!u.onboarded });
    const findUser = (login) => {
      const key = userKey(login), phone = normPhone(login);
      return Object.values(db.users).find((u) => userKey(u.username || u.name) === key) || (phone.length === 10 ? db.users[phone] : null) || null;
    };
    const startSession = (u) => { const t = randomHex(24); db.sessions[t] = { role: 'user', phone: u.phone, at: Date.now() }; return t; };
    // create a customer account if it doesn't exist yet (used to set up the owner's own accounts)
    function ensureCustomer({ name, phone, password }) {
      phone = normPhone(phone);
      if (db.users[phone] || findUser(name)) return false;
      db.users[phone] = { phone, name, username: name, pass: hashPassword(password), addresses: [], defaultAddressId: null,
        household: 1, onboarded: false, createdAt: Date.now() };
      save();
      return true;
    }
    const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
    // an address: map pin (lat/lng) + flat, building, street, area, landmark, pincode
    const cleanAddressFull = (a) => {
      const flat = clean(a.flat, 60), building = clean(a.building, 80), street = clean(a.street, 100);
      const lat = num(a.lat, -90, 90), lng = num(a.lng, -180, 180);
      const line1 = [flat, building, street].filter(Boolean).join(', ') || clean(a.line1, 160);
      return {
        label: clean(a.label, 30) || 'Home', line1, flat, building, street,
        landmark: clean(a.landmark, 100), area: clean(a.area, 80), city: clean(a.city, 60), pincode: clean(a.pincode, 10).replace(/\D/g, ''),
        lat: lat !== null && lng !== null ? Math.round(lat * 1e6) / 1e6 : null, lng: lat !== null && lng !== null ? Math.round(lng * 1e6) / 1e6 : null,
        accuracy: num(a.accuracy, 0, 100000) !== null ? Math.round(a.accuracy) : null, located: clean(a.located, 200),
      };
    };
    const addressProblem = (a) => (a.line1.length < 3 ? 'Please enter your flat / house number and building.'
      : !a.area ? 'Please enter your area or locality.' : a.pincode && a.pincode.length !== 6 ? 'Please enter a 6-digit pincode.' : null);
    const LIVE = ['confirmed', 'delivered'];

    // ---------- monthly plans ----------
    // A plan is a bundle of N lunches. Every day the kitchen publishes a menu, each active
    // subscriber is booked automatically. Skipped (cancelled) days are not counted.
    const used = (sub) => db.orders.filter((o) => o.subId === sub.id && LIVE.includes(o.status)).length;
    const left = (sub) => Math.max(0, sub.meals - used(sub));
    const hasUpcoming = (sub) => db.orders.some((o) => o.subId === sub.id && o.date >= tomorrow() && o.status === 'confirmed');
    function subStatus(sub) {
      if (sub.status === 'cancelled') return 'cancelled';
      return left(sub) > 0 || hasUpcoming(sub) ? 'active' : 'completed';
    }
    const activeSub = (phone) => db.subscriptions.find((s) => s.phone === phone && subStatus(s) === 'active') || null;
    function includedItems(sub, menu) {
      const inc = menu.items.filter((i) => sub.kinds.includes(i.kind));
      return inc.length ? inc : menu.items; // if no dish matches the plan, include the whole menu
    }
    // Work out a plan order's dishes and what to collect for extras
    function pricePlanOrder(o, sub, menu) {
      const inc = includedItems(sub, menu);
      const extras = menu.items.filter((i) => (o.extraIds || []).includes(i.id) && !inc.includes(i));
      const all = inc.concat(extras);
      o.extraIds = extras.map((i) => i.id);
      o.includedIds = inc.map((i) => i.id);
      o.items = all.map((i) => i.name);
      o.itemIds = all.map((i) => i.id);
      o.extraItems = extras.map((i) => i.name);
      o.planPeople = sub.people;
      o.people = sub.people + (o.extraPeople || 0);
      o.price = sumPrice(all); // full price per person for the day
      // extra people pay for the whole day's dishes; plan people pay only for added dishes
      o.total = (o.extraPeople || 0) * sumPrice(all) + sub.people * sumPrice(extras);
    }
    function ensurePlanOrders(date) {
      const menu = publishedMenu(date);
      if (!menu || date < tomorrow()) return;
      let changed = false;
      for (const sub of db.subscriptions) {
        if (sub.status === 'cancelled' || sub.startDate > date) continue;
        const existing = db.orders.find((o) => o.subId === sub.id && o.date === date);
        if (existing) {
          if (existing.status === 'confirmed' || existing.status === 'skipped') { pricePlanOrder(existing, sub, menu); changed = true; }
          continue;
        }
        if (left(sub) <= 0) continue;
        const user = db.users[sub.phone];
        const o = {
          id: randomHex(5).toUpperCase(), date, phone: sub.phone, name: user ? user.name : sub.name,
          source: 'plan', subId: sub.id, planName: sub.planName, extraPeople: 0, extraIds: [],
          address: { ...sub.address }, note: '', status: 'confirmed', createdAt: Date.now(),
        };
        pricePlanOrder(o, sub, menu);
        db.orders.push(o);
        changed = true;
      }
      if (changed) save();
    }
    function planView(sub) {
      if (!sub) return null;
      const t = tomorrow();
      return {
        ...sub, used: used(sub), left: left(sub), state: subStatus(sub),
        tomorrow: db.orders.find((o) => o.subId === sub.id && o.date === t) || null,
        upcomingStart: sub.startDate > t ? sub.startDate : null,
      };
    }

    // ---------- request handler ----------
    function handle({ method: m, path: p, query, body = {}, token }) {
      const q = (k) => (query && (typeof query.get === 'function' ? query.get(k) : query[k])) || null;
      let mm;

      if (m === 'GET' && p === '/api/menu') {
        const date = tomorrow();
        return ok({ date, now: now(), settings: db.settings, menu: publishedMenu(date), open: ordersOpen(date) });
      }
      // sign in with username (or mobile number) + password
      if (m === 'POST' && p === '/api/login') {
        const u = findUser(clean(body.username, 60));
        if (!u || !checkPassword(String(body.password || ''), u.pass)) return fail(401, 'That username and password don\'t match. Please try again.');
        const t = startSession(u); save();
        return ok({ token: t, user: publicUser(u) });
      }
      // create a new customer account
      if (m === 'POST' && p === '/api/signup') {
        const name = clean(body.username, 40), phone = normPhone(body.phone), password = String(body.password || '');
        if (name.length < 2) return fail(400, 'Please choose a username (your name works well).');
        if (phone.length !== 10) return fail(400, 'Please enter a valid 10-digit mobile number.');
        if (password.length < 4) return fail(400, 'Please choose a password with at least 4 characters.');
        if (db.users[phone]) return fail(400, 'An account with this mobile number already exists. Please sign in.');
        if (findUser(name) || userKey(name) === userKey(adminUser)) return fail(400, 'That username is taken. Please try another.');
        const u = db.users[phone] = { phone, name, username: name, pass: hashPassword(password), addresses: [], defaultAddressId: null,
          household: 1, onboarded: false, createdAt: Date.now() };
        logEvent('signup', u, 'New customer signed up');
        const t = startSession(u); save();
        return ok({ token: t, user: publicUser(u) });
      }
      if (p.startsWith('/api/admin')) return admin(m, p, body, q, token);

      const s = token && db.sessions[token] && !expired(db.sessions[token]) ? db.sessions[token] : null;
      const user = s && s.role === 'user' ? db.users[s.phone] : null;
      if (!user) return fail(401, 'Please sign in.');

      if (m === 'GET' && p === '/api/me') {
        const date = tomorrow();
        ensurePlanOrders(date);
        const mine = db.orders.filter((o) => o.phone === user.phone).sort((a, b) => b.createdAt - a.createdAt);
        const lastPlan = db.subscriptions.filter((x) => x.phone === user.phone).sort((a, b) => b.createdAt - a.createdAt)[0];
        return ok({
          user: publicUser(user),
          current: mine.find((o) => o.date === date && o.source !== 'plan' && o.status !== 'cancelled') || null,
          plan: planView(activeSub(user.phone)),
          lastPlan: lastPlan ? planView(lastPlan) : null,
          history: mine.slice(0, 10),
        });
      }
      if (m === 'POST' && p === '/api/logout') { delete db.sessions[token]; save(); return ok({ ok: true }); }

      // first-time setup: home + work address and how many people at home
      if (m === 'POST' && p === '/api/profile') {
        const home = body.home ? cleanAddressFull({ ...body.home, label: 'Home' }) : null;
        const work = body.work ? cleanAddressFull({ ...body.work, label: 'Work' }) : null;
        const hp = home && addressProblem(home), wp = work && addressProblem(work);
        if (hp) return fail(400, 'Home address: ' + hp);
        if (wp) return fail(400, 'Work address: ' + wp);
        if (!home && !work && !user.addresses.length) return fail(400, 'Please add at least one address.');
        for (const a of [home, work].filter(Boolean)) {
          const existing = user.addresses.find((x) => x.label === a.label);
          if (existing) Object.assign(existing, a); else user.addresses.push({ id: randomHex(4), ...a });
        }
        const h = user.addresses.find((x) => x.label === 'Home') || user.addresses[0];
        if (!user.defaultAddressId || !user.addresses.some((x) => x.id === user.defaultAddressId)) user.defaultAddressId = h.id;
        if (body.household !== undefined) user.household = int(body.household, 1, db.settings.maxPeople, 1);
        user.onboarded = true;
        save();
        return ok({ user: publicUser(user) });
      }
      if (m === 'POST' && p === '/api/addresses') {
        const a = cleanAddressFull(body);
        const prob = addressProblem(a); if (prob) return fail(400, prob);
        const addr = { id: randomHex(4), ...a };
        user.addresses.push(addr);
        if (body.makeDefault || !user.defaultAddressId) user.defaultAddressId = addr.id;
        save();
        return ok({ user: publicUser(user), address: addr });
      }
      if ((mm = p.match(/^\/api\/addresses\/(\w+)$/))) {
        const a = user.addresses.find((x) => x.id === mm[1]);
        if (!a) return fail(404, 'Address not found.');
        if (m === 'DELETE') {
          user.addresses = user.addresses.filter((x) => x.id !== a.id);
          if (user.defaultAddressId === a.id) user.defaultAddressId = user.addresses[0] ? user.addresses[0].id : null;
        } else {
          if (body.address) {
            const upd = cleanAddressFull({ ...body.address, label: body.address.label || a.label });
            const prob = addressProblem(upd); if (prob) return fail(400, prob);
            Object.assign(a, upd);
          }
          if (body.makeDefault) user.defaultAddressId = a.id;
        }
        save();
        return ok({ user: publicUser(user) });
      }

      // one-day order
      if (m === 'POST' && p === '/api/orders') {
        const date = tomorrow();
        if (!ordersOpen(date)) return fail(400, 'Sorry, orders for tomorrow are closed.');
        if (activeSub(user.phone)) return fail(400, 'You are on a monthly plan. Change tomorrow\'s meal from your plan instead.');
        const people = int(body.people, 0, 99, 0);
        if (!(people >= 1 && people <= db.settings.maxPeople)) return fail(400, `You can order for 1 to ${db.settings.maxPeople} people.`);
        const addr = user.addresses.find((x) => x.id === body.addressId);
        if (!addr) return fail(400, 'Please choose a delivery address.');
        const menu = db.menus[date];
        const wanted = Array.isArray(body.items) ? body.items.map(String) : menu.items.map((i) => i.id);
        const chosen = menu.items.filter((i) => wanted.includes(i.id));
        if (!chosen.length) return fail(400, 'Please pick at least one item.');
        const perHead = sumPrice(chosen);
        const delivery = int(db.settings.deliveryCharge, 0, 1000, 0);
        let o = db.orders.find((x) => x.date === date && x.phone === user.phone && x.source !== 'plan' && x.status !== 'cancelled');
        const fields = {
          people, address: { ...addr }, note: clean(body.note, 200), items: chosen.map((i) => i.name),
          itemIds: chosen.map((i) => i.id), price: perHead, food: people * perHead, delivery, total: people * perHead + delivery, name: user.name, updatedAt: Date.now(),
        };
        const isNew = !o;
        if (o) Object.assign(o, fields);
        else { o = { id: randomHex(5).toUpperCase(), date, phone: user.phone, status: 'confirmed', paid: false, createdAt: Date.now(), ...fields }; db.orders.push(o); }
        logEvent(isNew ? 'order' : 'order_change', user, `${isNew ? 'New order' : 'Order changed'}: ${people} ${people === 1 ? 'meal' : 'meals'} (${o.items.join(', ')}) to ${addr.label}${addr.area ? ', ' + addr.area : ''}. ₹${o.total}`, { orderId: o.id, date });
        save();
        return ok({ order: o });
      }
      if ((mm = p.match(/^\/api\/orders\/(\w+)$/)) && m === 'DELETE') {
        const o = db.orders.find((x) => x.id === mm[1] && x.phone === user.phone && x.source !== 'plan');
        if (!o) return fail(404, 'Order not found.');
        if (!ordersOpen(o.date)) return fail(400, 'It is too late to cancel this order.');
        o.status = 'cancelled'; o.updatedAt = Date.now();
        logEvent('order_cancel', user, `Cancelled their order for ${o.date}`, { orderId: o.id, date: o.date });
        save();
        return ok({ order: o });
      }

      // start a monthly plan
      if (m === 'POST' && p === '/api/subscribe') {
        if (activeSub(user.phone)) return fail(400, 'You already have an active monthly plan.');
        const plan = db.settings.plans.find((x) => x.id === body.planId);
        if (!plan) return fail(400, 'Please choose a plan.');
        const people = int(body.people, 0, 99, 0);
        if (!(people >= 1 && people <= db.settings.maxPeople)) return fail(400, `A plan can be for 1 to ${db.settings.maxPeople} people.`);
        const addr = user.addresses.find((x) => x.id === body.addressId);
        if (!addr) return fail(400, 'Please choose a delivery address.');
        const t = tomorrow();
        const startDate = ordersOpen(t) || !publishedMenu(t) ? t : addDays(t, 1);
        const sub = {
          id: randomHex(4), phone: user.phone, name: user.name, planId: plan.id, planName: plan.name, kinds: plan.kinds.slice(),
          dailyPrice: plan.dailyPrice, meals: plan.meals, people, address: { ...addr },
          amount: plan.dailyPrice * plan.meals * people, paid: false, status: 'active', startDate, createdAt: Date.now(),
        };
        db.subscriptions.push(sub);
        logEvent('plan_start', user, `Started the ${plan.name} plan for ${people} ${people === 1 ? 'person' : 'people'} (${plan.meals} lunches, ₹${sub.amount}) to ${addr.label}${addr.area ? ', ' + addr.area : ''}`, { subId: sub.id, date: startDate });
        // a one-day order for the start date is replaced by the plan meal
        let replaced = false;
        for (const o of db.orders) {
          if (o.phone === user.phone && o.date === startDate && o.source !== 'plan' && o.status === 'confirmed') { o.status = 'cancelled'; replaced = true; }
        }
        save();
        ensurePlanOrders(startDate);
        return ok({ plan: planView(sub), replacedOrder: replaced });
      }

      // change tomorrow's plan meal: skip / bring back / add people / add dishes
      if (m === 'POST' && p === '/api/plan/tomorrow') {
        const sub = activeSub(user.phone);
        if (!sub) return fail(400, 'You don\'t have an active plan.');
        const date = tomorrow();
        if (!ordersOpen(date)) return fail(400, 'Changes for tomorrow are closed. Please call the kitchen.');
        ensurePlanOrders(date);
        const o = db.orders.find((x) => x.subId === sub.id && x.date === date);
        if (!o) return fail(400, 'There is no plan meal for tomorrow.');
        if (body.skip === true) o.status = 'skipped';
        if (body.skip === false && o.status === 'skipped') {
          if (left(sub) <= 0) return fail(400, 'No lunches left on your plan.');
          o.status = 'confirmed';
        }
        if (body.extraPeople !== undefined) o.extraPeople = int(body.extraPeople, 0, Math.max(0, db.settings.maxPeople - sub.people), 0);
        if (Array.isArray(body.extraItems)) o.extraIds = body.extraItems.map(String);
        if (body.note !== undefined) o.note = clean(body.note, 200);
        o.updatedAt = Date.now();
        pricePlanOrder(o, sub, db.menus[date]);
        const what = body.skip === true ? 'Skipped tomorrow’s plan lunch' : body.skip === false ? 'Brought back tomorrow’s plan lunch'
          : `Changed tomorrow’s plan lunch: ${o.people} ${o.people === 1 ? 'meal' : 'meals'}${o.extraItems.length ? ' + ' + o.extraItems.join(', ') : ''}${o.total ? `, collect ₹${o.total}` : ''}`;
        logEvent(body.skip === true ? 'plan_skip' : 'plan_change', user, what, { orderId: o.id, date });
        save();
        return ok({ plan: planView(sub) });
      }

      return fail(404, 'Not found');
    }

    function admin(m, p, body, q, token) {
      if (m === 'POST' && p === '/api/admin/login') {
        const okUser = userKey(body.username) === userKey(adminUser);
        const okPass = checkPassword(String(body.password || ''), adminHash);
        if (!okUser || !okPass) return fail(401, 'That username and password don\'t match.');
        const t = randomHex(24);
        db.sessions[t] = { role: 'admin', at: Date.now() };
        save();
        return ok({ token: t });
      }
      const as = token && db.sessions[token];
      if (!as || as.role !== 'admin' || expired(as)) return fail(401, 'Please sign in to the kitchen again.');
      let mm;

      if (m === 'GET' && p === '/api/admin/overview') {
        return ok({ tomorrow: tomorrow(), now: now(), settings: db.settings, customers: Object.keys(db.users).length,
          activePlans: db.subscriptions.filter((x) => subStatus(x) === 'active').length });
      }
      if (m === 'GET' && p === '/api/admin/menu') {
        const date = q('date') || tomorrow();
        const recent = Object.entries(db.menus).filter(([d]) => d !== date).sort(([a], [b]) => b.localeCompare(a)).slice(0, 6)
          .map(([d, mn]) => ({ date: d, items: mn.items }));
        return ok({ date, menu: db.menus[date] || null, recent });
      }
      if (m === 'PUT' && p === '/api/admin/menu') {
        const date = clean(body.date, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400, 'Bad date.');
        const items = (Array.isArray(body.items) ? body.items : []).slice(0, 15).map((i) => ({
          id: clean(i.id, 20) || randomHex(4), name: clean(i.name, 50), desc: clean(i.desc, 120),
          kind: KIND_KEYS.includes(i.kind) ? i.kind : 'curry', spicy: !!i.spicy, price: int(i.price, 0, 10000, 0),
        })).filter((i) => i.name);
        db.menus[date] = { items, note: clean(body.note, 200), published: !!body.published, updatedAt: Date.now() };
        save();
        ensurePlanOrders(date);
        return ok({ menu: db.menus[date] });
      }
      if (m === 'GET' && p === '/api/admin/orders') {
        const date = q('date') || tomorrow();
        ensurePlanOrders(date);
        return ok({ date, orders: db.orders.filter((o) => o.date === date).sort((a, b) => a.createdAt - b.createdAt) });
      }
      if ((mm = p.match(/^\/api\/admin\/orders\/(\w+)$/)) && m === 'PATCH') {
        const o = db.orders.find((x) => x.id === mm[1]);
        if (!o) return fail(404, 'Not found');
        if (['confirmed', 'delivered', 'cancelled', 'skipped'].includes(body.status)) o.status = body.status;
        if (body.paid !== undefined) o.paid = !!body.paid;
        o.updatedAt = Date.now(); save();
        return ok({ order: o });
      }
      if (m === 'GET' && p === '/api/admin/activity') {
        const since = Number(q('since')) || 0;
        return ok({ events: db.events.filter((e) => e.at > since).slice(-50), now: Date.now() });
      }
      if (m === 'GET' && p === '/api/admin/customers') {
        const t = tomorrow();
        ensurePlanOrders(t);
        const list = Object.values(db.users).map((u) => {
          const mine = db.orders.filter((o) => o.phone === u.phone);
          const sub = activeSub(u.phone);
          const next = mine.find((o) => o.date === t && ['confirmed', 'delivered', 'skipped'].includes(o.status));
          return { ...publicUser(u), createdAt: u.createdAt || 0, orders: mine.filter((o) => LIVE.includes(o.status)).length,
            plan: sub ? { planName: sub.planName, people: sub.people, left: left(sub), meals: sub.meals, paid: sub.paid } : null,
            tomorrow: next ? { status: next.status, people: next.people, items: next.items, source: next.source || 'day' } : null };
        }).sort((a, b) => b.createdAt - a.createdAt);
        return ok({ customers: list });
      }
      if (m === 'GET' && p === '/api/admin/subscriptions') {
        ensurePlanOrders(tomorrow());
        const subs = db.subscriptions.slice().sort((a, b) => b.createdAt - a.createdAt).map((s) => {
          const u = db.users[s.phone];
          return { ...planView(s), name: u ? u.name : s.name };
        });
        return ok({ subscriptions: subs });
      }
      if ((mm = p.match(/^\/api\/admin\/subscriptions\/(\w+)$/)) && m === 'PATCH') {
        const sub = db.subscriptions.find((x) => x.id === mm[1]);
        if (!sub) return fail(404, 'Not found');
        if (body.paid !== undefined) sub.paid = !!body.paid;
        if (body.status === 'cancelled' || body.status === 'active') {
          sub.status = body.status;
          if (body.status === 'cancelled') {
            // remove upcoming plan meals
            for (const o of db.orders) if (o.subId === sub.id && o.date >= tomorrow() && o.status === 'confirmed') o.status = 'cancelled';
          }
        }
        if (body.meals !== undefined) sub.meals = int(body.meals, 1, 365, sub.meals);
        save();
        return ok({ subscription: planView(sub) });
      }
      if (m === 'PUT' && p === '/api/admin/plans') {
        const plans = (Array.isArray(body.plans) ? body.plans : []).slice(0, 6).map(cleanPlan);
        const ids = new Set();
        for (const pl of plans) { while (ids.has(pl.id)) pl.id += 'x'; ids.add(pl.id); }
        db.settings.plans = plans;
        save();
        return ok({ settings: db.settings });
      }
      if (m === 'PUT' && p === '/api/admin/settings') {
        const st = db.settings;
        if (body.kitchenName !== undefined) st.kitchenName = clean(body.kitchenName, 40) || st.kitchenName;
        if (body.tagline !== undefined) st.tagline = clean(body.tagline, 100);
        if (body.maxPeople !== undefined) st.maxPeople = int(body.maxPeople, 1, 10, 4);
        if (body.cutoffTime !== undefined && /^\d{2}:\d{2}$/.test(body.cutoffTime)) st.cutoffTime = body.cutoffTime;
        if (body.deliveryWindow !== undefined) st.deliveryWindow = clean(body.deliveryWindow, 40);
        if (body.phone !== undefined) st.phone = clean(body.phone, 15);
        if (body.deliveryCharge !== undefined) st.deliveryCharge = int(body.deliveryCharge, 0, 1000, 0);
        if (body.upiId !== undefined) {
          const v = clean(body.upiId, 60).replace(/\s+/g, '');
          if (v && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v)) return fail(400, 'That UPI ID doesn\'t look right. It should look like name@okaxis.');
          st.upiId = v;
        }
        if (body.upiName !== undefined) st.upiName = clean(body.upiName, 50);
        save();
        return ok({ settings: st });
      }
      return fail(404, 'Not found');
    }

    return { handle, tomorrow, ensurePlanOrders, ensureCustomer };
  }

  return { createKitchen, freshData, addDays, nowParts, sha256, hashPassword, KIND_PRICE, KIND_KEYS, DEFAULT_PLANS, STARTER_MENU };
});
