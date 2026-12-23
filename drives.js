// Drives — Rehmani Motors' own full-screen vertical car-video feed
// (rehmanimotors.com/drives). Original name/format: one video fills the
// screen, swipe/scroll for the next, compact description overlay and a
// right-side action rail. Only videos of currently available cars.
// YouTube embeds play muted on the active item (tap speaker to unmute,
// tap video to pause/play); Instagram links open externally; .mp4 inline.
// View counts are real stored counts from /api/views, never faked.
(function () {
  var WHATSAPP = "919833464845";
  var feed = document.getElementById("drives-feed");
  var emptyEl = document.getElementById("drives-empty");
  var dotsEl = document.getElementById("drives-dots");
  var countEl = document.getElementById("drives-count");
  var muteBtn = document.getElementById("drives-mute");
  var views = {};
  var muted = true;
  var activeIdx = -1;

  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
  var WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.2Z"/></svg>';
  var CALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.5 2.9.7a2 2 0 0 1 1.6 1.9Z"/></svg>';
  var SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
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
    var all = (window.CARS || []).concat(window.DEALER_CARS || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === d.carId) return all[i];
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
    return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(
      "Hello Rehmani Motors, I saw the " + d.title + " (" + (d.priceLabel || "") + ") on Drives. Please share more details.");
  }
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
    return '<section class="drive-item" id="' + esc(d.id) + '" data-drive-id="' + esc(d.id) + '" data-idx="' + idx + '">' +
      media + '<div class="drive-shade"></div>' +
      '<div class="drive-overlay">' +
        '<p class="drive-dealer"><span class="drive-avatar">R</span><strong>' + esc(dealer) + '</strong>' +
          '<span class="drive-kind">' + esc(kind) + '</span></p>' +
        '<h2 class="drive-name">' + esc(d.title) + '</h2>' +
        '<p class="drive-desc">' + esc(specsLine(d, car)) + '</p>' +
        '<p class="drive-meta"><span class="drive-price-pill">' + esc(d.priceLabel || "") + '</span>' +
          '<span class="drive-loc">' + PIN + esc(d.location || "BKC, Mumbai") + '</span>' +
          '<span class="drive-views" data-views-for="' + esc(d.id) + '">' + viewLabel(d.id) + '</span></p>' +
      '</div>' +
      '<div class="drive-rail">' +
        (d.carId ? '<button type="button" class="rail-btn fav-btn" data-fav-car="' + esc(d.carId) + '" aria-label="Save this car"><span class="rail-icon">♡</span><span>Save</span></button>' : "") +
        '<a class="rail-btn rail-wa" target="_blank" rel="noopener" href="' + waLink(d) + '" aria-label="WhatsApp enquiry"><span class="rail-icon">' + WA + '</span><span>WhatsApp</span></a>' +
        '<a class="rail-btn" href="tel:+919833464845" aria-label="Call Rehmani Motors"><span class="rail-icon">' + CALL + '</span><span>Call</span></a>' +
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
    if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); setActive(activeIdx + 1, true); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); setActive(activeIdx - 1, true); }
    else if (e.key === "m" || e.key === "M") { if (muteBtn) muteBtn.click(); }
  });
})();
