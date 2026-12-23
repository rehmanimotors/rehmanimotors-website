// Drives — full-screen vertical car-video feed (rehmanimotors.com/drives).
// Renders window.DRIVES from cars.js: ONLY videos of currently available
// cars. YouTube videos play inline (muted autoplay when the item is on
// screen); Instagram videos show the car poster with a big play button that
// opens the video; direct .mp4 URLs play inline.
// View rule: a view is counted when a Drives item becomes the active
// full-screen item (once per visitor per item per day, enforced by the
// /api/views cookie + a localStorage guard here). Counts are real stored
// counts from /api/views, never faked.
(function () {
  var WHATSAPP = "919833464845";
  var feed = document.getElementById("drives-feed");
  var emptyEl = document.getElementById("drives-empty");
  var views = {};

  var EYE =
    '<svg class="eye-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var PIN =
    '<svg class="pin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function posterSrc(d) {
    if (!d.poster) return "";
    if (/^(https?:\/\/|data:image\/)/.test(d.poster)) return d.poster;
    return (window.CAR_PHOTOS && window.CAR_PHOTOS[d.poster]) || "";
  }

  function youtubeId(url) {
    var m = String(url || "").match(/(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : "";
  }

  function viewLabel(id) {
    var n = views[id];
    if (typeof n !== "number") return EYE + "<span>— views</span>";
    return EYE + "<span>" + n.toLocaleString("en-IN") + (n === 1 ? " view" : " views") + "</span>";
  }

  function paintViews() {
    document.querySelectorAll("[data-views-for]").forEach(function (el) {
      el.innerHTML = viewLabel(el.getAttribute("data-views-for"));
    });
  }

  function loadViews() {
    fetch("/api/views")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (body && body.views) { views = body.views; paintViews(); }
      })
      .catch(function () { /* counts stay as placeholders if offline */ });
  }

  function countView(id) {
    var key = "rm_viewed_" + id;
    var today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch (e) { /* server cookie still guards */ }
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ carId: id }),
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (body) {
        if (body && typeof body.views === "number") {
          views[id] = body.views;
          paintViews();
        }
      })
      .catch(function () { /* view simply not counted */ });
  }

  function waLink(d) {
    var text = encodeURIComponent(
      "Hello Rehmani Motors, I saw the " + d.title + " (" + (d.priceLabel || "") +
      ") on Drives. Please share more details."
    );
    return "https://wa.me/" + WHATSAPP + "?text=" + text;
  }

  function itemHtml(d) {
    var poster = posterSrc(d);
    var yt = youtubeId(d.videoUrl);
    var isMp4 = /\.mp4(\?|$)/i.test(d.videoUrl || "");
    var media;
    if (yt) {
      media = '<div class="drive-media" data-yt="' + esc(yt) + '">' +
        (poster ? '<img class="drive-poster" src="' + poster + '" alt="' + esc(d.title) + '">' : "") +
        '<button type="button" class="drive-play" aria-label="Play video of ' + esc(d.title) + '">▶</button>' +
        '<span class="drive-play-note">Tap to play video</span>' +
        "</div>";
    } else if (isMp4) {
      media = '<div class="drive-media"><video class="drive-video" muted loop playsinline ' +
        'preload="metadata" ' + (poster ? 'poster="' + poster + '" ' : "") +
        'src="' + esc(d.videoUrl) + '"></video></div>';
    } else {
      // Instagram (or other external) video: poster + big play button.
      media = '<a class="drive-media drive-external" target="_blank" rel="noopener" href="' +
        esc(d.videoUrl) + '" aria-label="Play video of ' + esc(d.title) + '">' +
        (poster ? '<img class="drive-poster" src="' + poster + '" alt="' + esc(d.title) + ' at Rehmani Motors">' : "") +
        '<span class="drive-play">▶</span>' +
        '<span class="drive-play-note">Tap to play video</span></a>';
    }
    var viewCar = d.carId
      ? '<a class="btn btn-gold" href="index.html?car=' + encodeURIComponent(d.carId) + '">View Car</a>'
      : '<a class="btn btn-gold" href="index.html#cars">See Available Cars</a>';
    return '<section class="drive-item" id="' + esc(d.id) + '" data-drive-id="' + esc(d.id) + '">' +
      media +
      '<div class="drive-shade"></div>' +
      '<div class="drive-overlay">' +
        '<span class="drive-badge">▶ Drives</span>' +
        '<h2 class="drive-name">' + esc(d.title) + "</h2>" +
        '<p class="drive-price">' + esc(d.priceLabel || "") + "</p>" +
        '<p class="drive-meta">' + PIN + "<span>" + esc(d.location || "BKC, Mumbai") + "</span>" +
          '<span class="drive-views" data-views-for="' + esc(d.id) + '">' + viewLabel(d.id) + "</span></p>" +
        '<div class="drive-actions">' + viewCar +
          '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + waLink(d) + '">WhatsApp Enquiry</a>' +
        "</div>" +
      "</div></section>";
  }

  var drives = (window.DRIVES || []).filter(function (d) { return d && d.videoUrl && !d.sold; });
  if (!drives.length) {
    if (emptyEl) emptyEl.hidden = false;
    return;
  }
  feed.innerHTML = drives.map(itemHtml).join("");
  loadViews();

  // Start on the item named in the URL hash (homepage cards link here).
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }

  function loadYouTube(ytBox) {
    if (!ytBox || ytBox.querySelector("iframe")) return;
    var id = ytBox.getAttribute("data-yt");
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + id +
      "?autoplay=1&mute=1&loop=1&playlist=" + id + "&playsinline=1&rel=0&controls=1";
    iframe.title = "Car video on Drives";
    iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;
    iframe.setAttribute("playsinline", "");
    // Keep poster + play button visible until the player actually loads,
    // so a blocked autoplay never leaves a blank/black screen.
    iframe.addEventListener("load", function () { ytBox.classList.add("playing"); });
    ytBox.appendChild(iframe);
  }

  // Tapping play always works, even if autoplay/observer failed.
  feed.querySelectorAll("[data-yt]").forEach(function (ytBox) {
    var btn = ytBox.querySelector(".drive-play");
    if (btn) btn.addEventListener("click", function () { loadYouTube(ytBox); });
  });

  function setActive(item, active) {
    var ytBox = item.querySelector("[data-yt]");
    if (ytBox) {
      if (active) loadYouTube(ytBox);
      else {
        var frame = ytBox.querySelector("iframe");
        if (frame) frame.remove();
        ytBox.classList.remove("playing");
      }
    }
    var video = item.querySelector("video.drive-video");
    if (video) {
      if (active) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
      else video.pause();
    }
    if (active) countView(item.getAttribute("data-drive-id"));
  }

  var items = feed.querySelectorAll(".drive-item");
  // Activate the first (or hash-targeted) item immediately — never rely
  // solely on IntersectionObserver, which can misfire in iOS in-app browsers.
  var startItem = (location.hash && document.getElementById(location.hash.slice(1))) || items[0];
  if (startItem) setActive(startItem, true);

  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        setActive(entry.target, entry.isIntersecting && entry.intersectionRatio >= 0.5);
      });
    }, { root: feed, threshold: [0, 0.5, 1] });
    items.forEach(function (item) { observer.observe(item); });
  }
  // Scroll fallback: activate whichever item fills most of the feed.
  var scrollTick = false;
  feed.addEventListener("scroll", function () {
    if (scrollTick) return;
    scrollTick = true;
    setTimeout(function () {
      scrollTick = false;
      var idx = Math.round(feed.scrollTop / Math.max(1, feed.clientHeight));
      items.forEach(function (item, i) { setActive(item, i === idx); });
    }, 120);
  }, { passive: true });
})();
