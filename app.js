// Rehmani Motors website — renders cars, filters, detail modal and real view counts.
// View rule: a view is counted when a visitor taps a car card/photo to open
// that car's detail view (once per visitor per car per day, enforced by the
// /api/views function cookie + a localStorage guard here).
(function () {
  var WHATSAPP = "919833464845";
  // Dealer enquiries go DIRECTLY to the dealer (Zeb, 23 Dec 2026) when the
  // car carries a valid dealerPhone; own cars and dealer cars without a
  // phone fall back to Rehmani Motors 9833464845.
  function normPhone(v){
    var d=String(v||"").replace(/\D/g,"");
    if(d.length===12&&d.indexOf("91")===0)d=d.slice(2);
    if(d.length===11&&d.charAt(0)==="0")d=d.slice(1);
    return /^[6-9]\d{9}$/.test(d)?"91"+d:"";
  }
  function enquiryPhone(car){
    if(car&&car.dealerType&&car.dealerType!=="own"){
      var p=normPhone(car.dealerPhone); if(p)return p;
    }
    return WHATSAPP;
  }
  function callLink(car){return "tel:+"+enquiryPhone(car);}

  var grid = document.getElementById("car-grid");
  var countEl = document.getElementById("result-count");
  var emptyEl = document.getElementById("empty-note");
  var sortSel = document.getElementById("filter-sort");
  var searchInput = document.getElementById("car-search");
  var searchClear = document.getElementById("search-clear");
  var voiceBtn = document.getElementById("voice-btn");
  var voiceStatus = document.getElementById("voice-status");
  var searchQuery = "";
  var views = {}; // carId -> real stored count from /api/views

  // ---- Language (EN / हिन्दी / मराठी) ----
  // Main UI labels only; car data stays in English. Persisted in localStorage.
  var I18N = {
    en: { navCars:"Cars", navDrives:"Drives", navDealers:"Dealers", navBuy:"Specific Requirement",
      navSell:"Sell Your Car", tabSell:"Sell", whatsapp:"WhatsApp", call:"कॉल", call:"कॉल", call:"Call",
      forDealers:"For Dealers", signIn:"Sign In",
      lowBudget:"Low Budget Cars · Under ₹3.5 Lakh",
      searchPh:"Search car — e.g. 2016 i20 petrol manual",
      filters:"Filters", clearAll:"Clear all", area:"Area / Location",
      areaPh:"e.g. BKC, Andheri, Kurla", nearMe:"📍 Near me", budget:"Budget",
      brand:"Brand", fuel:"Fuel", bodyType:"Body Type", transmission:"Transmission",
      owner:"Owner", year:"Year", yearFrom:"From", yearTo:"To",
      kmMax:"Km driven (max)", sort:"Sort", view:"View", ourPrice:"Our Price",
      emiFrom:"EMI from", available:"Available", linkCopied:"Link copied — share it anywhere",
      showingAll:"Showing all {n} available cars", showingOf:"Showing {n} of {total} cars",
      kmAway:"{d} km away", seats:"Seats", verifiedDealer:"✓ Verified Dealer",
      dealer:"Dealer", ownBadge:"Our Cars", viewCars:"View cars", carsWord:"cars",
      nearSorted:"Showing nearest cars first", nearDenied:"Location permission is off — type your area above instead.",
      nearUnavailable:"Location is not available on this device — type your area above.",
      mapView:"🗺 Map view", dealersNearYou:"Dealers Near You",
      dealersNearYouSub:"See Rehmani Motors and partner dealers on the map. Tap a pin or a dealer below.",
      directions:"Directions", mapLoading:"Map loading…",
      mapUnavailable:"Map could not load — dealer list is below.",
      yourLocation:"You are here", mapNearSorted:"Nearest dealers first" },
    hi: { navCars:"कारें", navDrives:"ड्राइव्स", navDealers:"डीलर", navBuy:"अपनी रिक्वायरमेंट",
      navSell:"कार बेचें", tabSell:"बेचें", whatsapp:"WhatsApp", call:"कॉल", call:"कॉल", call:"Call",
      forDealers:"डीलरों के लिए", signIn:"साइन इन",
      lowBudget:"कम बजट कारें · ₹3.5 लाख से कम",
      searchPh:"कार खोजें — जैसे 2016 i20 पेट्रोल मैनुअल",
      filters:"फ़िल्टर", clearAll:"सभी हटाएं", area:"इलाका / स्थान",
      areaPh:"जैसे BKC, अंधेरी, कुर्ला", nearMe:"📍 मेरे पास", budget:"बजट",
      brand:"ब्रांड", fuel:"ईंधन", bodyType:"बॉडी टाइप", transmission:"गियर",
      owner:"ओनर", year:"साल", yearFrom:"से", yearTo:"तक",
      kmMax:"किमी (अधिकतम)", sort:"क्रम", view:"देखें", ourPrice:"हमारी कीमत",
      emiFrom:"EMI शुरू", available:"उपलब्ध", linkCopied:"लिंक कॉपी हो गया — कहीं भी शेयर करें",
      showingAll:"सभी {n} उपलब्ध कारें दिख रही हैं", showingOf:"{total} में से {n} कारें दिख रही हैं",
      kmAway:"{d} किमी दूर", seats:"सीट", verifiedDealer:"✓ सत्यापित डीलर",
      dealer:"डीलर", ownBadge:"हमारी कारें", viewCars:"कारें देखें", carsWord:"कारें",
      nearSorted:"सबसे पास की कारें पहले दिख रही हैं", nearDenied:"लोकेशन की अनुमति बंद है — ऊपर अपना इलाका लिखें।",
      nearUnavailable:"इस डिवाइस पर लोकेशन उपलब्ध नहीं है — ऊपर अपना इलाका लिखें।",
      mapView:"🗺 मैप देखें", dealersNearYou:"आपके पास के डीलर",
      dealersNearYouSub:"मैप पर Rehmani Motors और पार्टनर डीलर देखें। पिन या नीचे डीलर पर टैप करें।",
      directions:"रास्ता", mapLoading:"मैप लोड हो रहा है…",
      mapUnavailable:"मैप लोड नहीं हुआ — डीलर सूची नीचे है।",
      yourLocation:"आप यहाँ हैं", mapNearSorted:"सबसे पास के डीलर पहले" },
    mr: { navCars:"गाड्या", navDrives:"ड्राइव्ह्स", navDealers:"डीलर", navBuy:"तुमची रिक्वायरमेंट",
      navSell:"गाडी विका", tabSell:"विका", whatsapp:"WhatsApp", call:"कॉल", call:"कॉल", call:"Call",
      forDealers:"डीलर्ससाठी", signIn:"साइन इन",
      lowBudget:"कमी बजेट गाड्या · ₹3.5 लाखांखाली",
      searchPh:"गाडी शोधा — उदा. 2016 i20 पेट्रोल मॅन्युअल",
      filters:"फिल्टर", clearAll:"सर्व काढा", area:"परिसर / ठिकाण",
      areaPh:"उदा. BKC, अंधेरी, कुर्ला", nearMe:"📍 माझ्या जवळ", budget:"बजेट",
      brand:"ब्रँड", fuel:"इंधन", bodyType:"बॉडी प्रकार", transmission:"गिअर",
      owner:"ओनर", year:"वर्ष", yearFrom:"पासून", yearTo:"पर्यंत",
      kmMax:"किमी (जास्तीत जास्त)", sort:"क्रम", view:"पहा", ourPrice:"आमची किंमत",
      emiFrom:"EMI सुरू", available:"उपलब्ध", linkCopied:"लिंक कॉपी झाली — कुठेही शेअर करा",
      showingAll:"सर्व {n} उपलब्ध गाड्या दिसत आहेत", showingOf:"{total} पैकी {n} गाड्या दिसत आहेत",
      kmAway:"{d} किमी दूर", seats:"सीट", verifiedDealer:"✓ सत्यापित डीलर",
      dealer:"डीलर", ownBadge:"आमच्या गाड्या", viewCars:"गाड्या पहा", carsWord:"गाड्या",
      nearSorted:"सर्वात जवळच्या गाड्या आधी दिसत आहेत", nearDenied:"लोकेशन परवानगी बंद आहे — वर तुमचा परिसर लिहा.",
      nearUnavailable:"या डिव्हाइसवर लोकेशन उपलब्ध नाही — वर तुमचा परिसर लिहा.",
      mapView:"🗺 मॅप पहा", dealersNearYou:"तुमच्या जवळचे डीलर",
      dealersNearYouSub:"मॅपवर Rehmani Motors आणि पार्टनर डीलर पहा. पिन किंवा खालील डीलरवर टॅप करा.",
      directions:"दिशा", mapLoading:"मॅप लोड होत आहे…",
      mapUnavailable:"मॅप लोड झाला नाही — डीलर यादी खाली आहे.",
      yourLocation:"तुम्ही इथे आहात", mapNearSorted:"सर्वात जवळचे डीलर आधी" }
  };
  var currentLang = "en";
  try { currentLang = localStorage.getItem("rm-lang") || "en"; } catch (e) {}
  if (!I18N[currentLang]) currentLang = "en";
  function t(key, vars) {
    var str = (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) {
      str = str.split("{" + k + "}").join(String(vars[k]));
    });
    return str;
  }
  function applyLang(lang, rerender) {
    currentLang = I18N[lang] ? lang : "en";
    try { localStorage.setItem("rm-lang", currentLang); } catch (e) {}
    document.documentElement.lang = currentLang;
    ["lang-select", "lang-select-m"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = currentLang;
    });
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      // auth.js owns #auth-link once signed in (shows the user's name).
      if ((el.id === "auth-link" || el.id === "auth-link-m") &&
          el.getAttribute("data-authed")) return;
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-ph]").forEach(function (el) {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
    });
    if (rerender) { render(); renderDealer(); renderDirectory(); }
  }

  // ---- Filter state (live-applies to main + dealer grids) ----
  var F = { area: "", budgets: {}, brands: {}, fuels: {}, bodies: {},
            trans: {}, owners: {}, yearMin: "", yearMax: "", kmMax: "",
            sort: "featured", dealerKey: "", dealerName: "" };

  var EYE =
    '<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';

  function formatPrice(n) {
    return "₹" + Math.round(n).toLocaleString("en-IN");
  }

  // ---- EMI (car loan) calculator ----
  // Defaults: 30% down payment (70% loan), 14% interest, 5 years.
  function calcEmi(principal, annualRate, months) {
    if (!(principal > 0) || !(months > 0)) return 0;
    var r = annualRate / 1200;
    if (r === 0) return principal / months;
    var f = Math.pow(1 + r, months);
    return principal * r * f / (f - 1);
  }
  function emiFromPrice(price) {
    return Math.round(calcEmi(price * 0.7, 14, 60));
  }
  function emiHtml(car) {
    if (!(car.price > 0)) return "";
    var chips = [1, 2, 3, 4, 5, 6].map(function (y) {
      return '<button type="button" class="emi-chip' + (y === 5 ? " active" : "") +
        '" data-emi-years="' + y + '" aria-pressed="' + (y === 5) + '">' + y + " yrs</button>";
    }).join("");
    return '<section class="emi-calc emi-simple" aria-label="EMI calculator">' +
      '<div class="emi-simple-head"><h4 class="emi-title">EMI Calculator</h4>' +
      '<strong id="emi-monthly"></strong></div>' +
      '<div class="emi-edit-row">' +
        '<label>Down payment ₹<input type="number" id="emi-down-amt" inputmode="numeric" min="0" step="1000" aria-label="Down payment amount"></label>' +
        '<label>Interest %<input type="number" id="emi-rate" inputmode="decimal" min="0" max="30" step="0.1" value="14" aria-label="Interest rate"></label>' +
      "</div>" +
      '<input type="range" id="emi-down" class="emi-range" min="10" max="80" step="5" value="30" ' +
        'aria-label="Down payment percentage">' +
      '<div class="emi-simple-row"><span>Loan <strong id="emi-loan"></strong> · Total interest <strong id="emi-interest"></strong></span></div>' +
      '<div class="emi-years-row"><span>Years</span><span class="emi-chips" role="group" aria-label="Loan tenure in years">' + chips + "</span></div>" +
      '<p class="emi-note">Numbers par tap karke badal sakte ho. Estimate only — loan assistance available, WhatsApp us.</p>' +
    "</section>";
  }
  function setupEmi(car) {
    var box = modalBody.querySelector(".emi-calc");
    if (!box) return;
    var down = box.querySelector("#emi-down");
    var downAmtInput = box.querySelector("#emi-down-amt");
    var rateInput = box.querySelector("#emi-rate");
    var years = 5;
    function render(downAmt) {
      downAmt = Math.max(0, Math.min(car.price, Number(downAmt) || 0));
      var loan = car.price - downAmt;
      var rate = Math.max(0, Math.min(30, Number(rateInput.value) || 0));
      var emi = calcEmi(loan, rate, years * 12);
      box.querySelector("#emi-loan").textContent = formatPrice(loan);
      box.querySelector("#emi-monthly").textContent = formatPrice(emi) + "/month";
      box.querySelector("#emi-interest").textContent = formatPrice(Math.max(0, emi * years * 12 - loan));
      return downAmt;
    }
    function fromSlider() {
      var downAmt = car.price * Number(down.value) / 100;
      downAmtInput.value = Math.round(downAmt);
      render(downAmt);
    }
    function fromInput() {
      var downAmt = render(downAmtInput.value);
      down.value = Math.max(10, Math.min(80, Math.round(downAmt / car.price * 100)));
    }
    down.addEventListener("input", fromSlider);
    downAmtInput.addEventListener("input", fromInput);
    rateInput.addEventListener("input", function () { render(downAmtInput.value); });
    box.querySelectorAll("[data-emi-years]").forEach(function (chip) {
      chip.addEventListener("click", function (e) {
        e.stopPropagation();
        years = Number(chip.getAttribute("data-emi-years"));
        box.querySelectorAll("[data-emi-years]").forEach(function (c) {
          var on = c === chip;
          c.classList.toggle("active", on);
          c.setAttribute("aria-pressed", String(on));
        });
        render(downAmtInput.value);
      });
    });
    ["click", "touchstart", "touchmove", "pointerdown"].forEach(function (ev) {
      box.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
    fromSlider();
  }

  function photoSrc(car) {
    if (!car.photo) return "";
    if (/^(https?:\/\/|data:image\/)/.test(car.photo)) return car.photo;
    return (window.CAR_PHOTOS && window.CAR_PHOTOS[car.photo]) || "";
  }

  function initials(name) {
    return name.split(" ").slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase();
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function title(car) {
    return (car.year ? car.year + " " : "") + car.name;
  }

  // Partner-dealer cars (window.DEALER_CARS in cars.js) are normalised into
  // the same shape as Rehmani cars so cards/modal/views are shared.
  function dealerCar(d) {
    var owner = d.ownerCount
      ? d.ownerCount + (d.ownerCount === 1 ? "st" : d.ownerCount === 2 ? "nd" : "rd+") + " Owner"
      : "";
    return {
      id: d.id,
      name: d.name || [d.title, d.variant].filter(Boolean).join(" "),
      variant: d.variant || "",
      year: d.year || "",
      price: d.priceRupees != null ? d.priceRupees : d.price,
      priceNote: d.priceNote || "",
      fuel: d.fuel || "",
      transmission: d.transmission || "",
      km: d.km ? (typeof d.km === "number"
        ? Number(d.km).toLocaleString("en-IN") + " km" : String(d.km)) : "",
      owner: d.owner || owner,
      color: d.color || "",
      location: d.location || d.dealerArea || "",
      photo: d.photo || (d.photos && d.photos[0]) || "",
      photos: Array.isArray(d.photos) && d.photos.length ? d.photos : null,
      seats: d.seats || "",
      bodyType: d.bodyType || "",
      highlights: d.highlights || [],
      description: d.description || "",
      dealerName: d.dealerName || "",
      dealerArea: d.dealerArea || "",
      dealerType: d.dealerType || (d.verified === true ? "verified" : "dealer"),
      dealerPhone: d.dealerPhone || "",
      dealerLat: d.dealerLat != null ? d.dealerLat : d.lat,
      dealerLng: d.dealerLng != null ? d.dealerLng : d.lng,
      serviceHistory: d.serviceHistory || "",
      verified: d.verified === true,
      freshArrival: d.freshArrival === true,
      videoUrl: d.videoUrl || "",
      isDealer: true,
    };
  }

  // Approved dealer listings come from auth.js (window.RM_DEALER_LISTINGS,
  // fetched from /api/listings); merged with DEALER_CARS, deduped by id.
  var dealerCache = null;
  function dealerCars() {
    if (dealerCache) return dealerCache;
    var raw = (window.DEALER_CARS || []).concat(
      Array.isArray(window.RM_DEALER_LISTINGS) ? window.RM_DEALER_LISTINGS : []);
    var seen = {};
    dealerCache = raw
      .filter(function (d) {
        if (!d || !d.id || d.status === "sold" || seen[d.id]) return false;
        seen[d.id] = true; return true;
      })
      .map(dealerCar);
    return dealerCache;
  }

  // Admin inventory (/api/inventory): hiddenIds = sold/archived static cars,
  // addedCars = cars Zeb added from admin. Empty until fetched; on API
  // failure the site simply shows the static cars as before.
  var hiddenCarIds = {};
  var addedCars = [];
  function ownCars() {
    return (window.CARS || []).filter(function (car) {
      return !hiddenCarIds[car.id];
    }).map(function (car) {
      if (!car.dealerName) car.dealerName = "Rehmani Motors";
      if (!car.dealerArea) car.dealerArea = "BKC, Mumbai";
      if (!car.dealerType) car.dealerType = "own";
      return car;
    });
  }

  function allCars() {
    return addedCars.concat(ownCars()).concat(dealerCars())
      .filter(function (car) { return !hiddenCarIds[car.id]; });
  }
  function loadInventory() {
    fetch("/api/inventory")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (!body) return;
        hiddenCarIds = {};
        (body.hidden || []).forEach(function (id) { hiddenCarIds[id] = true; });
        addedCars = (body.cars || []).map(function (c) {
          return {
            id: c.id, name: c.name, year: c.year || "", price: c.price || 0,
            priceNote: "", fuel: c.fuel || "", transmission: c.transmission || "",
            km: c.km || "", owner: c.owner || "", color: "",
            location: c.location || "BKC, Mumbai",
            photo: (c.photos && c.photos[0]) || "",
            photos: Array.isArray(c.photos) && c.photos.length ? c.photos : null,
            serviceHistory: c.serviceHistory || "",
            highlights: [], description: c.description || "",
            seats: "", bodyType: "", dealerName: "Rehmani Motors",
            dealerArea: c.location || "BKC, Mumbai", dealerType: "own",
            freshArrival: true, videoUrl: "", isAdminAdded: true
          };
        });
        var stat = document.getElementById("stat-cars");
        if (stat) stat.textContent = allCars().length;
        buildFilterOptions();
        render(); renderDealer(); renderDirectory(); renderDrives();
        var deep = new URLSearchParams(location.search).get("car");
        if (deep) openCar(deep);
      })
      .catch(function () { /* static cars keep showing */ });
  }

  function dealerKind(car) {
    if (car.dealerType) return car.dealerType;
    return car.isDealer ? (car.verified ? "verified" : "dealer") : "own";
  }
  function kindLabel(car) {
    var k = dealerKind(car);
    return k === "own" ? t("ownBadge")
      : k === "verified" ? t("verifiedDealer") : t("dealer");
  }

  // FILTER-START (pure helpers, unit-tested in node)
  function brandOf(car) {
    var name = String(car.name || "").trim();
    return name ? name.split(/\s+/)[0] : "";
  }
  function kmNum(car) {
    if (typeof car.km === "number") return car.km;
    var digits = String(car.km || "").replace(/[^\d]/g, "");
    return digits ? Number(digits) : null;
  }
  function ownerBucket(car) {
    var m = String(car.owner || "").match(/(\d)/);
    if (!m) return "";
    var n = Number(m[1]);
    return n <= 1 ? "1" : n === 2 ? "2" : "3+";
  }
  function fuelTokens(car) {
    return String(car.fuel || "").split(/[\/,]/)
      .map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function transToken(car) {
    var tr = String(car.transmission || "").trim();
    if (!tr) return "";
    if (/dsg|automatic/i.test(tr)) return "Automatic";
    return tr.split(/\s+/)[0];
  }
  function budgetKey(price) {
    if (!(price > 0)) return "";
    if (price < 300000) return "under3";
    if (price <= 500000) return "3to5";
    if (price <= 800000) return "5to8";
    if (price <= 1200000) return "8to12";
    return "above12";
  }
  function carDealerKey(car) {
    return String(car.dealerName || "Rehmani Motors").trim().toLowerCase();
  }
  function anySelected(obj) {
    return Object.keys(obj || {}).some(function (k) { return obj[k]; });
  }
  function matchesFilters(car, f) {
    if (f.dealerKey && carDealerKey(car) !== f.dealerKey) return false;
    if (f.area) {
      var hay = [car.location, car.dealerArea, car.dealerName]
        .join(" ").toLowerCase();
      if (hay.indexOf(String(f.area).trim().toLowerCase()) === -1) return false;
    }
    if (anySelected(f.budgets) && !f.budgets[budgetKey(car.price)]) return false;
    if (anySelected(f.brands) && !f.brands[brandOf(car)]) return false;
    if (anySelected(f.fuels) &&
        !fuelTokens(car).some(function (x) { return f.fuels[x]; })) return false;
    if (anySelected(f.bodies) && !f.bodies[car.bodyType]) return false;
    if (anySelected(f.trans) && !f.trans[transToken(car)]) return false;
    if (anySelected(f.owners) && !f.owners[ownerBucket(car)]) return false;
    if (f.yearMin || f.yearMax) {
      var y = Number(car.year);
      if (!y) return false;
      if (f.yearMin && y < Number(f.yearMin)) return false;
      if (f.yearMax && y > Number(f.yearMax)) return false;
    }
    if (f.kmMax) {
      var km = kmNum(car);
      if (km === null || km > Number(f.kmMax)) return false;
    }
    return true;
  }
  // Approximate area coordinates for "Near me" distances.
  var AREA_COORDS = [
    ["bkc", 19.066, 72.870], ["bandra kurla", 19.066, 72.870],
    ["vidyavihar", 19.080, 72.897], ["kurla", 19.065, 72.879],
    ["andheri", 19.113, 72.869], ["bandra", 19.059, 72.829],
    ["dadar", 19.018, 72.843], ["powai", 19.117, 72.906],
    ["ghatkopar", 19.086, 72.908], ["chembur", 19.063, 72.897],
    ["mulund", 19.172, 72.956], ["thane", 19.218, 72.978],
    ["goregaon", 19.166, 72.852], ["malad", 19.187, 72.848],
    ["borivali", 19.230, 72.857], ["vashi", 19.077, 73.016],
    ["navi mumbai", 19.033, 73.030], ["pune", 18.520, 73.856],
    ["nashik", 19.998, 73.790], ["nagpur", 21.146, 79.088],
    ["kolhapur", 16.705, 74.243], ["aurangabad", 19.877, 75.343],
    ["sambhajinagar", 19.877, 75.343], ["mumbai", 19.076, 72.877]
  ];
  function carCoords(car) {
    var lat = Number(car.dealerLat), lng = Number(car.dealerLng);
    if (isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0 &&
        Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: lat, lng: lng, exact: true };
    }
    var hay = [car.location, car.dealerArea].join(" ").toLowerCase();
    for (var i = 0; i < AREA_COORDS.length; i++) {
      if (hay.indexOf(AREA_COORDS[i][0]) !== -1) {
        return { lat: AREA_COORDS[i][1], lng: AREA_COORDS[i][2] };
      }
    }
    return null;
  }
  function haversineKm(lat1, lng1, lat2, lng2) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  // FILTER-END

  // Card order shuffle (Zeb, 24 Dec 2026): bottom/middle cars should also
  // sometimes come on top. One random seed per browser session (tab), so
  // order changes on a fresh visit but never jumps while browsing,
  // filtering or opening cars. Explicit sort choices and search relevance
  // override the shuffle.
  var shuffleSeed = (function () {
    try {
      var v = sessionStorage.getItem("rm-shuffle-seed");
      if (!v) {
        v = String(Math.random()).slice(2) + "-" +
          new Date().toISOString().slice(0, 10);
        sessionStorage.setItem("rm-shuffle-seed", v);
      }
      return v;
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  })();
  function shuffleKey(id) {
    var str = shuffleSeed + ":" + id, h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function freshBadge(car) {
    return car.freshArrival
      ? '<span class="car-badge-fresh">★ Fresh Arrival</span>' : "";
  }

  function sortCars(cars) {
    var list = cars.slice();
    var big = Number.MAX_SAFE_INTEGER;
    switch (F.sort) {
      case "low": list.sort(function (a, b) { return a.price - b.price; }); break;
      case "high": list.sort(function (a, b) { return b.price - a.price; }); break;
      case "year": list.sort(function (a, b) {
        return (Number(b.year) || 0) - (Number(a.year) || 0); }); break;
      case "km": list.sort(function (a, b) {
        return (kmNum(a) === null ? big : kmNum(a)) -
               (kmNum(b) === null ? big : kmNum(b)); }); break;
      case "views": list.sort(function (a, b) {
        return (views[b.id] || 0) - (views[a.id] || 0); }); break;
      case "near": list.sort(function (a, b) {
        return (a._distanceKm == null ? big : a._distanceKm) -
               (b._distanceKm == null ? big : b._distanceKm); }); break;
      default: // "featured": shuffle, unless search relevance is in play
        if (!searchQuery) {
          list.sort(function (a, b) {
            var fa = a.freshArrival ? 0 : 1, fb = b.freshArrival ? 0 : 1;
            return fa - fb || shuffleKey(a.id) - shuffleKey(b.id); });
        }
        break;
    }
    return list;
  }

  function applyFilters(cars) {
    var list = cars.filter(function (car) { return matchesFilters(car, F); });
    if (searchQuery) list = searchCars(list, searchQuery);
    return sortCars(list);
  }

  function serviceBadge(car) {
    var labels = {
      full: "Full Service History",
      partial: "Partial Service History",
      none: "No Service History",
    };
    var label = labels[car.serviceHistory];
    if (!label) return '<span class="service-badge ask">Service history: ask us</span>';
    return '<span class="service-badge ' + esc(car.serviceHistory) + '">' + label + "</span>";
  }

  var PIN =
    '<svg class="pin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';

  function locationText(car) {
    var loc = String(car.location || car.dealerArea || "");
    if (loc && !/maharashtra/i.test(loc)) loc += ", Maharashtra";
    return loc;
  }
  function locationHtml(car, suffix) {
    var dist = car._distanceKm != null
      ? ' <span class="car-distance">· ' +
        esc(t("kmAway", { d: car._distanceKm.toFixed(1) })) + "</span>" : "";
    return '<p class="car-location">' + PIN + "<span>" + esc(locationText(car)) +
      (suffix || "") + "</span>" + dist + "</p>";
  }

  var STORE =
    '<svg class="store-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 7l1.5-3h13L20 7"/><path d="M4 7v13h16V7"/><path d="M4 7a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 7"/><path d="M9.5 20v-5h5v5"/></svg>';
  var HEART =
    '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 20.7C6.4 17 3 13.6 3 9.9 3 7.2 5.1 5 7.7 5c1.7 0 3.3.9 4.3 2.3C13 5.9 14.6 5 16.3 5 18.9 5 21 7.2 21 9.9c0 3.7-3.4 7.1-9 10.8Z"/></svg>';
  var SHARE_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5.5" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/>' +
    '<path d="m8.3 10.8 7.4-4M8.3 13.2l7.4 4"/></svg>';

  function dealerPill(car) {
    return '<p class="dealer-pill">' + STORE +
      '<span class="dealer-pill-name">' + esc(car.dealerName || "Rehmani Motors") + "</span>" +
      '<span class="dealer-kind kind-' + dealerKind(car) + '">' + esc(kindLabel(car)) + "</span></p>";
  }

  function isFav(carId) {
    var f = window.RM_FAVS;
    if (!f) return false;
    if (typeof f.has === "function") return f.has(carId);
    if (Array.isArray(f)) return f.indexOf(carId) !== -1;
    return !!f[carId];
  }
  function favBtn(car, cls) {
    var on = isFav(car.id);
    return '<button type="button" class="fav-btn' + (cls ? " " + cls : "") +
      (on ? " active" : "") + '" data-fav-car="' + esc(car.id) +
      '" aria-pressed="' + on + '" aria-label="Save ' + esc(title(car)) +
      ' to favourites">' + HEART + "</button>";
  }
  function paintFavs() {
    document.querySelectorAll("[data-fav-car]").forEach(function (btn) {
      var on = isFav(btn.getAttribute("data-fav-car"));
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("rm-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }
  function shareCar(carId) {
    var car = allCars().find(function (c) { return c.id === carId; });
    var url = "https://rehmanimotors.com/?car=" + encodeURIComponent(carId);
    var text = car ? title(car) + " — " + formatPrice(car.price) +
      " at Rehmani Motors, BKC Mumbai" : "Rehmani Motors, BKC Mumbai";
    if (navigator.share) {
      navigator.share({ title: text, text: text, url: url })
        .catch(function () { /* user cancelled */ });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url)
        .then(function () { showToast(t("linkCopied")); })
        .catch(function () { showToast(url); });
    } else {
      showToast(url);
    }
  }

  function playBadge(car) {
    return ""; // Drives badge removed from cards (Zeb, 23 Dec 2026)
  }

  function videoHtml(car) {
    var url = car.videoUrl || "";
    if (!url) return "";
    var yt = url.match(/(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (yt) {
      return '<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/' +
        esc(yt[1]) + '" title="Walkaround video of ' + esc(title(car)) +
        '" loading="lazy" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>';
    }
    if (/\.mp4(\?|$)/i.test(url)) {
      return '<div class="video-embed"><video controls playsinline preload="metadata" src="' + esc(url) + '"></video></div>';
    }
    var ig = url.match(/instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
    if (ig) {
      return '<div class="video-embed video-embed-ig"><iframe src="https://www.instagram.com/reel/' +
        esc(ig[1]) + '/embed/" title="Walkaround video of ' + esc(title(car)) +
        '" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen scrolling="no"></iframe></div>';
    }
    var drive = (window.DRIVES || []).find(function (d) { return d.carId === car.id; });
    var href = drive ? "drives.html#" + drive.id : url;
    var attrs = drive ? "" : ' target="_blank" rel="noopener"';
    return '<a class="btn btn-gold btn-wide video-link"' + attrs + ' href="' +
      esc(href) + '">▶ Watch on Drives</a>';
  }

  function verifiedBadge(car) {
    return car.isDealer && car.verified
      ? '<span class="car-badge-verified">✓ Verified Dealer</span>'
      : "";
  }

  function viewLabel(carId) {
    var n = views[carId];
    if (typeof n !== "number") return EYE + "<span>— views</span>";
    return EYE + "<span>" + n.toLocaleString("en-IN") + (n === 1 ? " view" : " views") + "</span>";
  }

  function photoHtml(car, cls) {
    var src = photoSrc(car);
    if (src) {
      return '<img class="' + cls + '" src="' + src + '" alt="' + esc(title(car)) +
        ' for sale at Rehmani Motors, BKC Mumbai" loading="lazy">';
    }
    return '<div class="car-placeholder"><span class="ph-mark">' + esc(initials(car.name)) + "</span>" +
      '<span class="ph-name">' + esc(title(car)) + "</span>" +
      '<span class="ph-note">Photos on WhatsApp</span></div>';
  }

  // Photo gallery: extra photos live in gallery/<car-id>.js plus numbered
  // chunk files gallery/<car-id>-2.js, -3.js, ... (each chunk stays small).
  // Lazy-loaded only when that car's detail view opens (keeps homepage fast).
  // The first chunk declares the total chunk count in CAR_GALLERY_META.
  var galleryLoading = {};
  var galleryLoaded = {};
  function loadGallery(car, done) {
    if (galleryLoaded[car.id]) { done((window.CAR_GALLERY && window.CAR_GALLERY[car.id]) || []); return; }
    if (galleryLoading[car.id]) { galleryLoading[car.id].push(done); return; }
    galleryLoading[car.id] = [done];
    function finish() {
      var cbs = galleryLoading[car.id] || [];
      delete galleryLoading[car.id];
      galleryLoaded[car.id] = true;
      var imgs = (window.CAR_GALLERY && window.CAR_GALLERY[car.id]) || [];
      cbs.forEach(function (cb) { cb(imgs); });
    }
    function loadChunk(n, total) {
      if (n > total) { finish(); return; }
      var script = document.createElement("script");
      script.async = false;
      script.src = "gallery/" + car.id + (n === 1 ? "" : "-" + n) + ".js?v=full1";
      script.onload = script.onerror = function () {
        if (n === 1) {
          total = (window.CAR_GALLERY_META && window.CAR_GALLERY_META[car.id]) || 1;
        }
        loadChunk(n + 1, total);
      };
      document.head.appendChild(script);
    }
    loadChunk(1, 1);
  }

  function galleryHtml(car) {
    if (car.photos && car.photos.length > 1) {
      var imgs = cardKnownImgs(car);
      return '<div class="modal-gallery" data-gallery-for="' + esc(car.id) + '">' +
        imgs.map(function (src, i) {
          return '<button type="button" class="gallery-thumb' + (i === 0 ? " active" : "") +
            '" data-gallery-src="' + i + '" aria-label="Photo ' + (i + 1) + ' of ' +
            esc(title(car)) + '"><img src="' + src + '" alt="" loading="lazy"></button>';
        }).join("") + "</div>";
    }
    if (car.photos && car.photos.length) return "";
    return '<div class="modal-gallery" data-gallery-for="' + esc(car.id) + '">' +
      '<span class="gallery-loading">Loading more photos…</span></div>';
  }

  function fillGallery(car) {
    if (car.photos && car.photos.length) {
      var strip0 = modalBody.querySelector('[data-gallery-for="' + car.id + '"]');
      if (strip0) strip0._imgs = cardKnownImgs(car);
      return;
    }
    loadGallery(car, function (imgs) {
      var strip = modalBody.querySelector('[data-gallery-for="' + car.id + '"]');
      if (!strip) return;
      if (!imgs.length) { strip.remove(); return; }
      var hero = photoSrc(car);
      var all = (hero ? [hero] : []).concat(imgs);
      strip.innerHTML = all.map(function (src, i) {
        return '<button type="button" class="gallery-thumb' + (i === 0 ? " active" : "") +
          '" data-gallery-src="' + i + '" aria-label="Photo ' + (i + 1) + ' of ' +
          esc(title(car)) + '"><img src="' + src + '" alt="" loading="lazy"></button>';
      }).join("");
      strip._imgs = all;
    });
  }

  function specsHtml(car) {
    return [car.fuel, car.transmission, car.km, car.owner, car.color,
            car.seats ? car.seats + " " + t("seats") : "", car.bodyType]
      .filter(Boolean)
      .map(function (s) { return "<span>" + esc(s) + "</span>"; })
      .join("");
  }

  function waLink(car) {
    var direct = enquiryPhone(car) !== WHATSAPP;
    var text = encodeURIComponent(direct
      ? "Hello " + (car.dealerName || "Sir") + ", I am interested in the " +
        title(car) + " (" + formatPrice(car.price) + ") listed by " +
        (car.dealerName || "you") + " via Rehmani Motors website. Please share more details."
      : "Hello Rehmani Motors, I am interested in the " + title(car) +
        " (" + formatPrice(car.price) + ")" +
        (car.isDealer && car.dealerName ? " listed by " + car.dealerName : "") +
        ". Please share more details.");
    return "https://wa.me/" + enquiryPhone(car) + "?text=" + text;
  }

  // In-card photo gallery state, kept across re-renders.
  var cardGal = {}; // carId -> { imgs, idx, loaded, loading }
  function cardKnownImgs(car) {
    var st = cardGal[car.id];
    if (st && st.loaded) return st.imgs;
    if (car.photos && car.photos.length) {
      return car.photos.map(function (ph) {
        return /^(https?:\/\/|data:image\/)/.test(ph) ? ph
          : (window.CAR_PHOTOS && window.CAR_PHOTOS[ph]) || ph;
      }).filter(Boolean);
    }
    var src = photoSrc(car);
    return src ? [src] : [];
  }
  function paintCardPhoto(cardEl, car) {
    if (!cardEl) return;
    var st = cardGal[car.id] || { idx: 0, loaded: false };
    var imgs = cardKnownImgs(car);
    var img = cardEl.querySelector(".car-photo img");
    if (img && imgs[st.idx]) img.src = imgs[st.idx];
    var counter = cardEl.querySelector(".photo-counter");
    if (counter) {
      counter.textContent = (st.idx + 1) + "/" +
        (st.loaded || car.photos ? imgs.length : "…");
      counter.hidden = imgs.length <= 1 && (st.loaded || !!car.photos);
    }
    cardEl.querySelectorAll("[data-card-prev],[data-card-next]").forEach(function (b) {
      b.hidden = imgs.length <= 1 && (st.loaded || !!car.photos);
    });
  }
  function flipCardPhoto(carId, dir, btn) {
    var car = allCars().find(function (c) { return c.id === carId; });
    if (!car) return;
    var cardEl = btn.closest(".car-card");
    var st = cardGal[carId] || (cardGal[carId] = { imgs: [], idx: 0, loaded: false, loading: false });
    function step() {
      var n = st.imgs.length;
      if (n > 1) st.idx = (st.idx + dir + n) % n;
      paintCardPhoto(cardEl, car);
    }
    if (car.photos && car.photos.length) { st.imgs = cardKnownImgs(car); st.loaded = true; step(); return; }
    if (st.loaded) { step(); return; }
    if (st.loading) return;
    st.loading = true;
    var counter = cardEl && cardEl.querySelector(".photo-counter");
    if (counter) counter.textContent = "…";
    loadGallery(car, function (galleryImgs) {
      var hero = photoSrc(car);
      st.imgs = (hero ? [hero] : []).concat(galleryImgs);
      st.loaded = true;
      st.loading = false;
      step();
    });
  }

  function specsBoxHtml(car) {
    var cells = [
      [t("owner"), car.owner], [t("fuel"), car.fuel],
      [t("transmission"), car.transmission], ["Km", car.km],
      [t("seats"), car.seats ? String(car.seats) : ""],
      [t("bodyType"), car.bodyType]
    ];
    return '<div class="specs-box">' + cells.map(function (c) {
      return '<div class="spec-cell"><span class="spec-label">' + esc(c[0]) +
        '</span><span class="spec-value">' + esc(c[1] || "—") + "</span></div>";
    }).join("") + "</div>";
  }

  function carCard(car) {
    var st = cardGal[car.id];
    var idx = st ? st.idx : 0;
    var imgs = cardKnownImgs(car);
    var src = imgs[idx] || imgs[0] || "";
    var knownCount = (st && st.loaded) || (car.photos && car.photos.length);
    var showArrows = !!src && (!knownCount || imgs.length > 1);
    var brand = brandOf(car);
    var model = car.name.slice(brand.length).trim();
    var variant = car.variant && model.indexOf(car.variant) === -1 ? car.variant : "";

    var photo = '<div class="car-photo">' +
      (src
        ? '<img src="' + src + '" alt="' + esc(title(car)) +
          ' for sale at Rehmani Motors, BKC Mumbai" loading="lazy">'
        : photoHtml(car, "")) +
      '<span class="car-badge">' + esc(t("available")) + "</span>" + freshBadge(car) +
      verifiedBadge(car) + playBadge(car) +
      favBtn(car) +
      (showArrows
        ? '<button type="button" class="photo-arrow photo-prev" data-card-prev="' +
            esc(car.id) + '" aria-label="Previous photo of ' + esc(title(car)) + '">‹</button>' +
          '<button type="button" class="photo-arrow photo-next" data-card-next="' +
            esc(car.id) + '" aria-label="Next photo of ' + esc(title(car)) + '">›</button>'
        : "") +
      '<span class="car-views" data-views-for="' + esc(car.id) + '">' + viewLabel(car.id) + "</span>" +
      (src
        ? '<span class="photo-counter"' +
            (knownCount && imgs.length <= 1 ? " hidden" : "") + ">" +
            (idx + 1) + "/" + (knownCount ? imgs.length : "…") + "</span>"
        : "") +
      "</div>";

    return '<article class="car-card reveal" data-car-id="' + esc(car.id) + '">' +
      photo +
      '<div class="car-body">' +
        '<div class="car-title-row"><h3 class="car-name">' +
          '<span class="car-brand">' + esc(brand) + "</span> " +
          '<span class="car-model">' + esc(model) + "</span>" +
          (variant ? ' <span class="car-variant">' + esc(variant) + "</span>" : "") +
          "</h3>" +
          (car.year ? '<span class="car-year">' + esc(car.year) + "</span>" : "") +
        "</div>" +
        specsBoxHtml(car) +
        locationHtml(car) +
        dealerPill(car) +
        '<div class="car-badges-row">' + serviceBadge(car) + "</div>" +
        '<div class="price-block">' +
          '<span class="price-label">' + esc(t("ourPrice")) + "</span>" +
          '<p class="car-price">' + formatPrice(car.price) +
            (car.priceNote ? "<small>" + esc(car.priceNote) + "</small>" : "") + "</p>" +
          (car.price > 0
            ? '<p class="car-emi">' + esc(t("emiFrom")) + " <strong>" +
              formatPrice(emiFromPrice(car.price)) + '/month</strong> <span>· 70% loan · 5 yrs</span></p>'
            : "") +
        "</div>" +
        '<div class="car-actions">' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(car) + '">' +
            esc(t("whatsapp")) + "</a>" +
          '<button type="button" class="btn btn-view" data-open-car="' + esc(car.id) + '">' +
            esc(t("view")) + " →</button>" +
          '<button type="button" class="share-btn" data-share-car="' + esc(car.id) +
            '" aria-label="Share ' + esc(title(car)) + '">' + SHARE_ICON + "</button>" +
        "</div>" +
      "</div></article>";
  }

  // ---- Search (typed + voice, Hindi/Hinglish/English) ----
  // SEARCH-MATCHER-START (pure functions, unit-tested in node)
  var SEARCH_FILLER = {
    car:1, cars:1, gaadi:1, gadi:1, chahiye:1, chahie:1, mujhe:1, dikhao:1,
    dikha:1, show:1, me:1, please:1, hai:1, hain:1, ka:1, ki:1, ke:1, ko:1,
    ek:1, a:1, an:1, the:1, for:1, with:1, wala:1, wali:1, mein:1, mai:1,
    search:1, find:1, looking:1, want:1, need:1, buy:1, kharidni:1, leni:1,
    available:1, koi:1, kuch:1, batao:1, price:1, rate:1, budget:1
  };
  var SEARCH_NUMWORDS = {
    one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9,
    ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15,
    sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20,
    ek:1, do:2, teen:3, char:4, chaar:4, paanch:5, panch:5, chhe:6, chhah:6,
    saat:7, aath:8, nau:9, dus:10, das:10, gyarah:11, baarah:12, barah:12,
    terah:13, chaudah:14, pandrah:15, solah:16, satrah:17, atharah:18,
    unnees:19, bees:20, ikkees:21, baees:22, teees:23
  };
  var SEARCH_DEVANAGARI = {
    "पेट्रोल":"petrol", "डीजल":"diesel", "डिजल":"diesel", "सीएनजी":"cng",
    "मैनुअल":"manual", "ऑटोमैटिक":"automatic", "ऑटोमेटिक":"automatic",
    "लाख":"lakh", "अंदर":"andar", "नीचे":"neeche", "ऊपर":"upar",
    "गाड़ी":"gaadi", "गाडी":"gaadi", "कार":"car", "चाहिए":"chahiye",
    "दिखाओ":"dikhao", "मुझे":"mujhe", "है":"hai", "का":"ka", "की":"ki",
    "के":"ke", "से":"se", "तक":"tak", "में":"mein",
    "एक":"ek", "दो":"do", "तीन":"teen", "चार":"char", "पांच":"paanch",
    "पाँच":"paanch", "छह":"chhe", "सात":"saat", "आठ":"aath", "नौ":"nau",
    "दस":"dus", "ग्यारह":"gyarah", "बारह":"baarah", "तेरह":"terah",
    "चौदह":"chaudah", "पंद्रह":"pandrah", "सोलह":"solah", "सत्रह":"satrah",
    "अठारह":"atharah", "उन्नीस":"unnees", "बीस":"bees", "हज़ार":"hazaar",
    "हजार":"hazaar", "आई":"i", "ट्वेंटी":"twenty", "ट्वेन्टी":"twenty",
    "फॉर्च्यूनर":"fortuner", "फॉर्चूनर":"fortuner", "क्विड":"kwid",
    "बलेनो":"baleno", "ब्रेज़ा":"brezza", "ब्रेजा":"brezza", "थार":"thar",
    "अर्टिगा":"ertiga", "इकोस्पोर्ट":"ecosport", "ऑक्टेविया":"octavia",
    "मर्सिडीज":"mercedes", "मर्सिडीज़":"mercedes", "हुंडई":"hyundai",
    "हुंडे":"hyundai", "मारुति":"maruti", "टोयोटा":"toyota",
    "महिंद्रा":"mahindra", "रेनो":"renault", "फोर्ड":"ford", "स्कोडा":"skoda",
    "सफेद":"white", "काला":"black", "काली":"black", "लाल":"red",
    "नीला":"blue", "नीली":"blue", "नारंगी":"orange",
    "सस्ती":"sasti", "सस्ता":"sasti", "कम":"kam", "बजट":"budget", "लो":"low"
  };

  function normalizeSearchText(raw) {
    var s = " " + String(raw || "").toLowerCase() + " ";
    Object.keys(SEARCH_DEVANAGARI).forEach(function (k) {
      s = s.split(k).join(" " + SEARCH_DEVANAGARI[k] + " ");
    });
    s = s.replace(/₹/g, " rs ")
      .replace(/(\d),(\d)/g, "$1$2").replace(/(\d),(\d)/g, "$1$2")
      .replace(/[^a-z0-9.\- ]+/g, " ")
      .replace(/\bi\s*[- ]?\s*20\b/g, " i20 ")
      .replace(/\bi\s+twenty\b/g, " i20 ")
      .replace(/\b4\s*x\s*4\b/g, " 4x4 ")
      .replace(/\s+/g, " ").trim();
    return s;
  }

  // "two thousand sixteen" / "do hazaar solah" / "twenty sixteen" -> 2016
  function spokenYears(s) {
    function num(w) {
      if (/^\d+$/.test(w)) return Number(w);
      return SEARCH_NUMWORDS[w] || null;
    }
    s = s.replace(/\b(two|do)\s+(thousand|hazaar|hazar)\s+([a-z]+|\d+)\b/g,
      function (m, a, b, c) {
        var n = num(c);
        return n !== null && n < 100 ? " " + (2000 + n) + " " : m;
      });
    s = s.replace(/\btwenty\s+([a-z]+)\b/g, function (m, c) {
      var n = SEARCH_NUMWORDS[c];
      return n !== undefined && n < 30 ? " " + (2000 + n) + " " : m;
    });
    return s.replace(/\s+/g, " ").trim();
  }

  function parseSearch(raw) {
    var s = spokenYears(normalizeSearchText(raw));
    var minPrice = null, maxPrice = null;
    // "low budget car" / "sasti gaadi" -> cars up to ₹3.5 lakh (Zeb, 23 Dec 2026)
    if (/\b(low\s*budget|sasti|cheap|kam\s+budget|budget\s+car)\b/.test(s)) {
      maxPrice = 350000;
      s = s.replace(/\b(low\s*budget|sasti|cheap|kam\s+budget|budget\s+car)\b/g, " ");
    }
    function lakhVal(tok) {
      if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok) * 100000;
      var n = SEARCH_NUMWORDS[tok];
      return n !== undefined ? n * 100000 : null;
    }
    // Range: "5 se 8 lakh", "5 to 8 lakh", "5-8 lakh"
    s = s.replace(/(\S+)\s*(?:se|to|-)\s*(\S+)\s*(?:lakh|lac|lacs)\b/g,
      function (m, a, b) {
        var lo = lakhVal(a), hi = lakhVal(b);
        if (lo !== null && hi !== null) { minPrice = lo; maxPrice = hi; return " "; }
        return m;
      });
    // Under: "under 3 lakh", "3 lakh ke andar/neeche/tak"
    s = s.replace(/\b(?:under|below|andar|neeche|max|maximum)\s+(\S+)\s*(?:lakh|lac|lacs)?\b/g,
      function (m, a) {
        var v = lakhVal(a);
        if (v !== null) { maxPrice = v; return " "; }
        return m;
      });
    s = s.replace(/(\S+)\s*(?:lakh|lac|lacs)\s*(?:ke\s+)?(?:andar|neeche|tak|below|under)\b/g,
      function (m, a) {
        var v = lakhVal(a);
        if (v !== null) { maxPrice = v; return " "; }
        return m;
      });
    // Above: "above 12 lakh", "12 lakh se upar/zyada"
    s = s.replace(/\b(?:above|over|upar|zyada|jada)\s+(\S+)\s*(?:lakh|lac|lacs)?\b/g,
      function (m, a) {
        var v = lakhVal(a);
        if (v !== null) { minPrice = v; return " "; }
        return m;
      });
    s = s.replace(/(\S+)\s*(?:lakh|lac|lacs)\s*(?:se\s+)?(?:upar|zyada|jada|above|over)\b/g,
      function (m, a) {
        var v = lakhVal(a);
        if (v !== null) { minPrice = v; return " "; }
        return m;
      });
    // Bare amount: "5 lakh" or "500000" means budget up to that
    if (minPrice === null && maxPrice === null) {
      s = s.replace(/(\S+)\s*(?:lakh|lac|lacs)\b/g, function (m, a) {
        var v = lakhVal(a);
        if (v !== null) { maxPrice = v; return " "; }
        return m;
      });
      s = s.replace(/\b(\d{5,7})\b/g, function (m, a) {
        var v = Number(a);
        if (v >= 50000 && v <= 5000000) { maxPrice = v; return " "; }
        return m;
      });
    }
    // Phrases -> single terms
    s = s.replace(/\b7\s*seater\b/g, " 7seater ")
      .replace(/\bseven\s+seater\b/g, " 7seater ")
      .replace(/\b(first|1st|single)\s+owner\b/g, " 1stowner ")
      .replace(/\b(second|2nd)\s+owner\b/g, " 2ndowner ")
      .replace(/\bservice\s+history\b/g, " servicehistory ")
      .replace(/\s+/g, " ").trim();
    var terms = s.split(" ").filter(function (t) {
      return t && !SEARCH_FILLER[t] && t !== "lakh" && t !== "rs" && t !== "se";
    });
    return { terms: terms, minPrice: minPrice, maxPrice: maxPrice,
             active: terms.length > 0 || minPrice !== null || maxPrice !== null };
  }

  var SEARCH_SYNONYMS = {
    automatic: ["automatic", "amt", "auto", "dsg"],
    auto: ["automatic", "amt", "auto", "dsg"],
    amt: ["automatic", "amt", "auto", "dsg"],
    manual: ["manual"],
    suv: ["suv"],
    hatchback: ["hatchback"],
    sedan: ["sedan"],
    "7seater": ["7seater", "7-seater", "seven seater"],
    white: ["white"], black: ["black"], red: ["red"], blue: ["blue"],
    orange: ["orange"]
  };
  // Body-type tags inferred from model names present in the data.
  function carSearchFields(car) {
    var name = String(car.name || "").toLowerCase();
    var tags = "";
    if (/fortuner|thar|brezza|ecosport/.test(name)) tags += " suv";
    if (/kwid|i20|baleno/.test(name)) tags += " hatchback";
    if (/octavia|bmw|mercedes|c-class/.test(name)) tags += " sedan";
    if (/ertiga|fortuner/.test(name)) tags += " 7seater 7-seater";
    if (car.serviceHistory === "full") tags += " servicehistory full service history";
    if (car.bodyType) tags += " " + String(car.bodyType).toLowerCase();
    if (Number(car.seats) >= 7) tags += " 7seater 7-seater";
    return [
      { text: name + " " + String(car.dealerName || "").toLowerCase(), weight: 6 },
      { text: String(car.year || ""), weight: 5 },
      { text: String(car.fuel || "").toLowerCase(), weight: 4 },
      { text: String(car.transmission || "").toLowerCase(), weight: 4 },
      { text: String(car.owner || "").toLowerCase().replace(/\s+/g, ""), weight: 3 },
      { text: String(car.color || "").toLowerCase(), weight: 3 },
      { text: tags, weight: 3 },
      { text: String(car.location || "").toLowerCase() + " " +
              String(car.dealerArea || "").toLowerCase(), weight: 2 },
      { text: ((car.highlights || []).join(" ") + " " +
              String(car.description || "")).toLowerCase(), weight: 1 }
    ];
  }

  function scoreCarForSearch(car, parsed) {
    if (parsed.minPrice !== null && car.price < parsed.minPrice) return -1;
    if (parsed.maxPrice !== null && car.price > parsed.maxPrice) return -1;
    if (!parsed.terms.length) return { score: 0, matched: 0 };
    var fields = carSearchFields(car);
    var score = 0, matched = 0;
    parsed.terms.forEach(function (term) {
      var variants = SEARCH_SYNONYMS[term] || [term];
      var best = 0;
      fields.forEach(function (f) {
        if (!f.text) return;
        variants.forEach(function (v) {
          if (f.text.indexOf(v) !== -1 && f.weight > best) best = f.weight;
        });
      });
      score += best;
      if (best > 0) matched++;
    });
    return { score: score, matched: matched };
  }

  // Returns matching cars, best match first. Budget phrases are hard
  // filters; term matches are score-ranked (a term matching nothing does
  // not zero out the whole result, but pure nonsense returns []).
  function searchCars(cars, rawQuery) {
    var parsed = parseSearch(rawQuery);
    if (!parsed.active) return cars.slice();
    var scored = [];
    cars.forEach(function (car, i) {
      var r = scoreCarForSearch(car, parsed);
      if (r !== -1 && (parsed.terms.length === 0 || r.matched > 0)) {
        scored.push({ car: car, score: r.score, matched: r.matched, idx: i });
      }
    });
    if (!scored.length) return [];
    if (parsed.terms.length) {
      // Keep only the tier matching the most search terms (all terms when
      // some car matches all; otherwise the best partial tier).
      var maxMatched = Math.max.apply(null,
        scored.map(function (x) { return x.matched; }));
      scored = scored.filter(function (x) { return x.matched === maxMatched; });
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.idx - b.idx;
    });
    return scored.map(function (x) { return x.car; });
  }
  // SEARCH-MATCHER-END


  function render() {
    // Main Cars grid shows EVERY available car: Rehmani own + admin-added
    // + partner dealer cars (e.g. Arif). Dealer section below repeats
    // dealer cars under their profile; enquiry routes to dealerPhone.
    var all = allCars();
    var cars = applyFilters(all);
    grid.innerHTML = cars.map(carCard).join("");
    emptyEl.hidden = cars.length > 0;
    countEl.textContent = (cars.length === all.length && !searchQuery && !F.dealerKey
      ? t("showingAll", { n: cars.length })
      : t("showingOf", { n: cars.length, total: all.length })) +
      (F.dealerKey && F.dealerName ? " · " + F.dealerName : "");
    observeReveals();
  }

  function renderDealer() {
    var dealerGrid = document.getElementById("dealer-car-grid");
    var dealerEmpty = document.getElementById("dealer-empty");
    if (!dealerGrid) return;
    var all = dealerCars();
    var cars = applyFilters(all);
    dealerGrid.innerHTML = cars.length
      ? cars.map(carCard).join("")
      : (all.length
          ? '<p class="empty-note">No dealer car matches this filter right now.</p>'
          : "");
    if (dealerEmpty) dealerEmpty.hidden = all.length > 0;
    observeReveals();
  }

  // ---- Filter panel (checkbox groups generated from data, with counts) ----
  var BUDGET_OPTS = [
    ["under3", "Under ₹3 lakh"], ["3to5", "₹3 – 5 lakh"],
    ["5to8", "₹5 – 8 lakh"], ["8to12", "₹8 – 12 lakh"],
    ["above12", "Above ₹12 lakh"]
  ];
  function checkGroupHtml(group, opts, counts) {
    return opts.map(function (o) {
      var value = o[0], label = o[1];
      return '<label class="check-item"><input type="checkbox" data-filter-group="' +
        group + '" value="' + esc(value) + '"' +
        (F[group][value] ? " checked" : "") + "><span>" + esc(label) +
        '</span><em>(' + (counts[value] || 0) + ")</em></label>";
    }).join("");
  }
  function buildFilterOptions() {
    var cars = allCars();
    function counts(fn) {
      var c = {};
      cars.forEach(function (car) {
        var vals = fn(car);
        (Array.isArray(vals) ? vals : [vals]).forEach(function (v) {
          if (v) c[v] = (c[v] || 0) + 1;
        });
      });
      return c;
    }
    function optsFrom(c) {
      return Object.keys(c).sort().map(function (k) { return [k, k]; });
    }
    var brandC = counts(function (c) { return brandOf(c); });
    var fuelC = counts(function (c) { return fuelTokens(c); });
    var bodyC = counts(function (c) { return c.bodyType; });
    var transC = counts(function (c) { return transToken(c); });
    var ownerC = counts(function (c) { return ownerBucket(c); });
    var budgetC = counts(function (c) { return budgetKey(c.price); });
    var set = function (id, html) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };
    set("filter-budget-group", checkGroupHtml("budgets", BUDGET_OPTS, budgetC));
    set("filter-brand-group", checkGroupHtml("brands", optsFrom(brandC), brandC));
    set("filter-fuel-group", checkGroupHtml("fuels", optsFrom(fuelC), fuelC));
    set("filter-body-group", checkGroupHtml("bodies", optsFrom(bodyC), bodyC));
    set("filter-trans-group", checkGroupHtml("trans", optsFrom(transC), transC));
    set("filter-owner-group", checkGroupHtml("owners",
      [["1", "1st Owner"], ["2", "2nd Owner"], ["3+", "3rd+ Owner"]], ownerC));
  }

  function clearFilters() {
    F = { area: "", budgets: {}, brands: {}, fuels: {}, bodies: {},
          trans: {}, owners: {}, yearMin: "", yearMax: "", kmMax: "",
          sort: "featured", dealerKey: "", dealerName: "" };
    ["filter-area", "filter-year-min", "filter-year-max"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = "";
    });
    var km = document.getElementById("filter-km-max");
    if (km) km.value = "";
    if (sortSel) sortSel.value = "featured";
    var status = document.getElementById("near-me-status");
    if (status) status.textContent = "";
    allCars().forEach(function (car) { delete car._distanceKm; });
    buildFilterOptions();
    render(); renderDealer(); renderDirectory();
  }

  function setupFilters() {
    var panel = document.getElementById("car-filters");
    if (!panel) return;
    panel.addEventListener("change", function (e) {
      var cb = e.target.closest("[data-filter-group]");
      if (cb) {
        F[cb.getAttribute("data-filter-group")][cb.value] = cb.checked;
        render(); renderDealer();
      }
    });
    var area = document.getElementById("filter-area");
    if (area) area.addEventListener("input", function () {
      F.area = area.value;
      render(); renderDealer();
    });
    [["filter-year-min", "yearMin"], ["filter-year-max", "yearMax"],
     ["filter-km-max", "kmMax"]].forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) el.addEventListener("input", function () {
        F[pair[1]] = el.value;
        render(); renderDealer();
      });
    });
    if (sortSel) sortSel.addEventListener("change", function () {
      F.sort = sortSel.value;
      render(); renderDealer();
    });
    var clear = document.getElementById("filter-clear");
    if (clear) clear.addEventListener("click", clearFilters);
    var nearBtn = document.getElementById("near-me");
    var nearStatus = document.getElementById("near-me-status");
    if (nearBtn) nearBtn.addEventListener("click", function () {
      if (!navigator.geolocation) {
        if (nearStatus) nearStatus.textContent = t("nearUnavailable");
        return;
      }
      if (nearStatus) nearStatus.textContent = "…";
      navigator.geolocation.getCurrentPosition(function (pos) {
        allCars().forEach(function (car) {
          var c = carCoords(car);
          car._distanceKm = c
            ? haversineKm(pos.coords.latitude, pos.coords.longitude, c.lat, c.lng)
            : null;
        });
        F.sort = "near";
        if (sortSel) {
          var nearOpt = sortSel.querySelector('option[value="near"]');
          if (nearOpt) nearOpt.hidden = false;
          sortSel.value = "near";
        }
        if (nearStatus) nearStatus.textContent = t("nearSorted");
        render(); renderDealer();
      }, function () {
        if (nearStatus) nearStatus.textContent = t("nearDenied");
      }, { timeout: 10000, maximumAge: 300000 });
    });
  }

  // ---- Dealer directory (grouped by dealer) ----
  function renderDirectory() {
    var box = document.getElementById("dealer-directory");
    if (!box) return;
    var groups = {};
    var order = [];
    allCars().forEach(function (car) {
      var key = carDealerKey(car);
      if (!groups[key]) {
        groups[key] = { key: key, name: car.dealerName || "Rehmani Motors",
          area: car.dealerArea || car.location || "", kind: dealerKind(car),
          count: 0, isOwn: dealerKind(car) === "own", phone: "" };
        order.push(key);
      }
      groups[key].count++;
      if (!groups[key].phone) groups[key].phone = normPhone(car.dealerPhone);
    });
    order.sort(function (a, b) {
      return (groups[b].isOwn ? 1 : 0) - (groups[a].isOwn ? 1 : 0);
    });
    box.innerHTML = order.map(function (key) {
      var g = groups[key];
      var fakeCar = { dealerType: g.kind };
      return '<article class="dealer-dir-card' +
          (F.dealerKey === key ? " active" : "") + '">' +
        '<p class="dealer-pill">' + STORE +
          '<span class="dealer-pill-name">' + esc(g.name) + "</span>" +
          '<span class="dealer-kind kind-' + g.kind + '">' +
            esc(kindLabel(fakeCar)) + "</span></p>" +
        '<p class="dealer-dir-meta">' + PIN + "<span>" +
          esc(g.area ? (locationText({ location: g.area })) : "") + "</span></p>" +
        '<p class="dealer-dir-count"><strong>' + g.count + "</strong> " +
          esc(t("carsWord")) + "</p>" +
        '<button type="button" class="btn btn-view dealer-dir-btn" data-dealer-view="' +
          esc(key) + '" data-dealer-name="' + esc(g.name) +
          '" data-dealer-own="' + (g.isOwn ? "1" : "0") + '">' +
          esc(t("viewCars")) + " →</button>" +
        '<a class="btn btn-wa" target="_blank" rel="noopener" href="' +
          dealerWaUrl(g) + '">' + esc(t("whatsapp")) + "</a>" +
        '<a class="btn btn-call" href="' + dealerCallUrl(g) + '">' +
          esc(t("call") || "Call") + "</a>" +
        "</article>";
    }).join("");
    renderDealerMap();
  }

  // ---- Dealers Near You map (Leaflet + OpenStreetMap, lazy-loaded) ----
  var dealerMap = null;
  var dealerMarkers = {};
  var dealerUserMarker = null;
  var dealerMapUserPos = null;
  var dealerMapLoading = false;
  var dealerMapFailed = false;

  function dealerGroups() {
    var groups = {};
    var order = [];
    allCars().forEach(function (car) {
      var area = car.dealerArea || car.location || "";
      var key = carDealerKey(car) + "|" + area.trim().toLowerCase();
      if (!groups[key]) {
        groups[key] = { key: key, dealerKey: carDealerKey(car),
          name: car.dealerName || "Rehmani Motors", area: area,
          kind: dealerKind(car), count: 0, phone: "",
          isOwn: dealerKind(car) === "own", coords: null, distanceKm: null };
        order.push(key);
      }
      var g = groups[key];
      g.count++;
      if (!g.phone) g.phone = normPhone(car.dealerPhone);
      var c = carCoords(car);
      if (c && (!g.coords || c.exact)) g.coords = c;
    });
    var list = order.map(function (k) { return groups[k]; });
    list.forEach(function (g) {
      g.distanceKm = (dealerMapUserPos && g.coords)
        ? haversineKm(dealerMapUserPos.lat, dealerMapUserPos.lng,
            g.coords.lat, g.coords.lng)
        : null;
    });
    list.sort(function (a, b) {
      if (dealerMapUserPos) {
        var big = Number.MAX_SAFE_INTEGER;
        return (a.distanceKm == null ? big : a.distanceKm) -
               (b.distanceKm == null ? big : b.distanceKm);
      }
      return ((b.isOwn ? 1 : 0) - (a.isOwn ? 1 : 0)) || (b.count - a.count);
    });
    return list;
  }

  function dealerDirectionsUrl(g) {
    var dest = g.coords
      ? g.coords.lat + "," + g.coords.lng
      : encodeURIComponent(g.name + ", " + g.area);
    return "https://www.google.com/maps/dir/?api=1&destination=" + dest;
  }
  function dealerWaUrl(g) {
    var direct = !g.isOwn && normPhone(g.phone);
    return "https://wa.me/" + (direct || WHATSAPP) + "?text=" + encodeURIComponent(direct
      ? "Hello " + g.name + ", I want details of your cars" +
        (g.area ? " (" + g.area + ")" : "") + " via Rehmani Motors website."
      : "Hello Rehmani Motors, I want details of cars at " + g.name +
        (g.area ? " (" + g.area + ")" : "") + ".");
  }
  function dealerCallUrl(g) {
    return "tel:+" + ((!g.isOwn && normPhone(g.phone)) || WHATSAPP);
  }
  function dealerKindBadge(g) {
    return '<span class="dealer-kind kind-' + g.kind + '">' +
      esc(kindLabel({ dealerType: g.kind })) + "</span>";
  }

  function renderDealerMap() {
    var listEl = document.getElementById("dealer-map-list");
    if (!listEl) return;
    var groups = dealerGroups();
    listEl.innerHTML = groups.map(function (g, i) {
      var dist = g.distanceKm != null
        ? ' <span class="car-distance">· ' +
          esc(t("kmAway", { d: g.distanceKm.toFixed(1) })) + "</span>" : "";
      return '<article class="dealer-map-item" data-map-dealer="' + esc(g.key) +
          '" tabindex="0" role="button" aria-label="' + esc(g.name) + '">' +
        '<span class="dealer-map-num">' + (i + 1) + "</span>" +
        '<div class="dealer-map-item-main">' +
          '<p class="dealer-pill">' + STORE +
            '<span class="dealer-pill-name">' + esc(g.name) + "</span>" +
            dealerKindBadge(g) + "</p>" +
          '<p class="dealer-dir-meta">' + PIN + "<span>" +
            esc(g.area ? locationText({ location: g.area }) : "") +
            dist + "</span></p>" +
          '<p class="dealer-dir-count"><strong>' + g.count + "</strong> " +
            esc(t("carsWord")) + "</p>" +
        "</div>" +
        '<div class="dealer-map-actions">' +
          '<button type="button" class="btn btn-view" data-dealer-view="' +
            esc(g.dealerKey) + '" data-dealer-name="' + esc(g.name) +
            '" data-dealer-own="' + (g.isOwn ? "1" : "0") +
            '" data-dealer-force="1">' + esc(t("viewCars")) + " →</button>" +
          '<a class="btn btn-map-dir" target="_blank" rel="noopener" href="' +
            dealerDirectionsUrl(g) + '">' + esc(t("directions")) + "</a>" +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' +
            dealerWaUrl(g) + '">' + esc(t("whatsapp")) + "</a>" +
          '<a class="btn btn-call" href="' + dealerCallUrl(g) + '">' +
            esc(t("call") || "Call") + "</a>" +
        "</div></article>";
    }).join("");
    refreshDealerMarkers(groups);
  }

  function dealerPopupHtml(g) {
    return '<div class="dealer-popup">' +
      '<p class="dealer-pill">' + STORE +
        '<span class="dealer-pill-name">' + esc(g.name) + "</span>" +
        dealerKindBadge(g) + "</p>" +
      '<p class="dealer-dir-meta">' + PIN + "<span>" +
        esc(g.area ? locationText({ location: g.area }) : "") + "</span></p>" +
      '<p class="dealer-dir-count"><strong>' + g.count + "</strong> " +
        esc(t("carsWord")) + "</p>" +
      '<div class="dealer-map-actions">' +
        '<button type="button" class="btn btn-view" data-dealer-view="' +
          esc(g.dealerKey) + '" data-dealer-name="' + esc(g.name) +
          '" data-dealer-own="' + (g.isOwn ? "1" : "0") +
          '" data-dealer-force="1">' + esc(t("viewCars")) + " →</button>" +
        '<a class="btn btn-map-dir" target="_blank" rel="noopener" href="' +
          dealerDirectionsUrl(g) + '">' + esc(t("directions")) + "</a>" +
        '<a class="btn btn-wa" target="_blank" rel="noopener" href="' +
          dealerWaUrl(g) + '">' + esc(t("whatsapp")) + "</a>" +
        '<a class="btn btn-call" href="' + dealerCallUrl(g) + '">' +
          esc(t("call") || "Call") + "</a>" +
      "</div></div>";
  }

  function refreshDealerMarkers(groups) {
    if (!dealerMap || !window.L) return;
    groups = groups || dealerGroups();
    Object.keys(dealerMarkers).forEach(function (k) {
      dealerMap.removeLayer(dealerMarkers[k]);
    });
    dealerMarkers = {};
    var bounds = [];
    groups.forEach(function (g, i) {
      if (!g.coords) return;
      var icon = window.L.divIcon({
        className: "dealer-pin-wrap",
        html: '<span class="dealer-pin' + (g.isOwn ? " own" : "") + '">' +
          (i + 1) + "</span>",
        iconSize: [34, 34], iconAnchor: [17, 32], popupAnchor: [0, -30]
      });
      var marker = window.L.marker([g.coords.lat, g.coords.lng],
        { icon: icon, title: g.name })
        .addTo(dealerMap)
        .bindPopup(dealerPopupHtml(g));
      dealerMarkers[g.key] = marker;
      bounds.push([g.coords.lat, g.coords.lng]);
    });
    if (dealerMapUserPos) bounds.push([dealerMapUserPos.lat, dealerMapUserPos.lng]);
    if (bounds.length === 1) dealerMap.setView(bounds[0], 13);
    else if (bounds.length > 1) {
      dealerMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }

  function loadLeaflet(done) {
    if (window.L) { done(true); return; }
    if (dealerMapFailed) { done(false); return; }
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
    css.crossOrigin = "";
    document.head.appendChild(css);
    var script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    script.crossOrigin = "";
    script.onload = function () { done(!!window.L); };
    script.onerror = function () { dealerMapFailed = true; done(false); };
    document.head.appendChild(script);
  }

  function initDealerMap() {
    var el = document.getElementById("dealer-map");
    if (!el || dealerMap || dealerMapLoading) return;
    dealerMapLoading = true;
    loadLeaflet(function (ok) {
      dealerMapLoading = false;
      var fallback = document.getElementById("dealer-map-fallback");
      if (!ok || !window.L) {
        dealerMapFailed = true;
        if (fallback) fallback.textContent = t("mapUnavailable");
        return;
      }
      if (fallback) fallback.remove();
      dealerMap = window.L.map(el, { scrollWheelZoom: false })
        .setView([19.076, 72.877], 12);
      var tileErrors = 0;
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).on("tileerror", function () {
        tileErrors++;
        if (tileErrors === 4) {
          var status = document.getElementById("dealer-map-status");
          if (status) status.textContent = t("mapUnavailable");
        }
      }).addTo(dealerMap);
      dealerMap.on("focus", function () { dealerMap.scrollWheelZoom.enable(); });
      dealerMap.on("blur", function () { dealerMap.scrollWheelZoom.disable(); });
      refreshDealerMarkers();
      if (dealerMapUserPos) showUserOnMap(false);
      setTimeout(function () { dealerMap.invalidateSize(); }, 250);
      setTimeout(function () { dealerMap.invalidateSize(); }, 900);
    });
  }

  function showUserOnMap(center) {
    if (!dealerMap || !window.L || !dealerMapUserPos) return;
    if (dealerUserMarker) dealerMap.removeLayer(dealerUserMarker);
    dealerUserMarker = window.L.marker(
      [dealerMapUserPos.lat, dealerMapUserPos.lng], {
        icon: window.L.divIcon({ className: "dealer-pin-wrap",
          html: '<span class="dealer-pin user">●</span>',
          iconSize: [30, 30], iconAnchor: [15, 15] }),
        title: t("yourLocation")
      }).addTo(dealerMap).bindPopup(esc(t("yourLocation")));
    if (center) {
      dealerMap.setView([dealerMapUserPos.lat, dealerMapUserPos.lng], 13);
    }
  }

  function setupDealerMap() {
    var wrap = document.getElementById("map");
    if (!wrap) return;
    renderDealerMap();
    var nearBtn = document.getElementById("map-near-me");
    var status = document.getElementById("dealer-map-status");
    if (nearBtn) nearBtn.addEventListener("click", function () {
      if (!navigator.geolocation) {
        if (status) status.textContent = t("nearUnavailable");
        return;
      }
      if (status) status.textContent = "…";
      navigator.geolocation.getCurrentPosition(function (pos) {
        dealerMapUserPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (status) status.textContent = t("mapNearSorted");
        renderDealerMap();
        initDealerMap();
        showUserOnMap(true);
      }, function () {
        if (status) status.textContent = t("nearDenied");
      }, { timeout: 10000, maximumAge: 300000 });
    });
    var listEl = document.getElementById("dealer-map-list");
    if (listEl) {
      var openPin = function (item) {
        var key = item.getAttribute("data-map-dealer");
        initDealerMap();
        var tries = 0;
        (function wait() {
          var marker = dealerMarkers[key];
          if (marker && dealerMap) {
            dealerMap.setView(marker.getLatLng(),
              Math.max(dealerMap.getZoom(), 13));
            marker.openPopup();
            document.getElementById("dealer-map")
              .scrollIntoView({ behavior: "smooth", block: "center" });
          } else if (++tries < 20 && !dealerMapFailed) {
            setTimeout(wait, 250);
          }
        })();
      };
      listEl.addEventListener("click", function (e) {
        if (e.target.closest("a,button")) return;
        var item = e.target.closest("[data-map-dealer]");
        if (item) openPin(item);
      });
      listEl.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.key !== " ") return;
        var item = e.target.closest("[data-map-dealer]");
        if (item) { e.preventDefault(); openPin(item); }
      });
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (en) { return en.isIntersecting; })) {
          io.disconnect();
          initDealerMap();
        }
      }, { rootMargin: "400px 0px" });
      io.observe(wrap);
    } else {
      initDealerMap();
    }
    if (location.hash === "#map") initDealerMap();
  }

  function renderDrives() {
    var row = document.getElementById("video-row");
    var empty = document.getElementById("video-empty");
    if (!row) return;
    var drives = (window.DRIVES || []).filter(function (d) { return d && d.videoUrl && !d.sold && !hiddenCarIds[d.carId]; });
    row.innerHTML = drives.map(function (d) {
      var car = allCars().find(function (c) { return c.id === d.carId; });
      var posterCar = car || { name: d.title, year: "", photo: d.poster || "" };
      return '<a class="video-card reveal" href="drives.html#' + esc(d.id) +
        '" aria-label="Watch ' + esc(d.title) + ' on Drives">' +
        '<span class="video-thumb">' + photoHtml(posterCar, "") +
          '<span class="video-play">▶</span>' +
          '<span class="car-views" data-views-for="' + esc(d.id) + '">' + viewLabel(d.id) + "</span>" +
          '<span class="video-comments" data-comment-count-for="' + esc(d.id) + '" hidden></span>' +
        "</span>" +
        '<span class="video-meta"><strong>' + esc(d.title) + "</strong>" +
        "<span>" + esc(d.priceLabel || "") + " • " + esc(d.location || "") + "</span></span>" +
        "</a>";
    }).join("");
    if (empty) empty.hidden = drives.length > 0;
    observeReveals();
    loadCommentCounts();
  }

  function paintCommentCounts() {
    document.querySelectorAll("[data-comment-count-for]").forEach(function (el) {
      var n = commentCounts[el.getAttribute("data-comment-count-for")];
      if (typeof n === "number" && n > 0) {
        el.textContent = "💬 " + n;
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  }
  var commentCounts = {};
  function loadCommentCounts() {
    fetch("/api/comments?counts=1")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (body && body.counts) { commentCounts = body.counts; paintCommentCounts(); }
      })
      .catch(function () { /* badges stay hidden if offline */ });
  }

  // ---- Real view counts ----
  function paintViews() {
    document.querySelectorAll("[data-views-for]").forEach(function (el) {
      el.innerHTML = viewLabel(el.getAttribute("data-views-for"));
    });
  }

  function loadViews() {
    fetch("/api/views")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (body && body.views) {
          views = body.views;
          paintViews();
          if (F.sort === "views") { render(); renderDealer(); }
        }
      })
      .catch(function () { /* counts stay as placeholders if offline */ });
  }

  function countView(carId) {
    var key = "rm_viewed_" + carId;
    var today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch (e) { /* server cookie still guards */ }
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ carId: carId }),
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (body && typeof body.views === "number") {
          views[carId] = body.views;
          paintViews();
        }
      })
      .catch(function () { /* view simply not counted */ });
  }

  // ---- Detail modal ----
  var modal = document.getElementById("car-modal");
  var modalBody = document.getElementById("car-modal-body");
  var lastFocus = null;

  function showroomHtml(car) {
    return '<div class="showroom-card">' + dealerPill(car) +
      '<p class="showroom-area">' + PIN + "<span>" +
        esc(locationText({ location: car.dealerArea || car.location })) + "</span></p>" +
      (dealerKind(car) !== "own"
        ? '<p class="showroom-note">' + (enquiryPhone(car) !== WHATSAPP
            ? "Enquiry seedha dealer ko jayegi — WhatsApp/Call direct " +
              esc(car.dealerName || "dealer") + " ko lagega."
            : "Enquiries come to Rehmani Motors — we connect you with the dealer.") + "</p>"
        : '<p class="showroom-note">Visit us at BKC for inspection and a test drive.</p>') +
      "</div>";
  }
  function otherCarsHtml(car) {
    var others = allCars().filter(function (c) {
      return c.id !== car.id && carDealerKey(c) === carDealerKey(car);
    }).slice(0, 6);
    if (!others.length) return "";
    return '<div class="other-cars"><h4>More from ' +
      esc(car.dealerName || "Rehmani Motors") + '</h4><div class="other-cars-row">' +
      others.map(function (c) {
        var src = photoSrc(c) || (c.photos && c.photos[0]) || "";
        return '<button type="button" class="other-car" data-open-car="' + esc(c.id) + '">' +
          (src ? '<img src="' + src + '" alt="" loading="lazy">'
               : '<span class="other-car-ph">' + esc(initials(c.name)) + "</span>") +
          "<strong>" + esc(title(c)) + "</strong><span>" + formatPrice(c.price) +
          "</span></button>";
      }).join("") + "</div></div>";
  }

  function openCar(carId) {
    var car = allCars().find(function (c) { return c.id === carId; });
    if (!car || !modal) return;
    countView(carId);
    var highlights = (car.highlights || [])
      .map(function (h) { return "<li>" + esc(h) + "</li>"; })
      .join("");
    var specs = specsHtml(car);
    modalBody.innerHTML =
      '<div class="modal-photo" data-zoom-car="' + esc(car.id) + '">' + photoHtml(car, "") +
        (photoSrc(car) ? '<span class="zoom-hint">⤢ Tap photo to zoom</span>' : "") +
        '<span class="car-badge">Available</span>' + freshBadge(car) + verifiedBadge(car) +
        '<span class="car-views" data-views-for="' + esc(car.id) + '">' + viewLabel(car.id) + "</span>" +
      "</div>" +
      galleryHtml(car) +
      '<div class="modal-body">' +
        '<h3 class="car-name">' + esc(title(car)) + "</h3>" +
        '<p class="car-price">' + formatPrice(car.price) +
          (car.priceNote ? "<small>" + esc(car.priceNote) + "</small>" : "") + "</p>" +
        showroomHtml(car) + serviceBadge(car) +
        (specs ? '<div class="car-specs">' + specs + "</div>" : "") +
        (car.description ? '<p class="car-desc">' + esc(car.description) + "</p>" : "") +
        (highlights ? '<ul class="car-highlights">' + highlights + "</ul>" : "") +
        videoHtml(car) +
        locationHtml(car, car.isDealer
          ? (enquiryPhone(car) !== WHATSAPP
              ? " — WhatsApp/Call par enquiry seedha dealer ko jayegi."
              : " — enquire on WhatsApp and Rehmani Motors will connect you with the dealer.")
          : " — visit us for inspection and a test drive.") +
        emiHtml(car) +
        otherCarsHtml(car) +
        '<div class="car-actions modal-actions">' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(car) + '">WhatsApp Enquiry</a>' +
          '<a class="btn btn-call" href="'+callLink(car)+'">Call Now</a>' +
          favBtn(car, "modal-fav") +
          '<button type="button" class="share-btn modal-share" data-share-car="' +
            esc(car.id) + '" aria-label="Share ' + esc(title(car)) + '">' +
            SHARE_ICON + "</button>" +
        "</div>" +
      "</div>";
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    fillGallery(car);
    setupEmi(car);
    var closeBtn = modal.querySelector(".modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeCar() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // ---- Fullscreen photo viewer (lightbox) with zoom ----
  // Tap the main photo in the detail modal: complete picture on black,
  // pinch / double-tap / wheel / +/- buttons to zoom, drag to pan,
  // swipe or arrows to move through all photos of the car.
  var lb = null; // { el, img, imgs, index, car, scale, tx, ty, pointers, ... }

  function lbClamp() {
    if (!lb) return;
    var w = lb.img.offsetWidth, h = lb.img.offsetHeight;
    var maxX = Math.max(0, (w * lb.scale - window.innerWidth) / 2);
    var maxY = Math.max(0, (h * lb.scale - window.innerHeight) / 2);
    lb.tx = Math.max(-maxX, Math.min(maxX, lb.tx));
    lb.ty = Math.max(-maxY, Math.min(maxY, lb.ty));
    if (lb.scale <= 1) { lb.tx = 0; lb.ty = 0; }
  }

  function lbApply(animate) {
    if (!lb) return;
    lbClamp();
    lb.img.style.transition = animate ? "transform .22s ease" : "none";
    lb.img.style.transform =
      "translate(" + lb.tx + "px," + lb.ty + "px) scale(" + lb.scale + ")";
    lb.el.classList.toggle("lb-zoomed", lb.scale > 1.01);
  }

  function lbResetZoom(animate) {
    lb.scale = 1; lb.tx = 0; lb.ty = 0;
    lbApply(animate);
  }

  // Zoom to newScale keeping the screen point (px,py) fixed over the photo.
  function lbZoomAt(newScale, px, py, animate) {
    newScale = Math.max(1, Math.min(4, newScale));
    var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    var pX = px - cx, pY = py - cy;
    var ratio = newScale / lb.scale;
    lb.tx = pX - (pX - lb.tx) * ratio;
    lb.ty = pY - (pY - lb.ty) * ratio;
    lb.scale = newScale;
    lbApply(animate);
  }

  function lbSyncModal() {
    var main = modalBody.querySelector(".modal-photo img");
    if (main && lb.imgs[lb.index]) main.src = lb.imgs[lb.index];
    var strip = modalBody.querySelector(".modal-gallery");
    if (strip) {
      strip.querySelectorAll(".gallery-thumb").forEach(function (t, i) {
        t.classList.toggle("active", i === lb.index);
        if (i === lb.index && t.scrollIntoView) {
          t.scrollIntoView({ block: "nearest", inline: "center" });
        }
      });
    }
  }

  function lbShow(index) {
    lb.index = Math.max(0, Math.min(lb.imgs.length - 1, index));
    lb.img.src = lb.imgs[lb.index];
    lb.counter.textContent = (lb.index + 1) + " / " + lb.imgs.length;
    lb.prev.hidden = lb.index <= 0;
    lb.next.hidden = lb.index >= lb.imgs.length - 1;
    lbResetZoom(false);
    lbSyncModal();
  }

  function lbNav(dir) {
    var next = lb.index + dir;
    if (next < 0 || next >= lb.imgs.length) { lbApply(true); return; }
    lbShow(next);
  }

  function closeLightbox() {
    if (!lb) return;
    lbSyncModal();
    lb.el.remove();
    document.body.classList.remove("lightbox-open");
    var focusBack = lb.focusBack;
    lb = null;
    if (focusBack && focusBack.focus) focusBack.focus();
  }

  function openLightbox(car, imgs, index) {
    if (lb) closeLightbox();
    var el = document.createElement("div");
    el.className = "lightbox";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Photos of " + title(car));
    el.innerHTML =
      '<div class="lb-stage"><img class="lb-img" alt="' + esc(title(car)) + '" draggable="false"></div>' +
      '<div class="lb-top">' +
        '<span class="lb-caption">' + esc(title(car)) + "</span>" +
        '<span class="lb-counter"></span>' +
        '<button type="button" class="lb-btn lb-close" aria-label="Close photo viewer">✕</button>' +
      "</div>" +
      '<button type="button" class="lb-btn lb-prev" aria-label="Previous photo">‹</button>' +
      '<button type="button" class="lb-btn lb-next" aria-label="Next photo">›</button>' +
      '<div class="lb-zoomctl">' +
        '<button type="button" class="lb-btn lb-zoomout" aria-label="Zoom out">−</button>' +
        '<button type="button" class="lb-btn lb-zoomin" aria-label="Zoom in">+</button>' +
      "</div>" +
      '<p class="lb-hint">Pinch or double-tap to zoom • Swipe for more photos</p>';
    document.body.appendChild(el);
    document.body.classList.add("lightbox-open");

    lb = {
      el: el,
      stage: el.querySelector(".lb-stage"),
      img: el.querySelector(".lb-img"),
      counter: el.querySelector(".lb-counter"),
      prev: el.querySelector(".lb-prev"),
      next: el.querySelector(".lb-next"),
      car: car,
      imgs: imgs.slice(),
      index: index || 0,
      scale: 1, tx: 0, ty: 0,
      pointers: {},
      pinchDist: 0,
      drag: null,
      lastTap: 0,
      focusBack: document.activeElement,
    };
    lbShow(lb.index);
    el.querySelector(".lb-close").focus();

    el.querySelector(".lb-close").addEventListener("click", closeLightbox);
    lb.prev.addEventListener("click", function () { lbNav(-1); });
    lb.next.addEventListener("click", function () { lbNav(1); });
    el.querySelector(".lb-zoomin").addEventListener("click", function () {
      lbZoomAt(lb.scale * 1.5, window.innerWidth / 2, window.innerHeight / 2, true);
    });
    el.querySelector(".lb-zoomout").addEventListener("click", function () {
      lbZoomAt(lb.scale / 1.5, window.innerWidth / 2, window.innerHeight / 2, true);
    });

    var stage = lb.stage;
    stage.addEventListener("wheel", function (e) {
      e.preventDefault();
      lbZoomAt(lb.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY, false);
    }, { passive: false });

    stage.addEventListener("pointerdown", function (e) {
      stage.setPointerCapture(e.pointerId);
      lb.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var pts = Object.keys(lb.pointers);
      if (pts.length === 2) {
        var a = lb.pointers[pts[0]], b = lb.pointers[pts[1]];
        lb.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        lb.drag = null;
      } else if (pts.length === 1) {
        lb.drag = {
          startX: e.clientX, startY: e.clientY,
          tx: lb.tx, ty: lb.ty, moved: false,
          time: Date.now(), target: e.target,
        };
      }
    });

    stage.addEventListener("pointermove", function (e) {
      if (!lb.pointers[e.pointerId]) return;
      lb.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var pts = Object.keys(lb.pointers);
      if (pts.length === 2) {
        var a = lb.pointers[pts[0]], b = lb.pointers[pts[1]];
        var dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (lb.pinchDist > 0) {
          lbZoomAt(lb.scale * (dist / lb.pinchDist),
            (a.x + b.x) / 2, (a.y + b.y) / 2, false);
        }
        lb.pinchDist = dist;
        return;
      }
      if (!lb.drag) return;
      var dx = e.clientX - lb.drag.startX;
      var dy = e.clientY - lb.drag.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) lb.drag.moved = true;
      if (!lb.drag.moved) return;
      if (lb.scale > 1.01) {
        lb.tx = lb.drag.tx + dx;
        lb.ty = lb.drag.ty + dy;
        lbApply(false);
      } else {
        // Swipe feedback while not zoomed.
        lb.img.style.transition = "none";
        lb.img.style.transform = "translate(" + dx * 0.55 + "px,0) scale(1)";
      }
    });

    function pointerEnd(e) {
      var wasPinching = Object.keys(lb.pointers).length === 2;
      delete lb.pointers[e.pointerId];
      if (wasPinching) {
        lb.pinchDist = 0;
        lb.drag = null;
        if (lb.scale < 1.05) lbResetZoom(true);
        return;
      }
      if (!lb.drag) return;
      var drag = lb.drag;
      lb.drag = null;
      var dx = e.clientX - drag.startX;
      var dy = e.clientY - drag.startY;
      if (drag.moved) {
        if (lb.scale <= 1.01) {
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            lbNav(dx < 0 ? 1 : -1);
          } else {
            lbApply(true);
          }
        }
        return;
      }
      // A tap (no drag).
      if (Date.now() - drag.time > 400) return;
      var now = Date.now();
      if (now - lb.lastTap < 320) {
        lb.lastTap = 0;
        if (lb.scale > 1.01) lbResetZoom(true);
        else lbZoomAt(2.5, e.clientX, e.clientY, true);
        return;
      }
      lb.lastTap = now;
      // Single tap on the black backdrop (not the photo) closes,
      // after a short wait so a double-tap can still zoom.
      if (drag.target === stage && lb.scale <= 1.01) {
        var tapAt = now;
        setTimeout(function () {
          if (lb && lb.lastTap === tapAt) closeLightbox();
        }, 330);
      }
    }
    stage.addEventListener("pointerup", pointerEnd);
    stage.addEventListener("pointercancel", pointerEnd);

    // If the full gallery is still loading, add the rest when it arrives.
    if (!(car.isDealer && car.photos && car.photos.length) && !galleryLoaded[car.id]) {
      loadGallery(car, function (galleryImgs) {
        if (!lb || lb.car.id !== car.id) return;
        var hero = photoSrc(car);
        var all = (hero ? [hero] : []).concat(galleryImgs);
        if (all.length > lb.imgs.length) {
          lb.imgs = all;
          lbShow(lb.index);
        }
      });
    }
  }

  function openPhotoViewer(carId) {
    var car = allCars().find(function (c) { return c.id === carId; });
    if (!car) return;
    var strip = modalBody.querySelector(".modal-gallery");
    var main = modalBody.querySelector(".modal-photo img");
    if (!main) return;
    var imgs, index = 0;
    if (strip && strip._imgs && strip._imgs.length) {
      imgs = strip._imgs;
      var active = strip.querySelector(".gallery-thumb.active");
      if (active) index = Number(active.getAttribute("data-gallery-src")) || 0;
    } else {
      imgs = [main.src];
    }
    openLightbox(car, imgs, index);
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest(".emi-calc")) return;
    var thumb = e.target.closest("[data-gallery-src]");
    if (thumb) {
      var strip = thumb.closest(".modal-gallery");
      var main = modalBody.querySelector(".modal-photo img");
      if (strip && strip._imgs && main) {
        main.src = strip._imgs[Number(thumb.getAttribute("data-gallery-src"))];
        strip.querySelectorAll(".gallery-thumb").forEach(function (t) {
          t.classList.toggle("active", t === thumb);
        });
      }
      return;
    }
    var zoomPhoto = e.target.closest("[data-zoom-car]");
    if (zoomPhoto && e.target.closest(".modal-photo img, .zoom-hint")) {
      openPhotoViewer(zoomPhoto.getAttribute("data-zoom-car"));
      return;
    }
    var prevBtn = e.target.closest("[data-card-prev]");
    if (prevBtn) { flipCardPhoto(prevBtn.getAttribute("data-card-prev"), -1, prevBtn); return; }
    var nextBtn = e.target.closest("[data-card-next]");
    if (nextBtn) { flipCardPhoto(nextBtn.getAttribute("data-card-next"), 1, nextBtn); return; }
    var fav = e.target.closest("[data-fav-car]");
    if (fav) {
      var favId = fav.getAttribute("data-fav-car");
      if (typeof window.RM_toggleFav === "function") window.RM_toggleFav(favId, fav);
      else location.href = "login.html";
      return;
    }
    var share = e.target.closest("[data-share-car]");
    if (share) { shareCar(share.getAttribute("data-share-car")); return; }
    var dealerView = e.target.closest("[data-dealer-view]");
    if (dealerView) {
      var key = dealerView.getAttribute("data-dealer-view");
      if (F.dealerKey === key && !dealerView.hasAttribute("data-dealer-force")) {
        F.dealerKey = ""; F.dealerName = "";
      }
      else {
        F.dealerKey = key;
        F.dealerName = dealerView.getAttribute("data-dealer-name") || "";
      }
      render(); renderDealer(); renderDirectory();
      var target = document.getElementById(
        dealerView.getAttribute("data-dealer-own") === "1" ? "cars" : "dealer-car-grid");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var opener = e.target.closest("[data-open-car]");
    if (opener) { openCar(opener.getAttribute("data-open-car")); return; }
    // Whole card opens details (except links/buttons: WhatsApp, arrows,
    // heart, share, View — those handle themselves above).
    var card = e.target.closest(".car-card[data-car-id]");
    if (card && !e.target.closest("a,button")) {
      openCar(card.getAttribute("data-car-id")); return;
    }
    if (e.target.closest("[data-close-modal]")) closeCar();
  });
  document.addEventListener("keydown", function (e) {
    if (lb) {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowRight") lbNav(1);
      else if (e.key === "ArrowLeft") lbNav(-1);
      else if (e.key === "+" || e.key === "=") {
        lbZoomAt(lb.scale * 1.5, window.innerWidth / 2, window.innerHeight / 2, true);
      } else if (e.key === "-") {
        lbZoomAt(lb.scale / 1.5, window.innerWidth / 2, window.innerHeight / 2, true);
      }
      return;
    }
    if (e.key === "Escape") closeCar();
  });

  // ---- Scroll reveal ----
  var revealObserver = null;
  function observeReveals() {
    var els = document.querySelectorAll(".reveal:not(.revealed)");
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("revealed"); });
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08 });
    }
    els.forEach(function (el) { revealObserver.observe(el); });
  }

  // ---- Search bar (text + voice) ----
  function applySearch(value, scroll) {
    searchQuery = String(value || "").trim();
    if (searchClear) searchClear.hidden = !searchQuery;
    render();
    renderDealer();
    if (scroll && searchQuery) {
      var gridEl = document.getElementById("car-grid");
      if (gridEl) gridEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      applySearch(searchInput.value, false);
    });
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); applySearch(searchInput.value, true); }
    });
  }
  if (searchClear) {
    searchClear.addEventListener("click", function () {
      if (searchInput) searchInput.value = "";
      if (voiceStatus) voiceStatus.textContent = "";
      applySearch("", false);
      if (searchInput) searchInput.focus();
    });
  }

  // No language toggle: hi-IN recognition understands Hindi, Hinglish and
  // English car terms, and the matcher handles Devanagari + Roman script,
  // so customers just speak in whichever language they like.
  var voiceLang = "hi-IN";

  var lowBudgetChip = document.getElementById("chip-low-budget");
  if (lowBudgetChip) {
    lowBudgetChip.addEventListener("click", function () {
      if (searchInput) searchInput.value = "Low budget car";
      applySearch("low budget car", true);
    });
  }

  var recognition = null;
  var listening = false;
  var voiceWave = document.getElementById("voice-wave");
  var waveStream = null, waveCtx = null, waveRaf = null;
  function beep(freqA, freqB) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = beep.ctx || (beep.ctx = new AC());
      if (ctx.state === "suspended") ctx.resume();
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freqA, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freqB, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.22);
    } catch (err) { /* sound is a nicety, never block voice search */ }
  }
  function startWave() {
    if (!voiceWave) return;
    voiceWave.hidden = false;
    voiceWave.classList.add("css-wave");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (!listening) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      waveStream = stream;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      waveCtx = new AC();
      var analyser = waveCtx.createAnalyser();
      analyser.fftSize = 64;
      waveCtx.createMediaStreamSource(stream).connect(analyser);
      var data = new Uint8Array(analyser.frequencyBinCount);
      var bars = voiceWave.querySelectorAll("span");
      voiceWave.classList.remove("css-wave");
      (function draw() {
        if (!listening) return;
        analyser.getByteFrequencyData(data);
        bars.forEach(function (bar, i) {
          var v = data[2 + i * 3] / 255;
          bar.style.transform = "scaleY(" + (0.25 + v * 1.6) + ")";
        });
        waveRaf = requestAnimationFrame(draw);
      })();
    }).catch(function () { /* keep CSS wave animation */ });
  }
  function stopWave() {
    if (waveRaf) cancelAnimationFrame(waveRaf);
    waveRaf = null;
    if (waveStream) waveStream.getTracks().forEach(function (t) { t.stop(); });
    waveStream = null;
    if (waveCtx) { try { waveCtx.close(); } catch (err) {} waveCtx = null; }
    if (voiceWave) {
      voiceWave.hidden = true;
      voiceWave.querySelectorAll("span").forEach(function (b) { b.style.transform = ""; });
    }
  }
  function setListening(on) {
    if (on === listening) return;
    listening = on;
    var voiceFab = document.getElementById("voice-fab");
    if (voiceFab) voiceFab.classList.toggle("listening", on);
    if (voiceBtn) {
      voiceBtn.classList.toggle("listening", on);
      voiceBtn.setAttribute("aria-label", on ? "Stop listening" : "Search by speaking");
    }
    if (on) { beep(880, 1320); startWave(); }
    else { beep(660, 440); stopWave(); }
  }
  function voiceMsg(text) {
    if (voiceStatus) voiceStatus.textContent = text;
  }
  if (voiceBtn) {
    voiceBtn.addEventListener("click", function () {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        voiceMsg("Voice search is not supported in this browser — please type. " +
          "(Is browser me voice search nahi hai, type karke search karein.)");
        if (searchInput) searchInput.focus();
        return;
      }
      if (listening && recognition) { recognition.stop(); return; }
      recognition = new SR();
      recognition.lang = voiceLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onstart = function () {
        setListening(true);
        voiceMsg("Sun raha hu… Hindi ya English me boliye, jaise: 2016 i20 petrol manual");
      };
      recognition.onresult = function (e) {
        var transcript = "";
        for (var i = 0; i < e.results.length; i++) {
          transcript += e.results[i][0].transcript;
        }
        transcript = transcript.trim();
        if (searchInput) searchInput.value = transcript;
        applySearch(transcript, false);
        if (e.results[e.results.length - 1].isFinal) {
          voiceMsg("");
          applySearch(transcript, true);
        }
      };
      recognition.onerror = function (e) {
        setListening(false);
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          voiceMsg("Mic permission band hai — browser me mic allow karein, ya type karke search karein.");
        } else if (e.error === "no-speech") {
          voiceMsg("Kuch suna nahi — mic dabakar phir se boliye.");
        } else if (e.error !== "aborted") {
          voiceMsg("Voice search me dikkat aayi — type karke search karein.");
        }
      };
      recognition.onend = function () { setListening(false); };
      try { recognition.start(); } catch (err) { setListening(false); }
    });
  }

  // Budget/Fuel/Sort filters appear only after tapping the search bar.
  var carFilters = document.getElementById("car-filters");
  var searchWrap = document.querySelector(".search-wrap");
  function showFilters() { if (carFilters) carFilters.hidden = false; }
  if (searchWrap) searchWrap.addEventListener("click", showFilters);
  if (searchInput) searchInput.addEventListener("focus", showFilters);
  document.addEventListener("click", function (e) {
    if (!carFilters || carFilters.hidden) return;
    if (e.target.closest(".search-wrap") || e.target.closest("#car-filters")) return;
    carFilters.hidden = true;
  });

  var voiceFabBtn = document.getElementById("voice-fab");
  if (voiceFabBtn && voiceBtn) {
    voiceFabBtn.addEventListener("click", function () {
      var wrap = document.querySelector(".search-wrap");
      if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "center" });
      voiceBtn.click();
    });
  }

  var statCars = document.getElementById("stat-cars");
  if (statCars) statCars.textContent = allCars().length;

  buildFilterOptions();
  setupFilters();
  ["lang-select", "lang-select-m"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("change", function () { applyLang(el.value, true); });
  });
  // auth.js provides approved dealer listings + favourites asynchronously.
  window.addEventListener("rm-listings", function () {
    dealerCache = null;
    buildFilterOptions();
    render(); renderDealer(); renderDirectory();
  });
  window.addEventListener("rm-favs", paintFavs);
  applyLang(currentLang, false);
  loadInventory();
  render();
  renderDealer();
  renderDirectory();
  setupDealerMap();
  renderDrives();
  var deepCar = new URLSearchParams(location.search).get("car");
  if (deepCar) openCar(deepCar);
  loadViews();
  observeReveals();

  // Highlight the bottom tab for the section in view.
  var tabs = document.querySelectorAll(".tabbar a[data-tab]");
  var sections = ["cars", "buy", "sell"].map(function (id) { return document.getElementById(id); });
  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          tabs.forEach(function (t) {
            t.classList.toggle("active", t.getAttribute("data-tab") === entry.target.id);
          });
        }
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    sections.forEach(function (s) { if (s) observer.observe(s); });
  }
})();

// ---- PWA: service worker + install prompt ----
(function () {
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").then(function (reg) {
        reg.update();
        reg.addEventListener("updatefound", function () {
          var nw = reg.installing;
          if (nw) nw.addEventListener("statechange", function () {
            if (nw.state === "activated" && navigator.serviceWorker.controller) location.reload();
          });
        });
      }).catch(function () {});
    });
  }
  var banner = document.getElementById("install-banner");
  if (!banner) return;
  var installBtn = document.getElementById("install-btn");
  var closeBtn = document.getElementById("install-close");
  var hint = document.getElementById("install-hint");
  var standalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  if (standalone) return;
  var KEY = "rm-install-dismissed";
  try {
    var dismissed = Number(localStorage.getItem(KEY) || 0);
    if (dismissed && Date.now() - dismissed < 7 * 24 * 60 * 60 * 1000) return;
  } catch (err) {}
  function dismiss() {
    banner.hidden = true;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (err) {}
  }
  if (closeBtn) closeBtn.addEventListener("click", dismiss);
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    banner.hidden = false;
  });
  if (installBtn) installBtn.addEventListener("click", function () {
    if (!deferred) { dismiss(); return; }
    deferred.prompt();
    deferred.userChoice.then(function (choice) {
      deferred = null;
      if (choice && choice.outcome === "accepted") banner.hidden = true;
      else dismiss();
    });
  });
  window.addEventListener("appinstalled", function () { banner.hidden = true; });
  // iOS Safari: no beforeinstallprompt — show Add to Home Screen hint.
  var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  var isSafari = /safari/i.test(navigator.userAgent) &&
    !/crios|fxios|edgios/i.test(navigator.userAgent);
  if (isIos && isSafari) {
    if (hint) hint.textContent = "Share dabayein → “Add to Home Screen” — app ban jayegi";
    if (installBtn) installBtn.hidden = true;
    setTimeout(function () { banner.hidden = false; }, 2500);
  }
})();
