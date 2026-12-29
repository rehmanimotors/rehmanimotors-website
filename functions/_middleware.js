// Per-car link previews: when a shared link is /?car=<id> (or /car/<id>),
// inject that car's name, price and photo into the OG/Twitter tags
// server-side, so WhatsApp shows the specific car above the link.
// Plain rehmanimotors.com keeps the catalogue preview untouched.
// Everything else passes straight through with no added work.
import { lookupCar, carTitle, carDescription } from "./_car-og.js";

function escAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function setMeta(html, attr, key, value) {
  const re = new RegExp("(<meta " + attr + '="' + key.replace(/[:]/g, "\\:") + '" content=")[^"]*(")');
  return html.replace(re, "$1" + escAttr(value) + "$2");
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Short share link: /car/<id> → /?car=<id> (preview tags are injected there).
  const short = url.pathname.match(/^\/car\/([a-z0-9-]+)\/?$/i);
  if (short && request.method === "GET") {
    return Response.redirect(url.origin + "/?car=" + encodeURIComponent(short[1]), 302);
  }

  const isHome = url.pathname === "/" || url.pathname === "/index.html";
  const carId = url.searchParams.get("car");
  if (!isHome || !carId || request.method !== "GET") return next();

  const car = await lookupCar(env, request, carId);
  if (!car) return next(); // unknown/sold car → normal catalogue preview

  const res = await next();
  const type = res.headers.get("Content-Type") || "";
  if (!type.includes("text/html")) return res;

  let html = await res.text();
  const title = carTitle(car);
  const desc = carDescription(car);
  const pageUrl = "https://rehmanimotors.com/?car=" + encodeURIComponent(car.id);
  const imgUrl = "https://rehmanimotors.com/og-car?id=" + encodeURIComponent(car.id);

  html = html.replace(/<title>[^<]*<\/title>/, "<title>" + escAttr(title) + "</title>");
  html = setMeta(html, "name", "description", desc);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", desc);
  html = setMeta(html, "property", "og:url", pageUrl);
  html = setMeta(html, "property", "og:image", imgUrl);
  html = setMeta(html, "name", "twitter:image", imgUrl);
  // Car photos are not 1200x630 — drop fixed dims so crawlers use real size.
  html = html.replace(/<meta property="og:image:(?:width|height)" content="[^"]*">\n?/g, "");
  html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, "$1" + pageUrl + "$2");
  // Extra tags WhatsApp/Facebook like for a product-style preview.
  html = html.replace("</head>",
    '<meta property="og:image:alt" content="' + escAttr(title) + '">\n' +
    '<meta name="twitter:title" content="' + escAttr(title) + '">\n' +
    '<meta name="twitter:description" content="' + escAttr(desc) + '">\n</head>');

  const headers = new Headers(res.headers);
  headers.delete("Content-Length");
  headers.set("Cache-Control", "no-cache, must-revalidate");
  return new Response(html, { status: res.status, headers });
}
