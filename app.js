// Rehmani Motors website — renders cars, filters, detail modal and real view counts.
// View rule: a view is counted when a visitor taps a car card/photo to open
// that car's detail view (once per visitor per car per day, enforced by the
// /api/views function cookie + a localStorage guard here).
(function () {
  var WHATSAPP = "919833464845";
  var grid = document.getElementById("car-grid");
  var countEl = document.getElementById("result-count");
  var emptyEl = document.getElementById("empty-note");
  var budgetSel = document.getElementById("filter-budget");
  var fuelSel = document.getElementById("filter-fuel");
  var sortSel = document.getElementById("filter-sort");
  var views = {}; // carId -> real stored count from /api/views

  var EYE =
    '<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';

  function formatPrice(n) {
    return "₹" + n.toLocaleString("en-IN");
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
      name: [d.title, d.variant].filter(Boolean).join(" "),
      year: d.year || "",
      price: d.priceRupees,
      priceNote: "",
      fuel: d.fuel || "",
      transmission: d.transmission || "",
      km: d.km ? Number(d.km).toLocaleString("en-IN") + " km" : "",
      owner: owner,
      color: "",
      location: d.location || d.dealerArea || "",
      photo: d.photo || "",
      highlights: [],
      description: d.description || "",
      dealerName: d.dealerName || "",
      dealerArea: d.dealerArea || "",
      serviceHistory: d.serviceHistory || "",
      verified: d.verified === true,
      videoUrl: d.videoUrl || "",
      isDealer: true,
    };
  }

  function dealerCars() {
    return (window.DEALER_CARS || [])
      .filter(function (d) { return d && d.id && d.status !== "sold"; })
      .map(dealerCar);
  }

  function allCars() {
    return (window.CARS || []).concat(dealerCars());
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

  function locationHtml(car, suffix) {
    return '<p class="car-location">' + PIN + "<span>" + esc(car.location) +
      (suffix || "") + "</span></p>";
  }

  function playBadge(car) {
    return car.videoUrl ? '<span class="play-badge" aria-label="Watch on Drives">▶ Drives</span>' : "";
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
    var drive = (window.DRIVES || []).find(function (d) { return d.carId === car.id; });
    var href = drive ? "drives.html#" + drive.id : url;
    var attrs = drive ? "" : ' target="_blank" rel="noopener"';
    return '<a class="btn btn-gold btn-wide video-link"' + attrs + ' href="' +
      esc(href) + '">▶ Watch on Drives</a>';
  }

  function dealerLine(car) {
    if (!car.isDealer) return "";
    return '<p class="dealer-line">' + esc(car.dealerName) +
      (car.dealerArea ? " <span>• " + esc(car.dealerArea) + "</span>" : "") + "</p>";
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
    if (car.isDealer) return "";
    return '<div class="modal-gallery" data-gallery-for="' + esc(car.id) + '">' +
      '<span class="gallery-loading">Loading more photos…</span></div>';
  }

  function fillGallery(car) {
    if (car.isDealer) return;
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
    return [car.fuel, car.transmission, car.km, car.owner, car.color]
      .filter(Boolean)
      .map(function (s) { return "<span>" + esc(s) + "</span>"; })
      .join("");
  }

  function waLink(car) {
    var text = encodeURIComponent(
      "Hello Rehmani Motors, I am interested in the " + title(car) +
      " (" + formatPrice(car.price) + ")" +
      (car.isDealer && car.dealerName ? " listed by " + car.dealerName : "") +
      ". Please share more details."
    );
    return "https://wa.me/" + WHATSAPP + "?text=" + text;
  }

  function carCard(car) {
    var highlights = (car.highlights || [])
      .map(function (h) { return "<li>" + esc(h) + "</li>"; })
      .join("");
    var specs = specsHtml(car);

    return '<article class="car-card reveal" data-car-id="' + esc(car.id) + '">' +
      '<button type="button" class="car-photo" data-open-car="' + esc(car.id) +
        '" aria-label="View details of ' + esc(title(car)) + '">' +
        photoHtml(car, "") +
        '<span class="car-badge">Available</span>' + verifiedBadge(car) + playBadge(car) +
        '<span class="car-views" data-views-for="' + esc(car.id) + '">' + viewLabel(car.id) + "</span>" +
      "</button>" +
      '<div class="car-body">' +
        '<h3 class="car-name"><button type="button" class="car-name-btn" data-open-car="' +
          esc(car.id) + '">' + esc(title(car)) + "</button></h3>" +
        '<p class="car-price">' + formatPrice(car.price) +
          (car.priceNote ? "<small>" + esc(car.priceNote) + "</small>" : "") + "</p>" +
        dealerLine(car) + serviceBadge(car) +
        (specs ? '<div class="car-specs">' + specs + "</div>" : "") +
        (car.description ? '<p class="car-desc">' + esc(car.description) + "</p>" : "") +
        (highlights ? '<ul class="car-highlights">' + highlights + "</ul>" : "") +
        locationHtml(car) +
        '<div class="car-actions">' +
          '<button type="button" class="btn btn-gold" data-open-car="' + esc(car.id) + '">View Details</button>' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(car) + '">WhatsApp</a>' +
        "</div>" +
      "</div></article>";
  }

  function inBudget(car, budget) {
    var p = car.price;
    switch (budget) {
      case "under3": return p < 300000;
      case "3to5": return p >= 300000 && p <= 500000;
      case "5to8": return p > 500000 && p <= 800000;
      case "8to12": return p > 800000 && p <= 1200000;
      case "above12": return p > 1200000;
      default: return true;
    }
  }

  function render() {
    var cars = (window.CARS || []).filter(function (car) {
      var fuelOk = fuelSel.value === "all" ||
        (car.fuel && car.fuel.toLowerCase().indexOf(fuelSel.value.toLowerCase()) !== -1);
      return inBudget(car, budgetSel.value) && fuelOk;
    });

    if (sortSel.value === "low") cars.sort(function (a, b) { return a.price - b.price; });
    if (sortSel.value === "high") cars.sort(function (a, b) { return b.price - a.price; });
    if (sortSel.value === "views") {
      cars.sort(function (a, b) { return (views[b.id] || 0) - (views[a.id] || 0); });
    }

    grid.innerHTML = cars.map(carCard).join("");
    emptyEl.hidden = cars.length > 0;
    countEl.textContent = cars.length === (window.CARS || []).length
      ? "Showing all " + cars.length + " available cars"
      : "Showing " + cars.length + " of " + (window.CARS || []).length + " cars";
    observeReveals();
  }

  function renderDealer() {
    var dealerGrid = document.getElementById("dealer-car-grid");
    var dealerEmpty = document.getElementById("dealer-empty");
    if (!dealerGrid) return;
    var cars = dealerCars();
    dealerGrid.innerHTML = cars.map(carCard).join("");
    if (dealerEmpty) dealerEmpty.hidden = cars.length > 0;
    observeReveals();
  }

  function renderDrives() {
    var row = document.getElementById("video-row");
    var empty = document.getElementById("video-empty");
    if (!row) return;
    var drives = (window.DRIVES || []).filter(function (d) { return d && d.videoUrl && !d.sold; });
    row.innerHTML = drives.map(function (d) {
      var car = allCars().find(function (c) { return c.id === d.carId; });
      var posterCar = car || { name: d.title, year: "", photo: d.poster || "" };
      return '<a class="video-card reveal" href="drives.html#' + esc(d.id) +
        '" aria-label="Watch ' + esc(d.title) + ' on Drives">' +
        '<span class="video-thumb">' + photoHtml(posterCar, "") +
          '<span class="video-play">▶</span>' +
          '<span class="car-views" data-views-for="' + esc(d.id) + '">' + viewLabel(d.id) + "</span>" +
        "</span>" +
        '<span class="video-meta"><strong>' + esc(d.title) + "</strong>" +
        "<span>" + esc(d.priceLabel || "") + " • " + esc(d.location || "") + "</span></span>" +
        "</a>";
    }).join("");
    if (empty) empty.hidden = drives.length > 0;
    observeReveals();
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
          if (sortSel.value === "views") render();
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

  function openCar(carId) {
    var car = allCars().find(function (c) { return c.id === carId; });
    if (!car || !modal) return;
    countView(carId);
    var highlights = (car.highlights || [])
      .map(function (h) { return "<li>" + esc(h) + "</li>"; })
      .join("");
    var specs = specsHtml(car);
    modalBody.innerHTML =
      '<div class="modal-photo">' + photoHtml(car, "") +
        '<span class="car-badge">Available</span>' + verifiedBadge(car) +
        '<span class="car-views" data-views-for="' + esc(car.id) + '">' + viewLabel(car.id) + "</span>" +
      "</div>" +
      galleryHtml(car) +
      '<div class="modal-body">' +
        '<h3 class="car-name">' + esc(title(car)) + "</h3>" +
        '<p class="car-price">' + formatPrice(car.price) +
          (car.priceNote ? "<small>" + esc(car.priceNote) + "</small>" : "") + "</p>" +
        dealerLine(car) + serviceBadge(car) +
        (specs ? '<div class="car-specs">' + specs + "</div>" : "") +
        (car.description ? '<p class="car-desc">' + esc(car.description) + "</p>" : "") +
        (highlights ? '<ul class="car-highlights">' + highlights + "</ul>" : "") +
        videoHtml(car) +
        locationHtml(car, car.isDealer
          ? " — enquire on WhatsApp and Rehmani Motors will connect you with the dealer."
          : " — visit us for inspection and a test drive.") +
        '<div class="car-actions">' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(car) + '">WhatsApp Enquiry</a>' +
          '<a class="btn btn-call" href="tel:+919833464845">Call Now</a>' +
        "</div>" +
      "</div>";
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    fillGallery(car);
    var closeBtn = modal.querySelector(".modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeCar() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener("click", function (e) {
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
    var opener = e.target.closest("[data-open-car]");
    if (opener) { openCar(opener.getAttribute("data-open-car")); return; }
    if (e.target.closest("[data-close-modal]")) closeCar();
  });
  document.addEventListener("keydown", function (e) {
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

  [budgetSel, fuelSel, sortSel].forEach(function (sel) {
    sel.addEventListener("change", render);
  });

  var statCars = document.getElementById("stat-cars");
  if (statCars) statCars.textContent = (window.CARS || []).length;

  render();
  renderDealer();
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
