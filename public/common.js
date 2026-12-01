// Shared helpers for customer + kitchen pages
const KINDS = {
  dal:     { label: 'Dal',        color: '#f2b630', rim: '#d99a14' },
  curry:   { label: 'Curry / Fry', color: '#7ba33f', rim: '#5d8327' },
  sambar:  { label: 'Sambar',     color: '#e0782a', rim: '#bf5b14' },
  rasam:   { label: 'Rasam',      color: '#c8442b', rim: '#a12f19' },
  chutney: { label: 'Chutney / Pickle', color: '#8e3b1f', rim: '#6c2a12' },
  rice:    { label: 'Rice',       color: '#fbf6ea', rim: '#e3d6bd' },
  roti:    { label: 'Roti',       color: '#dcae6e', rim: '#b98a4c' },
  curd:    { label: 'Curd',       color: '#f6f3ec', rim: '#d9d2c3' },
  sweet:   { label: 'Sweet',      color: '#e99aae', rim: '#c9728a' },
  side:    { label: 'Side',       color: '#e8c77a', rim: '#c9a552' },
};
const kindOf = (k) => KINDS[k] || KINDS.curry;

// Default per-person price for a new dish, by type (the cook can change any dish's price)
const KIND_PRICE = { dal: 45, curry: 45, sambar: 40, rasam: 40, chutney: 40 };
const itemPrice = (i) => (Number.isFinite(Number(i.price)) && i.price !== '' && i.price != null ? Number(i.price) : KIND_PRICE[i.kind] || 0);
const perHead = (items) => items.reduce((a, i) => a + itemPrice(i), 0);

function bowlSVG(kind, size = 56) {
  const k = kindOf(kind);
  const speck = ['dal', 'sambar', 'curry', 'rasam'].includes(kind)
    ? `<circle cx="22" cy="24" r="1.6" fill="#fff" opacity=".55"/><circle cx="33" cy="20" r="1.2" fill="#2f7a43"/><circle cx="30" cy="30" r="1.4" fill="#fff" opacity=".4"/><circle cx="20" cy="31" r="1.1" fill="#2f7a43"/>`
    : kind === 'rice' ? `<circle cx="22" cy="24" r="1.2" fill="#e3d6bd"/><circle cx="30" cy="22" r="1.2" fill="#e3d6bd"/><circle cx="27" cy="31" r="1.2" fill="#e3d6bd"/>` : '';
  return `<svg class="bowl" width="${size}" height="${size}" viewBox="0 0 56 56" aria-hidden="true">
    <circle cx="28" cy="29" r="26" fill="#000" opacity=".06"/>
    <circle cx="28" cy="27" r="26" fill="#e9e2d6"/><circle cx="28" cy="27" r="22" fill="${k.rim}"/>
    <circle cx="28" cy="27" r="19" fill="${k.color}"/>${speck}
    <ellipse cx="20" cy="18" rx="6" ry="3" fill="#fff" opacity=".25" transform="rotate(-30 20 18)"/></svg>`;
}

// Thali illustration — bowls arranged around rice on a banana leaf
function thaliSVG(items) {
  const list = (items && items.length ? items : [
    { kind: 'dal' }, { kind: 'curry' }, { kind: 'sambar' }, { kind: 'rasam' }, { kind: 'chutney' },
  ]).filter((i) => i.kind !== 'rice').slice(0, 7);
  const n = list.length || 1;
  const bowls = list.map((it, i) => {
    const a = (-90 + (360 / n) * i) * Math.PI / 180;
    const x = 200 + Math.cos(a) * 112, y = 200 + Math.sin(a) * 112;
    const k = kindOf(it.kind);
    return `<g style="animation:rise .6s ${0.1 * i}s both">
      <circle cx="${x}" cy="${y + 4}" r="40" fill="#000" opacity=".1"/>
      <circle cx="${x}" cy="${y}" r="40" fill="#f1ece3"/><circle cx="${x}" cy="${y}" r="34" fill="${k.rim}"/>
      <circle cx="${x}" cy="${y}" r="30" fill="${k.color}"/>
      <circle cx="${x - 8}" cy="${y - 4}" r="2.4" fill="#fff" opacity=".5"/><circle cx="${x + 9}" cy="${y + 6}" r="2" fill="#2f7a43" opacity=".8"/>
      <ellipse cx="${x - 12}" cy="${y - 14}" rx="9" ry="4" fill="#fff" opacity=".28" transform="rotate(-30 ${x - 12} ${y - 14})"/></g>`;
  }).join('');
  return `<svg id="thali" viewBox="0 0 400 400" role="img" aria-label="Thali illustration">
    <defs><radialGradient id="plate" cx="50%" cy="42%"><stop offset="0" stop-color="#fbfaf7"/><stop offset=".8" stop-color="#d9d4cb"/><stop offset="1" stop-color="#b9b2a6"/></radialGradient>
    <linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f9a52"/><stop offset="1" stop-color="#2a6b36"/></linearGradient></defs>
    <path d="M30 330 C 10 200, 120 40, 330 30 C 380 140, 300 330, 60 370 Z" fill="url(#leaf)"/>
    <path d="M45 355 C 140 260, 240 140, 330 34" stroke="#9fd19a" stroke-width="3" fill="none" opacity=".6"/>
    <circle cx="200" cy="206" r="178" fill="#000" opacity=".12"/>
    <circle cx="200" cy="200" r="178" fill="url(#plate)"/><circle cx="200" cy="200" r="160" fill="#eeeae3"/>
    <circle cx="200" cy="200" r="160" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/>
    <g><ellipse cx="200" cy="206" rx="56" ry="46" fill="#000" opacity=".06"/>
      <path d="M150 205 q0 -45 50 -48 q50 3 50 48 q-10 22 -50 22 q-40 0 -50 -22z" fill="#fffdf6"/>
      <g fill="#ece3cf">${Array.from({ length: 22 }, (_, i) => `<ellipse cx="${160 + (i * 37) % 80}" cy="${175 + (i * 13) % 42}" rx="4" ry="1.6" transform="rotate(${i * 29} ${160 + (i * 37) % 80} ${175 + (i * 13) % 42})"/>`).join('')}</g>
      <path d="M190 160 l6 -10 l6 10" fill="#2f7a43"/></g>
    ${bowls}
  </svg>`;
}

const BRAND_MARK = `<img class="brand-mark" src="logo-128.png" alt="" width="46" height="46">`;

const api = async (path, opts = {}) => {
  const token = localStorage.getItem(opts.admin ? 'ak_admin' : 'ak_token');
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Request failed'); e.status = res.status; e.data = data; throw e; }
  return data;
};

function fmtDate(iso, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', opts);
}
function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupee = (n) => '₹' + Number(n).toLocaleString('en-IN');
const addrText = (a) => [a.line1, a.landmark && (/^(near|opp|beside|behind|next|in front)/i.test(a.landmark) ? a.landmark : 'Near ' + a.landmark), a.area, a.city, a.pincode].filter(Boolean).join(', ');
// Google Maps link: the exact pin when we have one, otherwise a search for the typed address
const mapsLink = (a) => a.lat != null && a.lng != null
  ? `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`
  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addrText(a))}`;

// Payment QR. With a UPI ID set in Settings it is a real UPI QR for the exact amount;
// until then it is a clearly marked sample that pays nobody.
function payQRHTML(settings, amount, ref) {
  const upi = settings.upiId;
  const payload = upi
    ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(settings.upiName || settings.kitchenName)}&am=${amount}&cu=INR&tn=${encodeURIComponent('Order ' + ref)}`
    : `SAMPLE QR - ${settings.kitchenName}. Payments are not set up yet. Order ${ref}, Rs ${amount}. Please wait for our call.`;
  let svg = '';
  try { const q = qrcode(0, 'M'); q.addData(payload); q.make(); svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { svg = ''; }
  return `<div class="pay-card ${upi ? '' : 'sample'}">
    <div class="qr" role="img" aria-label="${upi ? 'UPI payment QR code' : 'Sample QR code'}">${svg}${upi ? '' : '<span class="qr-ribbon">SAMPLE</span>'}</div>
    <div class="pay-txt">
      <b>${upi ? 'Pay with any UPI app' : 'Payment QR (sample)'}</b>
      <span class="pay-amt">${rupee(amount)}</span>
      ${upi ? `<small>Scan with Google Pay, PhonePe or Paytm. UPI ID: ${esc(upi)}</small>
        <a class="btn btn-soft btn-sm upi-btn" href="${esc(payload)}">Open UPI app</a>`
      : `<small>Online payment isn't set up yet. <b>Please don't pay now.</b> The kitchen will call you to confirm and share how to pay.</small>`}
    </div></div>`;
}

let toastTimer;
function toast(msg, err) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 2800);
}
window.addEventListener('scroll', () => document.querySelector('.topbar')?.classList.toggle('scrolled', scrollY > 8));
