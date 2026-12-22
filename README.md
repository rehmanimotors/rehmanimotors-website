# Rehmani Motors Website

Official website for **Rehmani Motors** — pre-owned cars (Buy • Sell • Exchange) at BKC, Mumbai.
Live at **https://rehmanimotors.com** (domain registered on Hostinger, hosted free on Cloudflare Pages).

Call / WhatsApp: **9833464845**

## How it works

- Plain static site — no build step. Cloudflare Pages serves these files directly from this repo.
- Every push to the `main` branch redeploys the website automatically.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure: hero, available cars, Buy (requirement) form, Sell Your Car form |
| `styles.css` | Grey/white app-like design, mobile bottom tab bar |
| `cars.js` | **Available car inventory** — edit this to add/remove/update cars |
| `photos.js` | Compressed car photos (base64). Add entries here or use image URLs in `cars.js` |
| `app.js` | Renders car cards, budget/fuel filters, sorting |
| `forms.js` | Native Buy/Sell lead forms — validates and posts to `/api/leads` |
| `functions/api/leads.js` | Cloudflare Pages Function — saves leads to D1, serves them to admin |
| `admin.html` | Private leads page (not linked publicly) — open `/admin.html`, enter admin key |
| `wrangler.toml` | Cloudflare Pages config + D1 binding notes |

## Updating cars

1. Edit `cars.js` — copy an existing car block, change the details.
   - `price` is in rupees, e.g. `648000` shows as ₹6,48,000.
   - Leave a field empty (`""`) if unknown — it simply won't show.
   - `photo` is a key from `photos.js` (e.g. `"brezza"`) or a full image URL; `""` shows a placeholder.
2. Commit/push to `main`. The website updates in about a minute.

## Buy / Sell forms (native, stored on Cloudflare)

The Buy (Requirement) and Sell Your Car sections are proper forms built into
the website — no Google Form. When a customer submits, the details are saved
in a **Cloudflare D1 database** (`rehmanimotors-leads`) through the Pages
Function at `functions/api/leads.js`. Customer details are never collected
on WhatsApp.

**Viewing leads:** open <https://rehmanimotors.com/admin.html>, enter the
admin key, and you will see Sell leads first, then Buy leads, newest first,
with tap-to-WhatsApp / tap-to-call buttons.

### One-time Cloudflare setup (required for storage to work)

1. Cloudflare dashboard → **Storage & databases → D1 SQL Database → Create
   database** → name it `rehmanimotors-leads`.
2. **Workers & Pages → rehmanimotors-website → Settings → Functions → D1
   database bindings → Add binding**: variable name `DB`, database
   `rehmanimotors-leads`. (Add it for Production; Preview too if offered.)
3. Same project → **Settings → Variables and Secrets → Add**: name
   `ADMIN_KEY`, value = a strong secret key only Zeb knows (this is the key
   typed on `/admin.html`). Mark it as a secret/encrypted if offered.
4. **Redeploy**: Workers & Pages → rehmanimotors-website → Deployments →
   latest deployment → Retry deployment (or push any commit to `main`).
   Bindings/secrets only apply to deployments made after they are added.
5. Test: submit the Buy form once with a clearly marked test name, then open
   `/admin.html` and confirm the lead appears.

Until steps 1–4 are done, form submissions show a friendly error asking the
customer to call 9833464845 — no lead is silently lost without the customer
knowing.

## Deployment (Cloudflare Pages)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → select this repo.
2. Build settings: framework preset **None**, build command **empty**, output directory **`/`** (root).
3. After first deploy: Pages project → Custom domains → add `rehmanimotors.com` and `www.rehmanimotors.com`.
