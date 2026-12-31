// Rehmani Motors — available cars.
// To update stock: edit this list, then push to GitHub; the website redeploys automatically.
// "photo" can be a key from photos.js (e.g. "brezza") or a full image URL. Leave "" for a placeholder.
// "videoUrl" (optional): YouTube Shorts/watch URL, Instagram reel URL, or direct
// .mp4 URL of that car's walkaround video. When Zeb forwards a video file on
// WhatsApp, Muse posts it (YouTube Short / Instagram reel) or hosts the MP4 and
// puts the resulting URL here — the site then shows a play badge on the card, an
// embedded player in the detail view, a "▶ Drives" badge on the card,
// and a matching entry in window.DRIVES below (homepage row + /drives feed).
// "serviceHistory": "full" / "partial" / "none" only when actually known;
// leave "" and the site honestly shows "Service history: ask us".
// "seats": number of seats (e.g. 5, 7). "bodyType": "SUV" / "Hatchback" /
// "Sedan" / "Luxury" / "MUV" (used by the body-type filter).
// "dealerName" / "dealerArea": who is selling + their area (shown on the card).
// "dealerLat" / "dealerLng": optional exact dealer coordinates for the
// "Dealers Near You" map pin (e.g. dealerLat: 19.066, dealerLng: 72.870).
// If omitted, the pin falls back to the approximate area centre.
// "dealerType": "own" (Rehmani Motors' own car), "verified" (partner dealer
// whose RC + insurance were checked) or "dealer" (partner dealer, not yet
// verified). Own cars are always "own".
// "freshArrival": true shows a "★ Fresh Arrival" NEW badge on card + detail.
// "dealerPhone" (dealer cars only): dealer's 10-digit (or 91-prefixed)
// WhatsApp/Call number. Enquiry goes DIRECTLY to the dealer (Zeb,
// 23 Dec 2026); without it, enquiry falls back to Rehmani 9833464845.
// Only fill fields you are sure about — empty fields are simply not shown on the website.
window.CARS = [
  {
    id: "fortuner-4x4",
    name: "Toyota Fortuner 4x4",
    year: "2015",
    price: 1325000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Manual",
    km: "2,11,000 km",
    owner: "1st Owner",
    color: "White",
    location: "BKC, Mumbai",
    photo: "fortuner",
    videoUrl: "https://youtube.com/shorts/KjyKo3kCFdE",
    serviceHistory: "full",
    highlights: ["Full service history", "4x4"],
    seats: 7, bodyType: "SUV", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "bmw-320d",
    name: "BMW 320d",
    year: "2009",
    price: 625000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Automatic",
    km: "1,40,000 km",
    owner: "1st Owner",
    color: "Midnight Purple",
    location: "BKC, Mumbai",
    photo: "bmw",
    videoUrl: "https://youtube.com/shorts/uf3wXKBWDhQ",
    serviceHistory: "none",
    highlights: ["M3 body kit", "Sunroof", "Re-passing till 2031"],
    seats: 5, bodyType: "Luxury", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "kwid-climber",
    name: "Renault Kwid Climber RXT",
    year: "2019",
    price: 285000,
    priceNote: "Slightly negotiable at table",
    fuel: "Petrol",
    transmission: "Automatic",
    km: "31,000 km",
    owner: "1st Owner",
    color: "Orange",
    location: "BKC, Mumbai",
    photo: "kwid",
    videoUrl: "https://youtube.com/shorts/dN7mZBJkx1U",
    serviceHistory: "full",
    highlights: ["Complete service history", "Double keys available", "Perfect first car"],
    seats: 5, bodyType: "Hatchback", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "elite-i20-sportz",
    name: "Hyundai Elite i20 Sportz",
    year: "2016",
    price: 335000,
    priceNote: "Slightly negotiable",
    fuel: "Petrol",
    transmission: "Manual",
    km: "55,000 km",
    owner: "1st Owner",
    color: "Red",
    location: "BKC, Mumbai",
    photo: "i20",
    videoUrl: "https://www.instagram.com/reel/DfzhevtzKVe/",
    serviceHistory: "full",
    highlights: ["Complete service history", "Full insurance"],
    seats: 5, bodyType: "Hatchback", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "skoda-octavia-dsg",
    name: "Skoda Octavia DSG Automatic",
    year: "2015",
    price: 675000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Automatic (DSG)",
    km: "62,636 km",
    owner: "2nd Owner",
    color: "Matte Black Wrap",
    location: "BKC, Mumbai",
    photo: "octavia",
    videoUrl: "https://youtube.com/shorts/yGtivWBKPXs",
    serviceHistory: "partial",
    highlights: ["Beige leather interior", "Alloy wheels"],
    seats: 5, bodyType: "Sedan", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "vitara-brezza-zdi-plus",
    name: "Maruti Vitara Brezza ZDi+",
    year: "2018",
    price: 648000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Manual",
    km: "1,45,000 km",
    owner: "1st Owner",
    color: "Black",
    location: "BKC, Mumbai",
    photo: "brezza",
    videoUrl: "https://youtube.com/shorts/5Q9LDBflQI4",
    serviceHistory: "full",
    highlights: ["Top variant ZDi+"],
    seats: 5, bodyType: "SUV", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "ecosport-trend-plus-tdi",
    name: "Ford EcoSport Trend Plus TDI",
    year: "2021",
    price: 635000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Manual",
    km: "88,000 km",
    owner: "1st Owner",
    color: "White",
    location: "BKC, Mumbai",
    photo: "ecosport",
    videoUrl: "https://www.instagram.com/reel/Dg7s0dvhxK9/",
    serviceHistory: "full",
    highlights: ["Brand-new tyres"],
    seats: 5, bodyType: "SUV", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "ertiga-vxi-cng",
    name: "Maruti Ertiga VXi Company CNG",
    year: "2021",
    price: 848000,
    priceNote: "",
    fuel: "Petrol / CNG",
    transmission: "Manual",
    km: "63,000 km",
    owner: "1st Owner",
    color: "Prime Blue",
    location: "BKC, Mumbai",
    photo: "ertiga",
    videoUrl: "https://www.instagram.com/reel/Dg4w-YUObFf/",
    serviceHistory: "full",
    highlights: ["Company-fitted CNG", "7-seater", "Comprehensive insurance till Jun 2027"],
    seats: 7, bodyType: "MUV", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "thar-lx-4x4",
    name: "Mahindra Thar LX 4x4",
    year: "2023",
    price: 1325000,
    priceNote: "",
    fuel: "Diesel",
    transmission: "Manual",
    km: "60,000 km",
    owner: "1st Owner",
    color: "Black",
    location: "Vidyavihar, Mumbai",
    photo: "thar",
    videoUrl: "https://www.instagram.com/reel/DgkvsmZNhe2/",
    serviceHistory: "full",
    highlights: ["Top variant LX 4x4", "Both keys available"],
    seats: 4, bodyType: "SUV", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "mercedes-c220d",
    name: "Mercedes-Benz C-Class C220d",
    year: "2016",
    price: 1390000,
    priceNote: "Slightly negotiable",
    fuel: "Diesel",
    transmission: "Automatic",
    km: "71,000 km",
    owner: "2nd Owner",
    color: "White",
    location: "BKC, Mumbai",
    photo: "mercedes",
    videoUrl: "https://www.instagram.com/reel/DeMQNm_OAGN/",
    serviceHistory: "none",
    highlights: ["Full insurance", "Luxury sedan"],
    seats: 5, bodyType: "Luxury", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "baleno-zeta",
    name: "Maruti Baleno Zeta",
    year: "2017",
    price: 415000,
    priceNote: "",
    fuel: "Petrol",
    transmission: "Manual",
    km: "75,000 km",
    owner: "2nd Owner",
    color: "Blue",
    location: "BKC, Mumbai",
    photo: "baleno",
    videoUrl: "https://www.instagram.com/reel/DZfeG11KVx0/",
    serviceHistory: "full",
    highlights: ["Complete service record", "Full insurance"],
    seats: 5, bodyType: "Hatchback", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "tata-nano",
    name: "Tata Nano XTA",
    year: "2015",
    price: 149000,
    priceNote: "Almost final, slightly negotiable",
    fuel: "Petrol",
    transmission: "Automatic",
    km: "20,000 km",
    owner: "1st Owner",
    color: "White",
    location: "BKC, Mumbai",
    photo: "nano",
    videoUrl: "https://www.instagram.com/reel/Dc0gO78tRPh/",
    serviceHistory: "full",
    highlights: ["Complete service record", "Full insurance", "Super tight car", "Mint condition"],
    seats: 4, bodyType: "Hatchback", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "elite-i20-asta-cng",
    name: "Hyundai Elite i20 Asta CNG",
    year: "2017",
    price: 435000,
    priceNote: "Almost final, slightly negotiable",
    fuel: "Petrol / CNG",
    transmission: "Manual",
    km: "54,000 km",
    owner: "2nd Owner",
    color: "White",
    location: "BKC, Mumbai",
    photo: "i20-asta-cng",
    videoUrl: "",
    serviceHistory: "full",
    freshArrival: true,
    highlights: ["CNG registered on RC", "Fresh CNG kit — only 3-4k km on CNG", "New touchscreen installed", "2 keys", "Insurance valid till Apr 2027", "Complete service record", "Super tight car, mint condition"],
    seats: 5, bodyType: "Hatchback", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  },
  {
    id: "skoda-rapid-elegance",
    name: "Skoda Rapid Elegance",
    year: "2018",
    price: 349000,
    priceNote: "Almost final, slightly negotiable",
    fuel: "Petrol",
    transmission: "Automatic",
    km: "74,000 km",
    owner: "3rd Owner",
    color: "Silver",
    location: "BKC, Mumbai",
    photo: "rapid-elegance",
    videoUrl: "https://youtube.com/shorts/wXyG7Jr1aEY",
    serviceHistory: "full",
    freshArrival: true,
    highlights: ["Complete service record", "Authorised service maintained", "Insurance valid", "MH 48 registration", "Beige leather interior", "Super tight car, mint condition"],
    seats: 5, bodyType: "Sedan", dealerName: "Rehmani Motors", dealerArea: "BKC, Mumbai", dealerType: "own"
  }
];

// ---------------------------------------------------------------------------
// DEALER CARS — cars from partner dealers across Mumbai / Maharashtra.
//
// How a dealer car gets added:
//   1. The dealer WhatsApps Zeb the car photos/video, full details, and
//      RC book + insurance copies.
//   2. Zeb forwards them to Muse. Muse checks the RC/insurance match the
//      car details (verification only) and adds ONE entry below.
//   3. Push to GitHub; the website redeploys automatically.
//
// PRIVACY RULE: RC book, insurance and any owner documents must NEVER be
// added to this file or shown on the public site — verification only.
// Dealer name + area are shown publicly, and dealerPhone is used ONLY so
// WhatsApp/Call enquiries go DIRECTLY to the dealer (message says "via
// Rehmani Motors website"). No dealerPhone => fallback Rehmani 9833464845.
//
// Fields for each dealer car:
//   id             slug prefixed "dealer-" (e.g. "dealer-creta-sx-andheri")
//   dealerName     public dealer/shop name
//   dealerArea     public area (e.g. "Andheri West, Mumbai")
//   dealerPhone    dealer's WhatsApp/Call number, 10-digit or 91-prefixed
//                  (e.g. "9876543210") — enquiry direct to dealer; omit
//                  only if unknown (then enquiry goes to Rehmani Motors)
//   dealerLat/Lng  optional exact dealer coordinates for the map pin
//                  (e.g. dealerLat: 19.113, dealerLng: 72.869); if omitted
//                  the pin uses the approximate area centre
//   title          make + model (e.g. "Hyundai Creta")
//   year           registration year (e.g. "2020")
//   variant        variant/trim (e.g. "SX(O) Turbo")
//   fuel           "Petrol" / "Diesel" / "CNG" / "Electric"
//   transmission   "Manual" / "Automatic" / "AMT" / "CVT"
//   km             kilometres driven as a number (e.g. 45000), or "" if unknown
//   ownerCount     1, 2, 3... or "" if unknown
//   priceRupees    asking price in rupees as a number (e.g. 1150000)
//   location       where the car can be seen
//   serviceHistory "full" / "partial" / "none"
//   verified       true ONLY after RC + insurance have been checked;
//                  shows the "Verified Dealer" badge. Otherwise false.
//   dealerType     optional explicit "verified" / "dealer" (or "own" for
//                  Rehmani's own). If omitted it is derived: verified:true
//                  => "verified", otherwise "dealer".
//   seats          number of seats (e.g. 5, 7), or "" if unknown
//   bodyType       "SUV" / "Hatchback" / "Sedan" / "Luxury" / "MUV"
//   photos         optional array of image URLs for the card gallery;
//                  if absent the single "photo" is used
//   photo          image URL or data URI, or null for a placeholder
//   videoUrl       walkaround video URL (YouTube/Instagram/MP4), or "" —
//                  dealer sends the video file to Zeb, Muse links it here
//   description    short public description (no documents)
//   status         "available" or "sold" (sold cars are hidden)
window.DEALER_CARS = [
  {
    id: "dealer-baleno-zeta-auto-kalina",
    dealerName: "Arif",
    dealerArea: "Kalina, Mumbai",
    dealerPhone: "9892860981",
    dealerType: "dealer",
    verified: false,
    freshArrival: true,
    title: "Maruti Baleno",
    variant: "Zeta Automatic",
    year: "2020",
    fuel: "Petrol",
    transmission: "Automatic",
    km: 40300,
    ownerCount: 1,
    priceRupees: 499000,
    location: "Kalina, Mumbai",
    color: "Grey",
    serviceHistory: "full",
    seats: 5,
    bodyType: "Hatchback",
    photo: "baleno-zeta-auto-2020",
    videoUrl: "",
    highlights: ["Complete service record (WSR)", "Insurance valid", "Single owner", "Push-button start"],
    description: "2020 Maruti Baleno Zeta Automatic petrol, single owner, 40,300 km with service record, insurance valid, MH 47 registration. Car available at Kalina, Mumbai. Enquiry goes directly to the dealer.",
    status: "available"
  }
];

// ---------------------------------------------------------------------------
// DRIVES — Rehmani Motors' own car-video section (like Reels/Shorts, but
// ours). Shown as a row on the homepage and as a full-screen vertical feed
// at /drives. ONLY videos of currently available cars belong here — never
// sold-delivery stories. When a car sells, remove its Drives entry (and its
// videoUrl above) so customers are not misled.
//
// How a new Drive gets added:
//   1. Zeb (or a dealer, via Zeb) forwards the walkaround video file.
//   2. Muse posts it (YouTube Short / Instagram reel) or hosts the MP4.
//   3. Muse adds ONE entry below + sets the car's videoUrl above, then
//      pushes to GitHub; the website redeploys automatically.
//
// Fields:
//   id         slug prefixed "drives-" (view counts are stored under this id)
//   title      shown on the Drives feed (e.g. "Toyota Fortuner 4x4")
//   carId      id of the available car in window.CARS / DEALER_CARS, or null
//   videoUrl   YouTube Shorts/watch URL, Instagram reel URL, or .mp4 URL
//   poster     key from photos.js (e.g. "fortuner") or a full image URL
//   priceLabel e.g. "₹13,25,000" (keep in sync with the car's price)
//   location   where the car can be seen
//   sold       always false here — sold cars do not belong in Drives
window.DRIVES = [
  {
    id: "drives-fortuner-4x4",
    title: "Toyota Fortuner 4x4",
    carId: "fortuner-4x4",
    videoUrl: "https://youtube.com/shorts/KjyKo3kCFdE",
    poster: "fortuner",
    priceLabel: "₹13,25,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-bmw-320d",
    title: "2009 BMW 320d",
    carId: "bmw-320d",
    videoUrl: "https://youtube.com/shorts/uf3wXKBWDhQ",
    poster: "bmw",
    priceLabel: "₹6,25,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-kwid-climber",
    title: "2019 Renault Kwid Climber RXT",
    carId: "kwid-climber",
    videoUrl: "https://youtube.com/shorts/dN7mZBJkx1U",
    poster: "kwid",
    priceLabel: "₹2,85,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-skoda-octavia-dsg",
    title: "Skoda Octavia DSG Automatic",
    carId: "skoda-octavia-dsg",
    videoUrl: "https://youtube.com/shorts/yGtivWBKPXs",
    poster: "octavia",
    priceLabel: "₹6,75,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-vitara-brezza-zdi-plus",
    title: "2018 Maruti Vitara Brezza ZDi+",
    carId: "vitara-brezza-zdi-plus",
    videoUrl: "https://youtube.com/shorts/5Q9LDBflQI4",
    poster: "brezza",
    priceLabel: "₹6,48,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-tata-nano",
    title: "2015 Tata Nano XTA Automatic",
    carId: "tata-nano",
    videoUrl: "https://www.instagram.com/reel/Dc0gO78tRPh/",
    poster: "nano",
    priceLabel: "₹1,49,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-elite-i20-sportz",
    title: "2016 Hyundai Elite i20 Sportz",
    carId: "elite-i20-sportz",
    videoUrl: "https://www.instagram.com/reel/DfzhevtzKVe/",
    poster: "i20",
    priceLabel: "₹3,35,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-ecosport-trend-plus-tdi",
    title: "2021 Ford EcoSport Trend Plus TDI",
    carId: "ecosport-trend-plus-tdi",
    videoUrl: "https://www.instagram.com/reel/Dg7s0dvhxK9/",
    poster: "ecosport",
    priceLabel: "₹6,35,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-ertiga-vxi-cng",
    title: "2021 Maruti Ertiga VXi Company CNG",
    carId: "ertiga-vxi-cng",
    videoUrl: "https://www.instagram.com/reel/Dg4w-YUObFf/",
    poster: "ertiga",
    priceLabel: "₹8,48,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-thar-lx-4x4",
    title: "2023 Mahindra Thar LX 4x4",
    carId: "thar-lx-4x4",
    videoUrl: "https://www.instagram.com/reel/DgkvsmZNhe2/",
    poster: "thar",
    priceLabel: "₹13,25,000",
    location: "Vidyavihar, Mumbai",
    sold: false
  },
  {
    id: "drives-mercedes-c220d",
    title: "2016 Mercedes-Benz C-Class C220d",
    carId: "mercedes-c220d",
    videoUrl: "https://www.instagram.com/reel/DeMQNm_OAGN/",
    poster: "mercedes",
    priceLabel: "₹13,90,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-baleno-zeta",
    title: "2017 Maruti Baleno Zeta",
    carId: "baleno-zeta",
    videoUrl: "https://www.instagram.com/reel/DZfeG11KVx0/",
    poster: "baleno",
    priceLabel: "₹4,15,000",
    location: "BKC, Mumbai",
    sold: false
  },
  {
    id: "drives-skoda-rapid-elegance",
    title: "2018 Skoda Rapid Elegance Automatic",
    carId: "skoda-rapid-elegance",
    videoUrl: "https://youtube.com/shorts/wXyG7Jr1aEY",
    poster: "rapid-elegance",
    priceLabel: "₹3,49,000",
    location: "BKC, Mumbai",
    sold: false
  }
];
