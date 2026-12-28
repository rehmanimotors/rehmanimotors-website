// Drives — Rehmani Motors' own full-screen vertical car-video feed
// (rehmanimotors.com/drives). Original name/format: one video fills the
// screen, swipe/scroll for the next, compact description overlay and a
// right-side action rail. Only videos of currently available cars.
// YouTube embeds play muted on the active item (tap speaker to unmute,
// tap video to pause/play); Instagram links open externally; .mp4 inline.
// View counts are real stored counts from /api/views, never faked.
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

  var feed = document.getElementById("drives-feed");
  var emptyEl = document.getElementById("drives-empty");
  var dotsEl = document.getElementById("drives-dots");
  var countEl = document.getElementById("drives-count");
  var muteBtn = document.getElementById("drives-mute");
  var views = {};
  var commentCounts = {};
  var muted = true;
  var activeIdx = -1;
  var sheetOpen = false;
  var sheetDrive = null;

  // ---- Language (EN / Hindi / Marathi), shared choice with homepage ----
  var I18N = {
    en: { comments: "Comments", comment: "Comment", askFirst: "Be the first to ask about this car.",
      askPh: "Ask about this car… price, loan, test drive", yourName: "Your name (optional)",
      post: "Post", posting: "Posting…", loading: "Loading comments…",
      loadError: "Comments could not load. Please try again.",
      tapDetails: "Tap for details", details: "Car details", viewFull: "View Full Car",
      call: "Call", whatsapp: "WhatsApp", ourPrice: "Our Price", emiFrom: "EMI from",
      perMonth: "/month", owner: "Owner", fuel: "Fuel", transmission: "Transmission",
      km: "Km driven", seats: "Seats", bodyType: "Body type", location: "Location",
      fullHistory: "Full service history", partialHistory: "Partial service history",
      noHistory: "No service history", askHistory: "Service history: ask us",
      verifiedDealer: "✓ Verified Dealer", dealer: "Dealer", ownBadge: "Our Cars",
      justNow: "just now", minAgo: "m ago", hrAgo: "h ago", dayAgo: "d ago", close: "Close" },
    hi: { comments: "कमेंट", comment: "कमेंट", askFirst: "इस कार के बारे में पहला सवाल आप पूछो।",
      askPh: "इस कार के बारे में पूछो… कीमत, लोन, टेस्ट ड्राइव", yourName: "आपका नाम (वैकल्पिक)",
      post: "पोस्ट करें", posting: "पोस्ट हो रहा है…", loading: "कमेंट लोड हो रहे हैं…",
      loadError: "कमेंट लोड नहीं हुए। फिर कोशिश करें।",
      tapDetails: "जानकारी के लिए टैप करें", details: "कार की जानकारी", viewFull: "पूरी कार देखें",
      call: "कॉल", whatsapp: "WhatsApp", ourPrice: "हमारी कीमत", emiFrom: "EMI शुरू",
      perMonth: "/महीना", owner: "ओनर", fuel: "ईंधन", transmission: "गियर",
      km: "किमी चली", seats: "सीट", bodyType: "बॉडी टाइप", location: "स्थान",
      fullHistory: "पूरी सर्विस हिस्ट्री", partialHistory: "आंशिक सर्विस हिस्ट्री",
      noHistory: "सर्विस हिस्ट्री नहीं", askHistory: "सर्विस हिस्ट्री: हमसे पूछें",
      verifiedDealer: "✓ सत्यापित डीलर", dealer: "डीलर", ownBadge: "हमारी कारें",
      justNow: "अभी", minAgo: "मि पहले", hrAgo: "घं पहले", dayAgo: "दि पहले", close: "बंद करें" },
    mr: { comments: "कमेंट", comment: "कमेंट", askFirst: "या गाडीबद्दल पहिला प्रश्न तुम्ही विचारा.",
      askPh: "या गाडीबद्दल विचारा… किंमत, लोन, टेस्ट ड्राइव्ह", yourName: "तुमचं नाव (ऐच्छिक)",
      post: "पोस्ट करा", posting: "पोस्ट होत आहे…", loading: "कमेंट लोड होत आहेत…",
      loadError: "कमेंट लोड झाले नाहीत. पुन्हा प्रयत्न करा.",
      tapDetails: "माहितीसाठी टॅप करा", details: "गाडीची माहिती", viewFull: "संपूर्ण गाडी पहा",
      call: "कॉल", whatsapp: "WhatsApp", ourPrice: "आमची किंमत", emiFrom: "EMI सुरू",
      perMonth: "/महिना", owner: "ओनर", fuel: "इंधन", transmission: "गिअर",
      km: "किमी चालली", seats: "सीट", bodyType: "बॉडी प्रकार", location: "ठिकाण",
      fullHistory: "संपूर्ण सर्व्हिस हिस्ट्री", partialHistory: "अंशतः सर्व्हिस हिस्ट्री",
      noHistory: "सर्व्हिस हिस्ट्री नाही", askHistory: "सर्व्हिस हिस्ट्री: आम्हाला विचारा",
      verifiedDealer: "✓ सत्यापित डीलर", dealer: "डीलर", ownBadge: "आमच्या गाड्या",
      justNow: "आत्ताच", minAgo: "मि आधी", hrAgo: "ता आधी", dayAgo: "दि आधी", close: "बंद करा" }
  };
  var currentLang = "en";
  try { currentLang = localStorage.getItem("rm-lang") || "en"; } catch (e) {}
  if (!I18N[currentLang]) currentLang = "en";
  function t(key) {
    return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
  }

  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
  var WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.2Z"/></svg>';
  var CALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.5 2.9.7a2 2 0 0 1 1.6 1.9Z"/></svg>';
  var SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
  var COMMENT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.1-5.3A8.5 8.5 0 1 1 21 11.5Z"/></svg>';
  var CAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11 6.6 5.6A2 2 0 0 1 8.5 4h7a2 2 0 0 1 1.9 1.6L19 11m-14 0h14a2 2 0 0 1 2 2v4h-2.5m-13.5 0H3v-4a2 2 0 0 1 2-2Zm0 6a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0m6 0a2 2 0 1 0 4 0m-4 0a2 2 0 1 1 4 0"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function posterSrc(d) {
    if (d.poster) {
      if (/^(https?:\/\/|data:image\/)/.test(d.poster)) return d.poster;
      var p = window.CAR_PHOTOS && window.CAR_PHOTOS[d.poster];
      if (p) return p;
    }
    var yt = youtubeId(d.videoUrl);
    return yt ? "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg" : "";
  }
  function youtubeId(url) {
    var m = String(url || "").match(/(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : "";
  }
  function carFor(d) {
    var all = (window.CARS || []).concat(window.DEALER_CARS || [],
      window.RM_DEALER_LISTINGS || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === d.carId) {
      var c = all[i];
      if (!c.name && c.title) c = Object.assign({}, c, {
        name: [c.title, c.variant].filter(Boolean).join(" "),
        price: c.priceRupees != null ? c.priceRupees : c.price,
        dealerType: c.dealerType || (c.verified ? "verified" : "dealer") });
      return c;
    }
    return null;
  }
  function viewLabel(id) {
    var n = views[id];
    if (typeof n !== "number") return EYE + "<span>—</span>";
    return EYE + "<span>" + n.toLocaleString("en-IN") + "</span>";
  }
  function paintViews() {
    document.querySelectorAll("[data-views-for]").forEach(function (el) {
      el.innerHTML = viewLabel(el.getAttribute("data-views-for"));
    });
  }
  function loadViews() {
    fetch("/api/views").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) { if (b && b.views) { views = b.views; paintViews(); } })
      .catch(function () {});
  }
  function countView(id) {
    var key = "rm_viewed_" + id, today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch (e) {}
    fetch("/api/views", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ carId: id }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) { if (b && typeof b.views === "number") { views[id] = b.views; paintViews(); } })
      .catch(function () {});
  }
  function waLink(d) {
    var car = carFor(d), phone = enquiryPhone(car), direct = phone !== WHATSAPP;
    return "https://wa.me/" + phone + "?text=" + encodeURIComponent(direct
      ? "Hello " + (car.dealerName || "Sir") + ", I saw the " + d.title +
        " (" + (d.priceLabel || "") + ") listed by " + (car.dealerName || "you") +
        " on Drives via Rehmani Motors website. Please share more details."
      : "Hello Rehmani Motors, I saw the " + d.title + " (" + (d.priceLabel || "") +
        ") on Drives. Please share more details.");
  }
  function callLink(d) { return "tel:+" + enquiryPhone(carFor(d)); }
  function specsLine(d, car) {
    if (!car) return d.location || "BKC, Mumbai";
    return [car.year, car.fuel, car.transmission, car.km, car.owner, car.location || d.location]
      .filter(Boolean).join(" • ");
  }

  function itemHtml(d, idx) {
    var car = carFor(d);
    var poster = posterSrc(d);
    var yt = youtubeId(d.videoUrl);
    var isMp4 = /\.mp4(\?|$)/i.test(d.videoUrl || "");
    var dealer = (car && car.dealerName) || "Rehmani Motors";
    var kind = car && car.dealerType === "verified" ? "✓ Verified Dealer"
      : car && car.dealerType === "dealer" ? "Dealer" : "Rehmani Motors";
    var media;
    if (yt) {
      media = '<div class="drive-media" data-yt="' + esc(yt) + '">' +
        (poster ? '<img class="drive-backdrop" src="' + poster + '" alt="" aria-hidden="true">' +
                  '<img class="drive-poster" src="' + poster + '" alt="' + esc(d.title) + '">' : "") +
        '<span class="drive-spinner" aria-hidden="true"></span>' +
        '<span class="drive-flash" aria-hidden="true"></span>' +
        '<button type="button" class="drive-tap" aria-label="Play or pause video of ' + esc(d.title) + '"></button></div>';
    } else if (isMp4) {
      media = '<div class="drive-media">' +
        (poster ? '<img class="drive-backdrop" src="' + poster + '" alt="" aria-hidden="true">' : "") +
        '<video class="drive-video" muted loop playsinline preload="metadata" ' +
        (poster ? 'poster="' + poster + '" ' : "") + 'src="' + esc(d.videoUrl) + '"></video>' +
        '<span class="drive-flash" aria-hidden="true"></span>' +
        '<button type="button" class="drive-tap" aria-label="Play or pause video of ' + esc(d.title) + '"></button></div>';
    } else if (/instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/.test(d.videoUrl || "")) {
      var igCode = d.videoUrl.match(/instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/)[1];
      media = '<div class="drive-media drive-ig">' +
        (poster ? '<img class="drive-backdrop" src="' + poster + '" alt="" aria-hidden="true">' : "") +
        '<iframe class="drive-ig-frame" src="https://www.instagram.com/reel/' + esc(igCode) +
        '/embed/" title="Video of ' + esc(d.title) + '" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen scrolling="no"></iframe></div>';
    } else {
      media = '<a class="drive-media drive-external" target="_blank" rel="noopener" href="' + esc(d.videoUrl) +
        '" aria-label="Play video of ' + esc(d.title) + '">' +
        (poster ? '<img class="drive-backdrop" src="' + poster + '" alt="" aria-hidden="true">' +
                  '<img class="drive-poster" src="' + poster + '" alt="' + esc(d.title) + ' at Rehmani Motors">' : "") +
        '<span class="drive-play">▶</span><span class="drive-play-note">Tap to play video</span></a>';
    }
    var viewCar = d.carId ? "index.html?car=" + encodeURIComponent(d.carId) : "index.html#cars";
    return '<section class="drive-item" id="' + esc(d.id) + '" data-drive-id="' + esc(d.id) + '" data-car-id="' + esc(d.carId || "") + '" data-idx="' + idx + '">' +
      media + '<div class="drive-shade"></div>' +
      '<div class="drive-overlay" data-open-desc="' + esc(d.id) + '" role="button" tabindex="0" aria-label="' + esc(t("details")) + ': ' + esc(d.title) + '">' +
        '<p class="drive-dealer"><span class="drive-avatar">R</span><strong>' + esc(dealer) + '</strong>' +
          '<span class="drive-kind">' + esc(kind) + '</span></p>' +
        '<h2 class="drive-name">' + esc(d.title) + '</h2>' +
        '<p class="drive-desc">' + esc(specsLine(d, car)) + '</p>' +
        '<p class="drive-meta"><span class="drive-price-pill">' + esc(d.priceLabel || "") + '</span>' +
          '<span class="drive-loc">' + PIN + esc(d.location || "BKC, Mumbai") + '</span>' +
          '<span class="drive-views" data-views-for="' + esc(d.id) + '">' + viewLabel(d.id) + '</span></p>' +
        '<p class="drive-tap-hint">' + esc(t("tapDetails")) + ' <span aria-hidden="true">⌃</span></p>' +
      '</div>' +
      '<div class="drive-rail">' +
        (d.carId ? '<button type="button" class="rail-btn fav-btn" data-fav-car="' + esc(d.carId) + '" aria-label="Save this car"><span class="rail-icon">♡</span><span>Save</span></button>' : "") +
        '<button type="button" class="rail-btn" data-open-comments="' + esc(d.id) + '" aria-label="' + esc(t("comments")) + '"><span class="rail-icon rail-icon-badge">' + COMMENT + '<span class="rail-badge" data-comment-count="' + esc(d.id) + '" hidden></span></span><span>' + esc(t("comment")) + '</span></button>' +
        '<a class="rail-btn rail-wa" target="_blank" rel="noopener" href="' + waLink(d) + '" aria-label="WhatsApp enquiry"><span class="rail-icon">' + WA + '</span><span>WhatsApp</span></a>' +
        '<a class="rail-btn" href="' + callLink(d) + '" aria-label="Call seller"><span class="rail-icon">' + CALL + '</span><span>Call</span></a>' +
        '<a class="rail-btn" href="' + viewCar + '" aria-label="View this car"><span class="rail-icon">' + CAR + '</span><span>View Car</span></a>' +
        '<button type="button" class="rail-btn" data-share="' + esc(d.id) + '" data-title="' + esc(d.title) + '" aria-label="Share this video"><span class="rail-icon">' + SHARE + '</span><span>Share</span></button>' +
      '</div></section>';
  }

  var drives = (window.DRIVES || []).filter(function (d) { return d && d.videoUrl && !d.sold; });
  // Order (Zeb, 23 Dec 2026): newest video first on first open / when a new
  // video is uploaded; on later opens the feed shuffles randomly.
  (function orderDrives() {
    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
    var newestFirst = drives.slice().reverse(); // DRIVES is oldest -> newest
    var hashId = (location.hash || "").replace("#", "");
    var seen = [];
    try { seen = JSON.parse(localStorage.getItem("rm-drives-seen") || "[]"); } catch (e) {}
    var unseen = newestFirst.filter(function (d) { return seen.indexOf(d.id) === -1; });
    if (hashId && drives.some(function (d) { return d.id === hashId; })) {
      var target = drives.filter(function (d) { return d.id === hashId; });
      drives = target.concat(shuffle(drives.filter(function (d) { return d.id !== hashId; })));
    } else if (unseen.length) {
      var rest = shuffle(newestFirst.filter(function (d) { return seen.indexOf(d.id) !== -1; }));
      drives = unseen.concat(rest);
    } else {
      drives = shuffle(drives.slice());
    }
    try {
      localStorage.setItem("rm-drives-seen", JSON.stringify(newestFirst.map(function (d) { return d.id; })));
    } catch (e) {}
  })();
  if (!drives.length) { if (emptyEl) emptyEl.hidden = false; return; }
  feed.innerHTML = drives.map(itemHtml).join("");
  if (dotsEl) dotsEl.innerHTML = drives.map(function (_, i) {
    return '<span class="drive-dot" data-dot="' + i + '"></span>';
  }).join("");
  loadViews();
  loadCommentCounts();
  // Hide sold/archived cars (admin Inventory) from Drives too.
  fetch("/api/inventory").then(function (r) { return r.ok ? r.json() : null; })
    .then(function (body) {
      if (!body || !body.hidden || !body.hidden.length) return;
      var hidden = {};
      body.hidden.forEach(function (id) { hidden[id] = true; });
      feed.querySelectorAll(".drive-item").forEach(function (el) {
        if (hidden[el.getAttribute("data-car-id")]) el.remove();
      });
      var left = feed.querySelectorAll(".drive-item").length;
      if (dotsEl) dotsEl.innerHTML = Array.from({ length: left }, function (_, i) {
        return '<span class="drive-dot" data-dot="' + i + '"></span>';
      }).join("");
      if (!left && emptyEl) emptyEl.hidden = false;
    }).catch(function () {});

  var items = Array.prototype.slice.call(feed.querySelectorAll(".drive-item"));

  function ytCommand(box, func) {
    var frame = box && box.querySelector("iframe");
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage(JSON.stringify({ event: "command", func: func, args: [] }), "*");
    }
  }
  function loadYouTube(box, autoplay) {
    if (!box || box.querySelector("iframe")) {
      if (autoplay) ytCommand(box, "playVideo");
      return;
    }
    var id = box.getAttribute("data-yt");
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + id +
      "?autoplay=" + (autoplay ? 1 : 0) + "&mute=1&loop=1&playlist=" + id +
      "&playsinline=1&rel=0&controls=0&modestbranding=1&enablejsapi=1";
    iframe.title = "Car video on Drives";
    iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;
    iframe.setAttribute("playsinline", "");
    iframe.addEventListener("load", function () {
      box.classList.add("playing");
      if (!muted) ytCommand(box, "unMute");
    });
    box.appendChild(iframe);
  }
  function unloadYouTube(box) {
    if (!box) return;
    var frame = box.querySelector("iframe");
    if (frame) frame.remove();
    box.classList.remove("playing");
  }
  function flash(item, symbol) {
    var el = item.querySelector(".drive-flash");
    if (!el) return;
    el.textContent = symbol;
    el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  }

  function setActive(idx, scroll) {
    if (idx < 0 || idx >= items.length) return;
    if (scroll) items[idx].scrollIntoView({ behavior: "smooth" });
    if (idx === activeIdx) return;
    activeIdx = idx;
    items.forEach(function (item, i) {
      var box = item.querySelector("[data-yt]");
      var video = item.querySelector("video.drive-video");
      item.classList.toggle("active", i === idx);
      if (i === idx) {
        item.dataset.paused = "";
        if (box) loadYouTube(box, true);
        if (video) { video.muted = muted; var p = video.play(); if (p && p.catch) p.catch(function () {}); }
      } else if (Math.abs(i - idx) === 1) {
        // Preload neighbour (paused) for instant swipe; keep memory sane.
        if (box) { loadYouTube(box, false); ytCommand(box, "pauseVideo"); }
        if (video) video.pause();
      } else {
        unloadYouTube(box);
        if (video) video.pause();
      }
    });
    if (dotsEl) dotsEl.querySelectorAll(".drive-dot").forEach(function (dot, i) {
      dot.classList.toggle("on", i === idx);
    });
    if (countEl) countEl.textContent = (idx + 1) + " / " + items.length;
    var id = items[idx].getAttribute("data-drive-id");
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    countView(id);
  }


  // ---- Bottom sheets: comments + car description card ----
  var sheetBackdrop = document.createElement("div");
  sheetBackdrop.className = "drive-sheet-backdrop";
  sheetBackdrop.hidden = true;
  sheetBackdrop.innerHTML =
    '<div class="drive-sheet" role="dialog" aria-modal="true" aria-label="' + esc(t("comments")) + '">' +
      '<div class="drive-sheet-grab" aria-hidden="true"><span></span></div>' +
      '<div class="drive-sheet-head"><strong class="drive-sheet-title"></strong>' +
      '<button type="button" class="drive-sheet-close" aria-label="' + esc(t("close")) + '">✕</button></div>' +
      '<div class="drive-sheet-body"></div>' +
    "</div>";
  document.body.appendChild(sheetBackdrop);
  var sheetEl = sheetBackdrop.querySelector(".drive-sheet");
  var sheetTitle = sheetBackdrop.querySelector(".drive-sheet-title");
  var sheetBody = sheetBackdrop.querySelector(".drive-sheet-body");

  function driveById(id) {
    for (var i = 0; i < drives.length; i++) if (drives[i].id === id) return drives[i];
    return null;
  }
  function pauseActiveForSheet() {
    var item = items[activeIdx];
    if (!item || item.dataset.paused === "1") return;
    item.dataset.sheetPaused = "1";
    ytCommand(item.querySelector("[data-yt]"), "pauseVideo");
    var video = item.querySelector("video.drive-video");
    if (video) video.pause();
    // Instagram embeds cannot be paused from outside; they keep playing
    // quietly behind the sheet until the visitor taps them.
  }
  function resumeAfterSheet() {
    var item = items[activeIdx];
    if (!item || item.dataset.sheetPaused !== "1") return;
    item.dataset.sheetPaused = "";
    if (item.dataset.paused === "1") return;
    var box = item.querySelector("[data-yt]");
    if (box) { loadYouTube(box, true); ytCommand(box, "playVideo"); }
    var video = item.querySelector("video.drive-video");
    if (video) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
  }
  function openSheet(title) {
    sheetTitle.textContent = title;
    sheetBackdrop.hidden = false;
    sheetOpen = true;
    document.body.classList.add("drive-sheet-open");
    pauseActiveForSheet();
    requestAnimationFrame(function () { sheetBackdrop.classList.add("show"); });
  }
  function closeSheet() {
    if (!sheetOpen) return;
    sheetBackdrop.classList.remove("show");
    sheetOpen = false;
    sheetDrive = null;
    document.body.classList.remove("drive-sheet-open");
    setTimeout(function () { if (!sheetOpen) sheetBackdrop.hidden = true; }, 260);
    resumeAfterSheet();
  }
  sheetBackdrop.addEventListener("click", function (e) {
    if (e.target === sheetBackdrop || e.target.closest(".drive-sheet-close")) closeSheet();
  });
  // Swipe down on the grab handle / header closes the sheet.
  var sheetTouchY = null;
  sheetEl.addEventListener("touchstart", function (e) {
    if (e.target.closest(".drive-sheet-grab, .drive-sheet-head")) {
      sheetTouchY = e.touches[0].clientY;
    }
  }, { passive: true });
  sheetEl.addEventListener("touchend", function (e) {
    if (sheetTouchY == null) return;
    var dy = e.changedTouches[0].clientY - sheetTouchY;
    sheetTouchY = null;
    if (dy > 70) closeSheet();
  }, { passive: true });

  // ---- Comment counts (rail badges) ----
  function paintCommentCounts() {
    document.querySelectorAll("[data-comment-count]").forEach(function (el) {
      var n = commentCounts[el.getAttribute("data-comment-count")];
      if (typeof n === "number" && n > 0) {
        el.textContent = n > 99 ? "99+" : String(n);
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  }
  function loadCommentCounts() {
    fetch("/api/comments?counts=1")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (b) {
        if (b && b.counts) { commentCounts = b.counts; paintCommentCounts(); }
      })
      .catch(function () {});
  }

  function timeAgo(iso) {
    var then = Date.parse(iso);
    if (!then) return "";
    var mins = Math.floor((Date.now() - then) / 60000);
    if (mins < 1) return t("justNow");
    if (mins < 60) return mins + t("minAgo");
    var hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + t("hrAgo");
    return Math.floor(hrs / 24) + t("dayAgo");
  }
  function commentHtml(c) {
    var initial = (String(c.name || "G").trim().charAt(0) || "G").toUpperCase();
    return '<div class="drive-comment">' +
      '<span class="drive-comment-avatar" aria-hidden="true">' + esc(initial) + "</span>" +
      '<div class="drive-comment-main"><p class="drive-comment-head"><strong>' + esc(c.name || "Guest") +
      '</strong> <span>' + esc(timeAgo(c.createdAt)) + "</span></p>" +
      '<p class="drive-comment-text">' + esc(c.comment) + "</p></div></div>";
  }

  function openComments(d) {
    sheetDrive = d;
    var savedName = "";
    try { savedName = localStorage.getItem("rm-comment-name") || ""; } catch (e) {}
    sheetBody.innerHTML =
      '<div class="drive-comments-list"><p class="drive-sheet-note">' + esc(t("loading")) + "</p></div>" +
      '<form class="drive-comment-form">' +
        '<input type="text" class="drive-comment-name" maxlength="40" autocomplete="name" ' +
          'placeholder="' + esc(t("yourName")) + '" value="' + esc(savedName) + '" aria-label="' + esc(t("yourName")) + '">' +
        '<div class="drive-comment-row">' +
          '<textarea class="drive-comment-input" rows="1" maxlength="500" required ' +
            'placeholder="' + esc(t("askPh")) + '" aria-label="' + esc(t("askPh")) + '"></textarea>' +
          '<button type="submit" class="drive-comment-post">' + esc(t("post")) + "</button>" +
        "</div>" +
        '<p class="drive-comment-error" role="alert" hidden></p>' +
      "</form>";
    openSheet(t("comments") + (typeof commentCounts[d.id] === "number" && commentCounts[d.id] > 0
      ? " · " + commentCounts[d.id] : ""));

    var listEl = sheetBody.querySelector(".drive-comments-list");
    fetch("/api/comments?drive=" + encodeURIComponent(d.id))
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("load")); })
      .then(function (b) {
        if (!sheetOpen || sheetDrive !== d) return;
        commentCounts[d.id] = b.count;
        paintCommentCounts();
        sheetTitle.textContent = t("comments") + (b.count > 0 ? " · " + b.count : "");
        listEl.innerHTML = b.comments && b.comments.length
          ? b.comments.map(commentHtml).join("")
          : '<p class="drive-sheet-note">' + esc(t("askFirst")) + "</p>";
      })
      .catch(function () {
        if (!sheetOpen || sheetDrive !== d) return;
        listEl.innerHTML = '<p class="drive-sheet-note">' + esc(t("loadError")) + "</p>";
      });

    var form = sheetBody.querySelector(".drive-comment-form");
    var input = sheetBody.querySelector(".drive-comment-input");
    var nameInput = sheetBody.querySelector(".drive-comment-name");
    var postBtn = sheetBody.querySelector(".drive-comment-post");
    var errorEl = sheetBody.querySelector(".drive-comment-error");
    input.addEventListener("input", function () {
      input.style.height = "auto";
      input.style.height = Math.min(110, input.scrollHeight) + "px";
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || postBtn.disabled) return;
      postBtn.disabled = true;
      postBtn.textContent = t("posting");
      errorEl.hidden = true;
      var name = nameInput.value.trim();
      try { if (name) localStorage.setItem("rm-comment-name", name); } catch (err) {}
      fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ driveId: d.id, carId: d.carId || "", name: name, comment: text }),
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (b) {
            if (!r.ok) throw new Error(b.error || t("loadError"));
            return b;
          });
        })
        .then(function (b) {
          commentCounts[d.id] = b.count;
          paintCommentCounts();
          sheetTitle.textContent = t("comments") + " · " + b.count;
          var note = listEl.querySelector(".drive-sheet-note");
          if (note) note.remove();
          listEl.insertAdjacentHTML("afterbegin", commentHtml(b.comment));
          listEl.scrollTop = 0;
          input.value = "";
          input.style.height = "auto";
        })
        .catch(function (err) {
          errorEl.textContent = err.message || t("loadError");
          errorEl.hidden = false;
        })
        .then(function () {
          postBtn.disabled = false;
          postBtn.textContent = t("post");
        });
    });
  }

  // ---- Description sheet (card-like) ----
  function formatPrice(n) {
    return "₹" + Math.round(n).toLocaleString("en-IN");
  }
  function emiFromPrice(price) {
    // Same defaults as homepage cards: 70% loan, 14%, 5 years.
    var principal = price * 0.7, r = 14 / 1200, months = 60;
    var f = Math.pow(1 + r, months);
    return Math.round(principal * r * f / (f - 1));
  }
  function serviceBadge(car) {
    if (!car) return "";
    var map = { full: t("fullHistory"), partial: t("partialHistory"), none: t("noHistory") };
    var label = map[car.serviceHistory] || t("askHistory");
    var cls = car.serviceHistory === "full" ? " is-full"
      : car.serviceHistory === "partial" ? " is-partial" : "";
    return '<span class="drive-desc-service' + cls + '">' + esc(label) + "</span>";
  }
  function openDescription(d) {
    sheetDrive = d;
    var car = carFor(d);
    var poster = posterSrc(d);
    var dealer = (car && car.dealerName) || "Rehmani Motors";
    var kind = car && car.dealerType === "verified" ? t("verifiedDealer")
      : car && car.dealerType === "dealer" ? t("dealer") : t("ownBadge");
    var price = car && car.price > 0 ? formatPrice(car.price) : (d.priceLabel || "");
    var specs = [];
    if (car) {
      specs = [
        [t("owner"), car.owner], [t("fuel"), car.fuel],
        [t("transmission"), car.transmission], [t("km"), car.km],
        [t("seats"), car.seats ? String(car.seats) : ""], [t("bodyType"), car.bodyType],
      ].filter(function (row) { return row[1]; });
    }
    var description = car && car.description ? car.description : specsLine(d, car);
    var highlights = car && car.highlights && car.highlights.length
      ? '<ul class="drive-desc-highlights">' +
        car.highlights.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ul>"
      : "";
    var viewCar = d.carId ? "index.html?car=" + encodeURIComponent(d.carId) : "index.html#cars";
    sheetBody.innerHTML =
      '<div class="drive-desc-card">' +
        (poster ? '<img class="drive-desc-photo" src="' + poster + '" alt="' + esc(d.title) + '">' : "") +
        '<div class="drive-desc-main">' +
          '<div class="drive-desc-title-row"><h3>' + esc(car && car.name ? car.name : d.title) + "</h3>" +
          (car && car.year ? '<span class="drive-desc-year">' + esc(car.year) + "</span>" : "") + "</div>" +
          '<p class="drive-desc-dealer"><span class="drive-desc-dealer-name">' + esc(dealer) + "</span>" +
          '<span class="drive-desc-kind">' + esc(kind) + "</span>" + serviceBadge(car) + "</p>" +
          (specs.length
            ? '<div class="drive-desc-specs">' + specs.map(function (row) {
                return '<div class="drive-desc-spec"><span>' + esc(row[0]) + "</span><strong>" +
                  esc(row[1]) + "</strong></div>";
              }).join("") + "</div>"
            : "") +
          '<p class="drive-desc-loc">' + PIN + esc((car && car.location) || d.location || "BKC, Mumbai") + "</p>" +
          '<p class="drive-desc-text">' + esc(description) + "</p>" + highlights +
          '<div class="drive-desc-price-row"><div><span class="drive-desc-price-label">' + esc(t("ourPrice")) +
          '</span><strong class="drive-desc-price">' + esc(price) + "</strong>" +
          (car && car.priceNote ? '<span class="drive-desc-price-note">' + esc(car.priceNote) + "</span>" : "") +
          "</div>" +
          (car && car.price > 0
            ? '<div class="drive-desc-emi">' + esc(t("emiFrom")) + " <strong>" +
              formatPrice(emiFromPrice(car.price)) + esc(t("perMonth")) + "</strong></div>"
            : "") +
          "</div>" +
          '<div class="drive-desc-actions">' +
            '<a class="drive-desc-btn is-wa" target="_blank" rel="noopener" href="' + waLink(d) + '">' + esc(t("whatsapp")) + "</a>" +
            '<a class="drive-desc-btn" href="' + callLink(d) + '">' + esc(t("call")) + "</a>" +
            '<a class="drive-desc-btn is-primary" href="' + viewCar + '">' + esc(t("viewFull")) + "</a>" +
          "</div>" +
        "</div>" +
      "</div>";
    openSheet(t("details"));
  }

  // Tap video: pause/play. Mute toggle applies to current + future videos.
  feed.addEventListener("click", function (e) {
    var shareBtn = e.target.closest("[data-share]");
    if (shareBtn) {
      var url = location.origin + "/drives#" + shareBtn.getAttribute("data-share");
      var title = shareBtn.getAttribute("data-title") + " — Drives, Rehmani Motors";
      if (navigator.share) navigator.share({ title: title, url: url }).catch(function () {});
      else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () {
          shareBtn.querySelector("span:last-child").textContent = "Copied";
          setTimeout(function () { shareBtn.querySelector("span:last-child").textContent = "Share"; }, 1600);
        }).catch(function () {});
      }
      return;
    }
    var favBtn = e.target.closest("[data-fav-car]");
    if (favBtn) {
      if (window.RM_toggleFav) window.RM_toggleFav(favBtn.getAttribute("data-fav-car"), favBtn);
      return;
    }
    var commentsBtn = e.target.closest("[data-open-comments]");
    if (commentsBtn) {
      var cd = driveById(commentsBtn.getAttribute("data-open-comments"));
      if (cd) openComments(cd);
      return;
    }
    var descEl = e.target.closest("[data-open-desc]");
    if (descEl) {
      var dd = driveById(descEl.getAttribute("data-open-desc"));
      if (dd) openDescription(dd);
      return;
    }
    var tap = e.target.closest(".drive-tap");
    if (!tap) return;
    var item = tap.closest(".drive-item");
    var idx = Number(item.getAttribute("data-idx"));
    if (idx !== activeIdx) { setActive(idx, true); return; }
    var paused = item.dataset.paused === "1";
    var box = item.querySelector("[data-yt]");
    var video = item.querySelector("video.drive-video");
    if (paused) {
      item.dataset.paused = "";
      if (box) { loadYouTube(box, true); ytCommand(box, "playVideo"); }
      if (video) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
      flash(item, "▶");
    } else {
      item.dataset.paused = "1";
      ytCommand(box, "pauseVideo");
      if (video) video.pause();
      flash(item, "❚❚");
    }
  });

  function paintMute() {
    if (!muteBtn) return;
    muteBtn.textContent = muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", muted ? "Unmute video" : "Mute video");
    muteBtn.classList.toggle("on", !muted);
  }
  if (muteBtn) muteBtn.addEventListener("click", function () {
    muted = !muted;
    paintMute();
    items.forEach(function (item, i) {
      var box = item.querySelector("[data-yt]");
      if (box && box.querySelector("iframe")) ytCommand(box, muted ? "mute" : "unMute");
      var video = item.querySelector("video.drive-video");
      if (video) video.muted = muted;
      if (i === activeIdx && !muted) flash(item, "🔊");
    });
  });
  paintMute();

  // Start at hash target or first video.
  var startIdx = 0;
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) startIdx = Number(target.getAttribute("data-idx")) || 0;
  }
  if (startIdx > 0) feed.scrollTop = startIdx * feed.clientHeight;
  setActive(startIdx, false);

  var tick = false;
  feed.addEventListener("scroll", function () {
    if (tick) return;
    tick = true;
    requestAnimationFrame(function () {
      tick = false;
      var idx = Math.round(feed.scrollTop / Math.max(1, feed.clientHeight));
      setActive(idx, false);
    });
  }, { passive: true });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sheetOpen) { closeSheet(); return; }
    if (sheetOpen) return;
    var descFocus = e.target.closest && e.target.closest("[data-open-desc]");
    if (descFocus && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      var kd = driveById(descFocus.getAttribute("data-open-desc"));
      if (kd) openDescription(kd);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); setActive(activeIdx + 1, true); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); setActive(activeIdx - 1, true); }
    else if (e.key === "m" || e.key === "M") { if (muteBtn) muteBtn.click(); }
  });
})();
