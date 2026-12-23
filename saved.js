// Saved Cars page — customer's full saved collection.
// Logged-in: favourites from D1 via auth.js. Guest: localStorage saves,
// merged into the account on login (see auth.js).
(function () {
  var WHATSAPP = "919833464845";
  function normPhone(v){var d=String(v||"").replace(/\D/g,"");
    if(d.length===12&&d.indexOf("91")===0)d=d.slice(2);
    if(d.length===11&&d.charAt(0)==="0")d=d.slice(1);
    return /^[6-9]\d{9}$/.test(d)?"91"+d:"";}
  function enquiryPhone(car){
    if(car&&car.dealerType&&car.dealerType!=="own"){
      var p=normPhone(car.dealerPhone); if(p)return p;}
    return WHATSAPP;}

  var grid = document.getElementById("saved-grid");
  var empty = document.getElementById("saved-empty");
  var total = document.getElementById("saved-total");
  var guest = document.getElementById("saved-guest");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function allCars() {
    var dealer = (window.RM_DEALER_LISTINGS || []).map(function (d) {
      return {
        id: d.id, name: d.title || d.name, year: d.year, price: d.price,
        fuel: d.fuel, transmission: d.transmission, km: d.km, owner: d.owner,
        location: d.location, photo: d.photo || (d.photos && d.photos[0]),
        dealerName: d.dealerName, dealerType: d.dealerType || "dealer", dealerPhone: d.dealerPhone || ""
      };
    });
    return (window.CARS || []).concat(window.DEALER_CARS || [], dealer);
  }
  function photoSrc(car) {
    if (!car.photo) return "";
    if (/^(https?:\/\/|data:image\/)/.test(car.photo)) return car.photo;
    return (window.CAR_PHOTOS && window.CAR_PHOTOS[car.photo]) || "";
  }
  function price(n) { return n ? "₹" + Number(n).toLocaleString("en-IN") : "Ask price"; }
  function kind(car) {
    return car.dealerType === "verified" ? "✓ Verified Dealer"
      : car.dealerType === "dealer" ? "Dealer" : "Our Cars";
  }

  function card(car) {
    var img = photoSrc(car);
    var specs = [car.year, car.fuel, car.transmission, car.km, car.owner].filter(Boolean);
    var phone = enquiryPhone(car), direct = phone !== WHATSAPP;
    var wa = "https://wa.me/" + phone + "?text=" + encodeURIComponent(direct
      ? "Hello " + (car.dealerName || "Sir") + ", I saved the " + car.name +
        " (" + price(car.price) + ") listed by " + (car.dealerName || "you") +
        " via Rehmani Motors website. Please share more details."
      : "Hello Rehmani Motors, I saved the " + car.name + " (" + price(car.price) +
        "). Please share more details.");
    return '<article class="car-card saved-card">' +
      '<a class="car-photo saved-photo" href="index.html?car=' + encodeURIComponent(car.id) + '">' +
        (img ? '<img src="' + img + '" alt="' + esc(car.name) + '" loading="lazy">' : "") +
        '<span class="car-badge">Saved ♥</span></a>' +
      '<div class="car-body">' +
        '<h3 class="car-name">' + esc((car.year ? car.year + " " : "") + car.name) + '</h3>' +
        '<p class="car-price">' + price(car.price) + '</p>' +
        (specs.length ? '<div class="car-specs">' + specs.map(function (s) {
          return "<span>" + esc(s) + "</span>"; }).join("") + "</div>" : "") +
        '<p class="car-location"><span>' + esc(car.location || "BKC, Mumbai") + "</span></p>" +
        '<p class="dealer-pill"><span>' + esc(car.dealerName || "Rehmani Motors") + '</span>' +
          '<span class="dealer-kind">' + esc(kind(car)) + "</span></p>" +
        '<div class="saved-actions">' +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + wa + '">WhatsApp</a>' +
          '<a class="btn btn-gold" href="index.html?car=' + encodeURIComponent(car.id) + '">View →</a>' +
          '<button type="button" class="btn saved-remove" data-remove-saved="' + esc(car.id) + '">Remove</button>' +
        "</div></div></article>";
  }

  function render() {
    var favs = window.RM_FAVS || [];
    var cars = allCars();
    var saved = favs.map(function (id) {
      return cars.filter(function (c) { return c.id === id; })[0];
    }).filter(Boolean);
    total.textContent = saved.length ? "(" + saved.length + ")" : "";
    guest.hidden = !!window.RM_USER;
    empty.hidden = saved.length > 0;
    grid.innerHTML = saved.map(card).join("");
  }

  grid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-remove-saved]");
    if (!btn) return;
    if (window.RM_toggleFav) window.RM_toggleFav(btn.getAttribute("data-remove-saved"), btn);
  });
  window.addEventListener("rm-favs", render);
  window.addEventListener("rm-auth", render);
  window.addEventListener("rm-listings", render);
  render();
})();
