# Mana Inti Bhojanam 🍛

Home-cooked lunch ordering for a home kitchen.

- **Customers** see tomorrow's menu, pick dishes and how many people, choose a saved address (pinned on a map with their current location), and place the order. After ordering they see a payment QR. Until a UPI ID is added it's a clearly marked sample, and the kitchen calls them to arrange payment.
- **Monthly plans** (Full Meal, Dal & Fry) with free delivery. Subscribers can skip a day (that lunch stays in the plan), or add dishes or extra people for a day.
- **The kitchen** (Revathi) gets an alert with sound for every new order or plan change. She sees a dashboard with meals to cook, a cook list, a delivery list with exact map pins, customers, plans, the menu planner and settings.

## Logins

| Who | Username | Password |
|---|---|---|
| Kitchen (`/admin`) | `admin` | set with `ADMIN_PASSWORD` (default `Revathi`) |
| Mouli (customer) | `Mouli` | the mobile number |

New customers create their own account (username, mobile number, password). After that they set up their home address, an optional work address, and how many people are at home. Passwords are stored salted and hashed, never as typed. Wrong passwords lock that device out for 15 minutes after 10 attempts.

## Run it on your computer

Needs Node.js 18+. No packages to install.

```bash
node server.js            # then open http://localhost:3000 and http://localhost:3000/admin
```

## Go live on Render (about 10 minutes)

1. Put this folder in a GitHub repository.
2. On https://render.com, sign up, then choose **New → Blueprint** and pick the repository. Render reads `render.yaml`.
3. When asked, type the kitchen password for `ADMIN_PASSWORD`.
4. Confirm. The plan is Starter, about $7/month plus about $0.25/month for the 1 GB disk. The disk keeps orders safe across restarts. The free plan has no disk and loses all data.
5. After a few minutes your site is at `https://mana-inti-bhojanam.onrender.com` (or similar):
   - Customers: `https://…onrender.com/`
   - Kitchen: `https://…onrender.com/admin`

Optional: add your own domain under **Settings → Custom Domains** in Render.

## Day-to-day (for the kitchen)

1. Each evening, go to **Menu planner**, add tomorrow's dishes, switch on **Visible to customers** and **Save**. Then tap **Share on WhatsApp**.
2. Keep the **Dashboard** open and tap **Turn on order alerts** once. New orders chime and pop up.
3. Orders close at the cut-off time (default 9 PM). The Dashboard shows meals to cook, the cook list and the delivery list. Each address has an **exact pin** link to Google Maps.
4. Call each new customer to confirm and arrange payment. Then mark the order **Paid** and later **Delivered**.
5. To show customers a real UPI QR for the exact amount, add your UPI ID under **Settings → Payment QR**.

## Settings (environment variables)

| Variable | Default | |
|---|---|---|
| `PORT` | 3000 | |
| `ADMIN_USER` | admin | Kitchen login username |
| `ADMIN_PASSWORD` | Revathi | Kitchen login password. Use a strong one when live |
| `KITCHEN_TZ` | Asia/Kolkata | Decides "tomorrow" and the order cut-off |
| `DATA_FILE` | data/data.json | All data. Backups are kept in `backups/` next to it (last 14 days) |

## How it's built

- `server.js` is the web server: static files, the JSON API, login rate limit, address lookup for the map pin, and daily backups.
- `lib/core.js` holds all business rules (menus, orders, plans, accounts). The same file powers the in-browser demo.
- `public/` holds the pages: `index.html` + `app.js` / `plans.js` / `address.js` for customers, and `admin.html` + `admin.js` for the kitchen.
- Maps use OpenStreetMap through the bundled Leaflet library. The address lookup uses OpenStreetMap Nominatim (fine for a small business; cached and limited to 1 request per second).
