// Mana Inti Bhojanam — zero-dependency Node.js server (Node 18+)
// Run:  node server.js
// Kitchen login: env ADMIN_USER / ADMIN_PASSWORD (default admin / Revathi)
// All business logic lives in lib/core.js (shared with the in-browser demo).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createKitchen, freshData } = require('./lib/core');

const PORT = process.env.PORT || 3000;
const TZ = process.env.KITCHEN_TZ || 'Asia/Kolkata';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Revathi';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'data.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------- storage ----------
let db;
try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { db = freshData(TZ); }
function save() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DATA_FILE);
}
// daily backup copy next to the data file (keeps the last 14 days)
function backup() {
  try {
    const dir = path.join(path.dirname(DATA_FILE), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(DATA_FILE, path.join(dir, `data-${new Date().toISOString().slice(0, 10)}.json`));
    const old = fs.readdirSync(dir).filter((f) => f.startsWith('data-')).sort().slice(0, -14);
    old.forEach((f) => fs.unlinkSync(path.join(dir, f)));
  } catch (e) { console.error('backup failed', e.message); }
}
const kitchen = createKitchen({ db, save, adminUser: ADMIN_USER, adminPassword: ADMIN_PASSWORD, tz: TZ });
// The owner's own customer account (password = mobile number). Created once.
kitchen.ensureCustomer({ name: 'Mouli', phone: '9493267919', password: '9493267919' });
save();
backup();
setInterval(backup, 6 * 3600e3).unref();

// ---------- helpers ----------
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https://tile.openstreetmap.org",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};
function send(res, code, body, extra = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extra });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 1e5) { reject(new Error('Too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('Bad JSON')); } });
    req.on('error', reject);
  });
}
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

// slow down password guessing: 10 wrong attempts per 15 minutes per IP
const fails = new Map();
function tooManyFails(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.since > 15 * 60e3) return false;
  return f.n >= 10;
}
function noteFail(ip) {
  const f = fails.get(ip);
  if (!f || Date.now() - f.since > 15 * 60e3) fails.set(ip, { n: 1, since: Date.now() });
  else f.n++;
}
setInterval(() => { for (const [ip, f] of fails) if (Date.now() - f.since > 15 * 60e3) fails.delete(ip); }, 60e3).unref();

// address lookup for the map pin (OpenStreetMap Nominatim: max 1 request/second, cached)
const geoCache = new Map();
let lastGeo = 0;
async function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const wait = Math.max(0, lastGeo + 1100 - Date.now());
  if (wait > 3000) return null; // too busy right now; the customer can type the address
  lastGeo = Date.now() + wait;
  await new Promise((r) => setTimeout(r, wait));
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${lat}&lon=${lng}`;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'ManaIntiBhojanam-lunch-orders/1.0 (home kitchen delivery site)' }, signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const a = j.address || {};
    const out = {
      area: a.suburb || a.neighbourhood || a.quarter || a.residential || a.city_district || a.village || a.town || '',
      street: a.road || a.pedestrian || '',
      building: a.building || a.amenity || a.house_name || '',
      city: a.city || a.town || a.county || a.state_district || '',
      pincode: (a.postcode || '').replace(/\D/g, '').slice(0, 6),
      display: String(j.display_name || '').split(',').slice(0, 4).join(',').trim(),
    };
    if (geoCache.size > 5000) geoCache.clear();
    geoCache.set(key, out);
    return out;
  } catch { return null; } finally { clearTimeout(timer); }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, url) {
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  if (p === '/admin' || p === '/kitchen') p = '/admin.html';
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY_HEADERS }); return res.end('Not found'); }
    const ext = path.extname(file);
    const cache = ext === '.html' ? 'no-cache' : p.startsWith('/vendor/') || ext === '.png' ? 'public, max-age=604800' : 'no-cache';
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache, ...SECURITY_HEADERS });
    res.end(data);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url);

    if (url.pathname === '/api/geo/reverse') {
      const lat = Number(url.searchParams.get('lat')), lng = Number(url.searchParams.get('lng'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return send(res, 400, { error: 'Bad location' });
      return send(res, 200, { place: await reverseGeocode(lat, lng) });
    }

    const isLogin = req.method === 'POST' && (url.pathname === '/api/login' || url.pathname === '/api/admin/login');
    const ip = clientIp(req);
    if (isLogin && tooManyFails(ip)) return send(res, 429, { error: 'Too many wrong attempts. Please wait 15 minutes and try again.' });

    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    const r = kitchen.handle({ method: req.method, path: url.pathname, query: url.searchParams, body, token: req.headers['x-token'] });
    if (isLogin && r.status === 401) noteFail(ip);
    send(res, r.status, r.body);
  } catch (e) {
    if (e.message === 'Bad JSON' || e.message === 'Too large') return send(res, 400, { error: 'Bad request.' });
    console.error(e);
    send(res, 500, { error: 'Something went wrong. Please try again.' });
  }
}).listen(PORT, () => {
  console.log(`\n🍛  ${db.settings.kitchenName} is running on port ${PORT}`);
  console.log(`    Customers:  /        Kitchen: /admin (sign in as ${ADMIN_USER})\n`);
});
