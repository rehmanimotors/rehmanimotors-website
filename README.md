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

## Updating cars

1. Edit `cars.js` — copy an existing car block, change the details.
   - `price` is in rupees, e.g. `648000` shows as ₹6,48,000.
   - Leave a field empty (`""`) if unknown — it simply won't show.
   - `photo` is a key from `photos.js` (e.g. `"brezza"`) or a full image URL; `""` shows a placeholder.
2. Commit/push to `main`. The website updates in about a minute.

## Buy / Sell forms

Both sections use the Rehmani Motors Google Form
(<https://forms.gle/Yftr9SnipxNZha547>) — customers choose **Buy** or **Sell** inside the form,
and responses are saved to the linked Google Sheet. Customer details are never collected on WhatsApp.

## Deployment (Cloudflare Pages)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → select this repo.
2. Build settings: framework preset **None**, build command **empty**, output directory **`/`** (root).
3. After first deploy: Pages project → Custom domains → add `rehmanimotors.com` and `www.rehmanimotors.com`.
