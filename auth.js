// Rehmani Motors — shared login client for the homepage and account pages.
// Loaded alongside app.js/forms.js. Everything here fails silently: if the
// auth/listings API is down, the homepage must keep working exactly as before.
//
// Provides:
//   window.RM_USER            logged-in user object or null
//   window.RM_FAVS            array of saved car ids (customer)
//   window.RM_DEALER_LISTINGS approved dealer listings from /api/listings
//   window.RM_toggleFav(carId, btn)
//   window.RM_logout()
// Events (on window): "rm-favs", "rm-listings", "rm-auth"
// Also updates #auth-link if present and prefills Buy/Sell name/WhatsApp.
(function () {
  "use strict";

  window.RM_USER = null;
  // Guest favourites live in localStorage; merged into the account on login.
  function guestFavs() {
    try { return JSON.parse(localStorage.getItem("rm_guest_favs") || "[]"); } catch (e) { return []; }
  }
  function setGuestFavs(list) {
    try { localStorage.setItem("rm_guest_favs", JSON.stringify(list)); } catch (e) {}
  }
  window.RM_FAVS = guestFavs();
  window.RM_DEALER_LISTINGS = [];

  function dispatch(name, detail) {
    try {
      window.dispatchEvent(new CustomEvent(name, { detail: detail }));
    } catch (e) { /* older browser: ignore */ }
  }

  function firstName(name) {
    return String(name || "").trim().split(/\s+/)[0] || "Account";
  }

  function updateAuthLink() {
    ["auth-link", "auth-link-m"].forEach(function (id) {
      var link = document.getElementById(id);
      if (!link) return;
      var u = window.RM_USER;
      if (u) {
        link.setAttribute("data-authed", "1");
        link.textContent = firstName(u.name);
        link.setAttribute("href", u.role === "dealer" ? "dealer.html" : "account.html");
      } else {
        link.removeAttribute("data-authed");
      }
    });
    var el = document.getElementById("auth-link");
    if (!el) return;
    var user = window.RM_USER;
    // Remove a logout link we may have added on a previous refresh.
    var old = document.getElementById("auth-logout-link");
    if (old && old.parentNode) old.parentNode.removeChild(old);

    if (!user) {
      el.textContent = "Sign In";
      if (el.tagName === "A") el.setAttribute("href", "login.html");
      return;
    }
    var target = user.role === "dealer" ? "dealer.html" : "account.html";
    el.textContent = firstName(user.name);
    if (el.tagName === "A") {
      el.setAttribute("href", target);
      var logout = document.createElement("a");
      logout.id = "auth-logout-link";
      logout.href = "#";
      logout.textContent = "Logout";
      if (el.className) logout.className = el.className;
      logout.addEventListener("click", function (ev) {
        ev.preventDefault();
        window.RM_logout();
      });
      if (el.parentNode) el.parentNode.insertBefore(logout, el.nextSibling);
    } else {
      el.innerHTML = "";
      var account = document.createElement("a");
      account.href = target;
      account.textContent = firstName(user.name);
      var out = document.createElement("a");
      out.id = "auth-logout-link";
      out.href = "#";
      out.textContent = "Logout";
      out.addEventListener("click", function (ev) {
        ev.preventDefault();
        window.RM_logout();
      });
      el.appendChild(account);
      el.appendChild(document.createTextNode(" · "));
      el.appendChild(out);
    }
  }

  function updateHearts() {
    var favs = window.RM_FAVS || [];
    document.querySelectorAll("[data-saved-count]").forEach(function (el) {
      el.textContent = favs.length;
      el.hidden = !favs.length;
    });
    var buttons = document.querySelectorAll("[data-fav-car], .fav-btn[data-car-id]");
    buttons.forEach(function (btn) {
      var id = btn.getAttribute("data-fav-car") || btn.getAttribute("data-car-id");
      var saved = favs.indexOf(id) !== -1;
      btn.classList.toggle("saved", saved);
      btn.setAttribute("aria-pressed", saved ? "true" : "false");
      btn.setAttribute("aria-label", saved ? "Remove from saved cars" : "Save this car");
      // Only swap the glyph if the button is a plain heart (no other markup).
      if (!btn.querySelector("*")) btn.textContent = saved ? "♥" : "♡";
    });
  }

  function prefillForms() {
    var user = window.RM_USER;
    if (!user) return;
    ["buy-form", "sell-form"].forEach(function (formId) {
      var form = document.getElementById(formId);
      if (!form) return;
      var nameInput = form.querySelector('input[name="name"]');
      var waInput = form.querySelector('input[name="whatsapp"]');
      if (nameInput && !nameInput.value) nameInput.value = user.name || "";
      if (waInput && !waInput.value) waInput.value = user.mobile || "";
    });
  }

  function applyMe(data) {
    window.RM_USER = (data && data.user) || null;
    window.RM_FAVS = (data && Array.isArray(data.favourites)) ? data.favourites : guestFavs();
    if (window.RM_USER && window.RM_USER.role === "customer") {
      var guest = guestFavs().filter(function (id) { return window.RM_FAVS.indexOf(id) === -1; });
      if (guest.length) {
        window.RM_FAVS = window.RM_FAVS.concat(guest);
        setGuestFavs([]);
        guest.forEach(function (id) {
          fetch("/api/auth", { method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "favourite", carId: id, saved: true }) }).catch(function () {});
        });
      } else setGuestFavs([]);
    }
    updateAuthLink();
    updateHearts();
    prefillForms();
    dispatch("rm-auth", { user: window.RM_USER });
    dispatch("rm-favs", { favourites: window.RM_FAVS });
  }

  window.RM_refreshAuth = function () {
    return fetch("/api/auth/me", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : { user: null, favourites: [] }; })
      .then(applyMe)
      .catch(function () { /* API down: stay logged-out silently */ });
  };

  window.RM_logout = function () {
    return fetch("/api/auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    })
      .catch(function () { /* still clear local state below */ })
      .then(function () {
        applyMe({ user: null, favourites: [] });
      });
  };

  window.RM_toggleFav = function (carId, btn) {
    var user = window.RM_USER;
    if (!user || user.role !== "customer") {
      // Guest: save on this device; merged into account after login.
      var list = guestFavs();
      var at = list.indexOf(carId);
      if (at === -1) list.push(carId); else list.splice(at, 1);
      setGuestFavs(list);
      window.RM_FAVS = list;
      updateHearts();
      dispatch("rm-favs", { favourites: list });
      return Promise.resolve(true);
    }
    var saved = window.RM_FAVS.indexOf(carId) === -1;
    if (btn) btn.disabled = true;
    return fetch("/api/auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "favourite", carId: carId, saved: saved }),
    })
      .then(function (r) {
        if (r.status === 401) {
          window.location.href = "login.html";
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (data && Array.isArray(data.favourites)) {
          window.RM_FAVS = data.favourites;
          updateHearts();
          dispatch("rm-favs", { favourites: window.RM_FAVS });
          return true;
        }
        return false;
      })
      .catch(function () { return false; })
      .then(function (result) {
        if (btn) btn.disabled = false;
        return result;
      });
  };

  function loadListings() {
    fetch("/api/listings", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : { listings: [] }; })
      .then(function (data) {
        window.RM_DEALER_LISTINGS =
          data && Array.isArray(data.listings) ? data.listings : [];
        dispatch("rm-listings", { listings: window.RM_DEALER_LISTINGS });
      })
      .catch(function () { /* homepage works without dealer listings */ });
  }

  function init() {
    updateAuthLink();
    updateHearts();
    window.RM_refreshAuth();
    loadListings();
    // Heart buttons are wired by the page to window.RM_toggleFav(carId, btn);
    // updateHearts() keeps [data-fav-car] / .fav-btn[data-car-id] in sync.
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
