// /og-car?id=<car-id> — serves that car's hero photo as a real JPEG so
// WhatsApp/Facebook link previews show the specific car, not the catalogue.
// Static/dealer cars: photo decoded from /photos.js (single source of truth).
// Admin-added cars (inv-…): first photo from D1.
import { lookupCar, fetchAssetText } from "./_car-og.js";

function dataUriToResponse(dataUri) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri || "");
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": "public, max-age=86400",
    },
  });
}

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get("id") || "";
  const car = await lookupCar(env, request, id);
  if (!car) return new Response("Car not found", { status: 404 });

  if (car.photoData) {
    const r = dataUriToResponse(car.photoData);
    if (r) return r;
  }
  if (car.photoKey && !/^https?:\/\//.test(car.photoKey)) {
    const photosJs = await fetchAssetText(env, request, "/photos.js");
    const needle = '"' + car.photoKey + '": "data:';
    const at = photosJs.indexOf(needle);
    if (at >= 0) {
      const start = photosJs.indexOf('"data:', at) + 1;
      const end = photosJs.indexOf('"', start);
      const r = dataUriToResponse(photosJs.slice(start, end));
      if (r) return r;
    }
  }
  if (/^https?:\/\//.test(car.photoKey || "")) return Response.redirect(car.photoKey, 302);
  // No photo for this car — fall back to the catalogue preview image.
  return Response.redirect(new URL("/og-image?v=2", request.url).toString(), 302);
}
