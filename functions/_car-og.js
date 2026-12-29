// Shared helpers for per-car link previews (WhatsApp/Facebook/Twitter OG tags).
// Data is read live from /cars.js and /photos.js (single source of truth),
// plus D1 for admin-added cars — so a price/photo change on the site is
// automatically reflected in shared-link previews. Nothing is duplicated here.

export function formatINR(n) {
  n = Math.round(Number(n) || 0);
  if (!n) return "";
  return "₹" + n.toLocaleString("en-IN");
}

function field(block, key) {
  const m = block.match(new RegExp("\\b" + key + ":\\s*\"([^\"]*)\""));
  return m ? m[1] : "";
}
function numField(block, key) {
  const m = block.match(new RegExp("\\b" + key + ":\\s*([0-9]+)"));
  return m ? Number(m[1]) : 0;
}

// Parse one car (own or dealer) out of cars.js text by id.
export function parseStaticCar(carsJs, id) {
  const needle = 'id: "' + id + '"';
  const at = carsJs.indexOf(needle);
  if (at < 0) return null;
  // Block runs until the closing "  }" of this entry (entries are flat).
  const end = carsJs.indexOf("\n  }", at);
  const block = carsJs.slice(at, end > at ? end : at + 2000);
  const isDealer = id.startsWith("dealer-");
  const name = isDealer
    ? [field(block, "title"), field(block, "variant")].filter(Boolean).join(" ")
    : field(block, "name");
  if (!name) return null;
  const kmNum = numField(block, "km");
  return {
    id,
    name,
    year: field(block, "year"),
    price: isDealer ? numField(block, "priceRupees") : numField(block, "price"),
    fuel: field(block, "fuel"),
    transmission: field(block, "transmission"),
    km: isDealer ? (kmNum ? kmNum.toLocaleString("en-IN") + " km" : "") : field(block, "km"),
    owner: isDealer
      ? (numField(block, "ownerCount") ? ["", "1st Owner", "2nd Owner", "3rd Owner", "4th Owner"][numField(block, "ownerCount")] || "" : "")
      : field(block, "owner"),
    location: field(block, "location") || "BKC, Mumbai",
    photoKey: field(block, "photo"),
    dealerName: field(block, "dealerName"),
    status: field(block, "status") || "available",
  };
}

export async function fetchAssetText(env, request, path) {
  const url = new URL(path, request.url);
  const res = await env.ASSETS.fetch(new Request(url.toString()));
  if (!res.ok) return "";
  return res.text();
}

// Look up a car for preview purposes. Returns null if unknown/sold/hidden.
export async function lookupCar(env, request, id) {
  if (!/^[a-z0-9-]+$/i.test(id || "")) return null;
  try {
    if (id.startsWith("inv-")) {
      // Admin-added car in D1.
      if (!env.DB) return null;
      const row = await env.DB.prepare(
        "SELECT slug,name,year,fuel,transmission,km,owner,price,location,photos,status FROM inventory_cars WHERE slug = ?"
      ).bind(id).first();
      if (!row || row.status !== "available") return null;
      let photoData = "";
      try { photoData = (JSON.parse(row.photos || "[]")[0]) || ""; } catch {}
      return { id, name: row.name, year: row.year, price: row.price, fuel: row.fuel,
        transmission: row.transmission, km: row.km, owner: row.owner,
        location: row.location || "BKC, Mumbai", photoKey: "", photoData,
        dealerName: "Rehmani Motors" };
    }
    const carsJs = await fetchAssetText(env, request, "/cars.js");
    const car = parseStaticCar(carsJs, id);
    if (!car || car.status === "sold") return null;
    // Respect admin Mark Sold/Archive for static cars.
    if (env.DB) {
      try {
        const st = await env.DB.prepare("SELECT status FROM car_status WHERE car_id = ?").bind(id).first();
        if (st && st.status !== "available") return null;
      } catch {}
    }
    return car;
  } catch {
    return null;
  }
}

export function carTitle(car) {
  const bits = [car.year, car.name].filter(Boolean).join(" ");
  const price = formatINR(car.price);
  return bits + (price ? " — " + price : "") + " | Rehmani Motors";
}

export function carDescription(car) {
  const specs = [car.fuel, car.transmission, car.km, car.owner].filter(Boolean).join(" • ");
  const price = formatINR(car.price);
  return (price ? price + " • " : "") + (specs ? specs + " • " : "") +
    car.location + ". Buy Cars With Service History — Rehmani Motors. Call/WhatsApp 9833464845.";
}
