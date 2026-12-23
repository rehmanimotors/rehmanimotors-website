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
| `styles.css` | Dark luxury design (gold accent, Playfair Display + Inter), glass header/tab bar |
| `cars.js` | **Available car inventory** — edit this to add/remove/update cars |
| `photos.js` | Compressed car photos (base64). Add entries here or use image URLs in `cars.js` |
| `app.js` | Renders car cards, filters, sorting, detail modal, real view counts |
| `forms.js` | Native Buy/Sell lead forms — validates and posts to `/api/leads` |
| `functions/api/leads.js` | Cloudflare Pages Function — saves leads to D1, serves them to admin |
| `functions/api/views.js` | Cloudflare Pages Function — real per-car view counts in D1 |
| `admin.html` | Private page (not linked publicly) — car views ranking + leads, enter admin key |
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

## Car view counts (real, stored on Cloudflare)

Every car card shows an eye icon with its view count, and visitors can sort
by **Most Viewed**. Counts are real numbers stored in the same Cloudflare D1
database (`car_views` table) through `functions/api/views.js` — they start
at 0 and are never seeded or faked.

**What counts as a view:** a visitor tapping a car card/photo (or "View
Details") to open that car's detail view. Each visitor counts at most once
per car per day (enforced by a cookie set by the function, plus a
localStorage guard in the browser), so refreshing or re-opening the same
car does not inflate the number.

**Seeing the ranking:** open <https://rehmanimotors.com/admin.html>, enter
the admin key, and the "Car Views" table shows every car ranked most
viewed first, above the Buy/Sell leads.

## Dealer Cars (partner dealers)

The homepage has a **Dealer Cars** section for cars from partner dealers
across Mumbai/Maharashtra. While it is empty it shows a recruitment panel
inviting dealers to list their cars on WhatsApp.

**Adding a dealer car:** the dealer WhatsApps Zeb photos/video, full
details, and RC book + insurance copies. Zeb forwards them to Muse, who
checks the RC/insurance match the car, then adds one entry to the
`DEALER_CARS` array in `cars.js` (fields are documented there; ids are
`dealer-` prefixed slugs, `verified: true` only after documents are
checked, `serviceHistory` is `full`/`partial`/`none`). Push to GitHub and
the site redeploys. Dealer cards reuse the normal card/modal/view-count
system, show dealer name + area, a service-history badge, and a
"Verified Dealer" badge when verified. Enquiries always route to Rehmani
Motors WhatsApp (9833464845) first.

**Privacy:** RC book, insurance, dealer phone numbers and owner documents
must never be put in this repo or shown publicly — verification only.

## Drives (car videos), location and service history

**Drives** is Rehmani Motors' own car-video section — a row on the homepage
plus a full-screen vertical feed at `/drives` (`drives.html` + `drives.js`),
like Reels/Shorts but ours. It contains ONLY videos of currently available
cars — never sold-delivery stories. Entries live in `window.DRIVES` at the
bottom of `cars.js` (id `drives-…`, title, carId, videoUrl, poster,
priceLabel, location, sold:false). When a car sells, remove its Drives
entry and its `videoUrl`. YouTube videos play inline in the feed (muted
autoplay when on screen), Instagram videos show the car poster with a play
button that opens the video, and `.mp4` URLs play inline. A Drives view is
counted when an item becomes the active full-screen item (once per visitor
per item per day, same `/api/views` store as car views).

Every car (Rehmani and dealer) can also carry a walkaround video via the
optional `videoUrl` field in `cars.js`: a YouTube Shorts/watch URL, an
Instagram reel URL, or a direct `.mp4` URL. Cards then show a "▶ Drives"
badge, and the detail view embeds the player (YouTube/MP4) or a
"▶ Watch on Drives" button (Instagram).
Location (with pin) and a service-history badge — Full / Partial / No
History, or honestly "Service history: ask us" when unknown — are shown on
every card and detail view. Never invent service history.

**Full intake format** (what Zeb forwards to Muse for any car, his own or
a dealer's): photos, walkaround video file, make/model/variant, year,
fuel, transmission, kilometres, owner count, asking price, location where
the car can be seen, service history (full/partial/none), insurance status,
and — for dealer cars — dealer name + area plus RC book and insurance
copies for private verification only. Muse posts/hosts the video, links it
in `videoUrl`, adds a `window.DRIVES` entry, and uploads the car; documents never go on the public site.

## Deployment (Cloudflare Pages)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → select this repo.
2. Build settings: framework preset **None**, build command **empty**, output directory **`/`** (root).
3. After first deploy: Pages project → Custom domains → add `rehmanimotors.com` and `www.rehmanimotors.com`.
