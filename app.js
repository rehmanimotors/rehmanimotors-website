// Rehmani Motors website — renders cars from cars.js, handles filters and tab highlighting.
(function () {
  var WHATSAPP = "919833464845";
  var grid = document.getElementById("car-grid");
  var countEl = document.getElementById("result-count");
  var emptyEl = document.getElementById("empty-note");
  var budgetSel = document.getElementById("filter-budget");
  var fuelSel = document.getElementById("filter-fuel");
  var sortSel = document.getElementById("filter-sort");

  function formatPrice(n) {
    return "₹" + n.toLocaleString("en-IN");
  }

  function photoSrc(car) {
    if (!car.photo) return "";
    if (/^https?:\/\//.test(car.photo)) return car.photo;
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

  function carCard(car) {
    var src = photoSrc(car);
    var title = (car.year ? car.year + " " : "") + car.name;
    var photo = src
      ? '<img src="' + src + '" alt="' + esc(title) + ' for sale at Rehmani Motors, BKC Mumbai" loading="lazy">'
      : '<div class="car-placeholder"><span class="ph-mark">' + esc(initials(car.name)) + '</span>' +
        '<span class="ph-name">' + esc(title) + '</span>' +
        '<span class="ph-note">Photos on WhatsApp</span></div>';

    var specs = [car.fuel, car.transmission, car.km, car.owner, car.color]
      .filter(Boolean)
      .map(function (s) { return "<span>" + esc(s) + "</span>"; })
      .join("");

    var highlights = (car.highlights || [])
      .map(function (h) { return "<li>" + esc(h) + "</li>"; })
      .join("");

    var waText = encodeURIComponent(
      "Hello Rehmani Motors, I am interested in the " + title +
      " (" + formatPrice(car.price) + "). Please share more details."
    );

    return '<article class="car-card">' +
      '<div class="car-photo">' + photo +
        '<span class="car-badge">Available</span></div>' +
      '<div class="car-body">' +
        '<h3 class="car-name">' + esc(title) + "</h3>" +
        '<p class="car-price">' + formatPrice(car.price) +
          (car.priceNote ? "<small>" + esc(car.priceNote) + "</small>" : "") + "</p>" +
        (specs ? '<div class="car-specs">' + specs + "</div>" : "") +
        (highlights ? '<ul class="car-highlights">' + highlights + "</ul>" : "") +
        '<p class="car-location">📍 ' + esc(car.location) + "</p>" +
        '<div class="car-actions">' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="https://wa.me/' + WHATSAPP + "?text=" + waText + '">WhatsApp Enquiry</a>' +
          '<a class="btn btn-call" href="tel:+919833464845">Call Now</a>' +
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

    grid.innerHTML = cars.map(carCard).join("");
    emptyEl.hidden = cars.length > 0;
    countEl.textContent = cars.length === (window.CARS || []).length
      ? "Showing all " + cars.length + " available cars"
      : "Showing " + cars.length + " of " + (window.CARS || []).length + " cars";
  }

  [budgetSel, fuelSel, sortSel].forEach(function (sel) {
    sel.addEventListener("change", render);
  });

  var statCars = document.getElementById("stat-cars");
  if (statCars) statCars.textContent = (window.CARS || []).length;

  render();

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
