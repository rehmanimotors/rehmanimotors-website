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
| `styles.css` | Light trending design (indigo/violet + coral, Playfair Display + Inter), glass header/tab bar |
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
"Verified Dealer" badge when verified. **Enquiries go DIRECTLY to the
dealer** (Zeb, 23 Dec 2026): set `dealerPhone` (10-digit or 91-prefixed)
on the dealer car and every WhatsApp/Call button (card, detail modal,
Drives rail + description sheet, dealer directory, map popup/list, Saved
page) opens the dealer's number with a message naming the car, the dealer
and "via Rehmani Motors website". Own cars keep Rehmani 9833464845, and a
dealer car without a valid `dealerPhone` falls back to 9833464845 so no
link is ever broken. Approved dashboard listings automatically carry the
dealer account's registered mobile as `dealerPhone` (only the phone is
exposed in the public `/api/listings` payload).

**Privacy:** RC book, insurance and owner documents must never be put in
this repo or shown publicly — verification only. The dealer contact number
is used solely for direct buyer enquiries.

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

## Listing redesign (23 Dec 2026)

- **Car cards:** 4:3 photo with in-card prev/next arrows (gallery lazy-loads
  on first arrow tap for Rehmani cars; dealer cars use their `photos` array),
  photo counter, real view count bottom-left, heart favourite (top-right),
  brand/model title + year, 2-column specs box (owner, fuel, transmission,
  km, seats, body type), location with distance when known, dealer pill
  (name + Our Cars / ✓ Verified Dealer / Dealer), "Our Price" block with
  EMI-from, and WhatsApp / View / share actions. Whole card opens details
  except buttons/links.
- **New car fields** in `cars.js`: `seats`, `bodyType`
  (SUV/Hatchback/Sedan/Luxury/MUV), `dealerName`, `dealerArea`, `dealerType`
  (`own`/`verified`/`dealer`; for dealer cars it is derived from `verified`
  when omitted). Dealer entries may also carry a `photos` array.
- **Filters:** tapping search opens a filter panel — area text + "📍 Near me"
  (geolocation + approximate area coordinates, sorts nearest and shows
  distance on cards), budget/brand/fuel/body-type/transmission/owner
  checkboxes with counts (generated from the data), year range, max km,
  sort (newest, price, year, km, most viewed, nearest) and Clear all.
  Filters live-apply to both the main and Dealer Cars grids and combine
  with text/voice search.
- **Dealer directory:** the Dealers section groups cars by dealer
  (Rehmani Motors first) with area, kind badge, car count and a "View cars"
  button that filters the relevant grid. A **For Dealers** section explains
  benefits/steps/FAQs with Dealer Login + WhatsApp buttons.
- **Language:** EN / हिन्दी / मराठी selector in the header translates main UI
  labels (nav, search, filters, tabs, buttons, result count); choice is
  saved in `localStorage` (`rm-lang`). Car data stays in English.
- **Auth hooks:** `auth.js` (loaded after `app.js`/`forms.js`) owns Sign In
  (`#auth-link`), favourites (`window.RM_FAVS`, `window.RM_toggleFav`,
  `rm-favs` event) and approved dealer listings
  (`window.RM_DEALER_LISTINGS`, `rm-listings` event — merged into Dealer
  Cars, directory and filter counts). Without it, hearts go to `login.html`.
- **Share:** card/modal share buttons use the native share sheet, falling
  back to copying `https://rehmanimotors.com/?car=<id>`.
- Detail modal also shows a dealer showroom card, the dealer's other cars,
  and heart/share actions; EMI, video, gallery and fullscreen viewer unchanged.


## Light theme + single-card mobile (23 Dec 2026)

- **Palette:** electric indigo/violet primary (`#5b5bd6` / `#7c3aed`,
  buttons gradient violet → deep indigo `#4f46c8`, white text), coral
  accent (`#ff5a6e`, location pins/highlights), soft lavender page
  background (`#e9ebf8`) so pure-white cards clearly stand out, ink text
  (`#171a2e`), muted `#5b5f7a`. WhatsApp stays green. CSS variable names
  `--gold`/`--gold-2` were kept for compatibility: `--gold` is now deep
  indigo, `--gold-2` violet; `--primary`/`--violet`/`--accent`/`--card`/
  `--tint` aliases added.
- **Mobile:** one large car card per row (photo 4:3, description and
  highlights shown); 2 columns ≥640px, 3 columns ≥900px.
- Footer is deep indigo; Drives full-screen feed and the fullscreen photo
  viewer intentionally stay dark (video/photo surfaces) with violet accents.
- PWA icons regenerated in the new palette (violet→indigo gradient, white
  serif R, coral dot) via `functions/icons/[[path]].js`; manifest
  theme `#5b5bd6`, background `#e9ebf8`; service worker cache `rm-v3`.

## Dealers Near You map (23 Dec 2026)

- The Dealer Cars section includes a **Dealers Near You** map
  (Leaflet + OpenStreetMap tiles, lazy-loaded when scrolled near) with a
  numbered pin per dealer+area, a synced dealer list below, and a
  **Near me** button that centres on the visitor and sorts dealers by
  distance. Pin/list actions: View Cars (filters the grid), Directions
  (Google Maps), WhatsApp/Call enquiry direct to that dealer (fallback Rehmani Motors). If the map cannot
  load, the dealer list still works.
- Pin coordinates: set optional `dealerLat` / `dealerLng` on a car entry
  in `cars.js` for an exact dealer pin (works for dealers anywhere in
  Maharashtra/India). Without them the pin falls back to the approximate
  area centre from `AREA_COORDS` in `app.js` (BKC, Kurla, Vidyavihar,
  Andheri, Thane, Pune, Nashik, Nagpur, etc.).
- Map tiles are network-only in the service worker (never cached);
  cache version `rm-v6`.

## Drives comments + description sheet (23 Dec 2026)

- Every Drives video has a **Comment** button in the right rail (with a
  count badge; the homepage Drives row shows 💬 counts too). Tapping it
  opens a bottom sheet (side panel on desktop) listing comments and a
  post box. Guests post with an optional name (remembered on the phone);
  a logged-in customer's account name is used automatically.
- Comments live in the same D1 database (`drive_comments` table) via
  `functions/api/comments.js`: `GET ?drive=<id>` (latest 100),
  `GET ?counts=1`, `POST {driveId, carId, name, comment}`. Spam guards:
  links and phone numbers blocked, repeated-character floods blocked,
  max 5 comments per 10 minutes per visitor (IP stored only as a hash).
- **Moderation:** `DELETE /api/comments?id=<id>` with header
  `x-admin-key` matching the `ADMIN_KEY` secret soft-hides a comment
  (same key as admin/dealer-admin). There is no admin UI for comments yet.
- Tapping a video's description overlay opens a card-like sheet with the
  car's photo, price + EMI-from, specs, location, dealer/service badges,
  highlights and WhatsApp / Call / View Full Car buttons. The video
  pauses while a sheet is open (Instagram embeds cannot be paused).

## Seller photos (pending approval) + shareable form links (25 Dec 2026)

**Shareable links for Instagram / WhatsApp:**
- Requirement form: <https://rehmanimotors.com/requirement> (`requirement.html`)
- Sell form: <https://rehmanimotors.com/sell> (`sell.html`)
Both are mobile-first pages with proper OG/meta tags, reusing the exact
homepage forms (`forms.js` → `/api/leads`). The homepage `#buy` / `#sell`
sections work as before.

**Seller photo upload:** the Sell form accepts up to **6 car photos**
(JPG/PNG/WebP only), compressed in the browser to ≤1200px / ≤250 KB each
like dealer listings. The server re-validates mime, decoded size and image
magic bytes — no other file types are accepted. Spam guards: same-origin
check, honeypot field, 2.4 MB body cap, 8 submissions / 10 min per IP
(IP stored only as a hash).

**Photos are private and pending — never public.** They are stored in the
`seller_photos` table in the same D1 database with status `pending` and are
not shown anywhere on the website. Zeb reviews them first:

- **Admin page:** <https://rehmanimotors.com/admin.html> (admin key) shows
  "Seller Photos Waiting Approval" at the top with the photos and
  **Approve Photos** / **Reject & Delete Photos** buttons. Approving keeps
  the photos as an approved seller submission (still private, attached to
  the lead). Rejecting deletes the photo data from D1 immediately; the lead
  details stay so Zeb can still call the seller.
- **API (admin key header `x-admin-key`):**
  - `GET /api/leads?pendingPhotos=1` — pending submissions **with photos**.
    Muse's lead check uses this to show Zeb the photos on WhatsApp for
    approval (Muse cannot message Zeb instantly on each submission).
  - `PATCH /api/leads?id=<leadId>&action=approve|reject` — approve/reject.
  - `GET /api/leads` — all leads with `photoStatus` / `photoCount`.
  - `DELETE /api/leads?id=<leadId>` — deletes lead + photos.
- The POST response also returns a one-time `submissionToken` (stored only
  as a hash) so a seller can check status (`GET /api/leads?id=&token=`) or
  delete their own submission (`DELETE /api/leads?id=&token=`).

**Limit:** photos live as data URLs in D1 (like dealer listings). If seller
volume grows, move approved photos to Cloudflare R2. Approved photos do not
auto-create a public listing — Zeb/Muse still add the car to `cars.js`
after checking the car and documents.
