// Rehmani Motors — native Buy/Sell lead forms. Posts to /api/leads (Cloudflare Pages Function + D1).
// Sell form: optional car photos (max 6), compressed in the browser like dealer
// listings. Photos are reviewed by Rehmani Motors first and are never shown
// publicly without approval (server stores them private/pending).
(function () {
  function cleanPhone(v) {
    var digits = String(v || "").replace(/\D/g, "");
    if (digits.length === 12 && digits.indexOf("91") === 0) digits = digits.slice(2);
    if (digits.length === 11 && digits.charAt(0) === "0") digits = digits.slice(1);
    return digits;
  }

  // ---- seller photo compression: <=1200px, JPEG, under server 250 KB cap ----
  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type || "")) {
        reject(new Error("Only JPG, PNG or WebP car photos are allowed."));
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, 1200 / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        var qualities = [0.82, 0.7, 0.58, 0.45, 0.35];
        var dataUrl = "";
        for (var i = 0; i < qualities.length; i++) {
          dataUrl = canvas.toDataURL("image/jpeg", qualities[i]);
          if ((dataUrl.length * 3) / 4 <= 240 * 1024) break;
        }
        if ((dataUrl.length * 3) / 4 > 250 * 1024) {
          reject(new Error("One photo is still too large. Please use a smaller photo."));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("One photo could not be read. Please use JPG, PNG or WebP."));
      };
      img.src = url;
    });
  }

  function setup(formId, type, requiredFields) {
    var form = document.getElementById(formId);
    if (!form) return;
    var errorEl = form.querySelector(".form-error");
    var successEl = form.querySelector(".form-success");
    var button = form.querySelector('button[type="submit"]');
    var buttonText = button.textContent;
    var photoInput = form.querySelector('input[type="file"][name="sellPhotos"]');
    var photoPreviews = form.querySelector(".photo-previews");
    var compressedPhotos = [];
    var photosReady = Promise.resolve();

    function showError(message) {
      errorEl.textContent = message;
      errorEl.hidden = !message;
    }

    if (photoInput) {
      photoInput.addEventListener("change", function () {
        showError("");
        var files = Array.prototype.slice.call(photoInput.files || []);
        compressedPhotos = [];
        if (photoPreviews) photoPreviews.innerHTML = "";
        if (!files.length) { photosReady = Promise.resolve(); return; }
        if (files.length > 6) {
          showError("Please choose at most 6 car photos.");
          photoInput.value = "";
          photosReady = Promise.resolve();
          return;
        }
        photosReady = Promise.all(files.map(compressPhoto))
          .then(function (dataUrls) {
            compressedPhotos = dataUrls;
            if (photoPreviews) {
              dataUrls.forEach(function (src) {
                var img = document.createElement("img");
                img.src = src;
                img.alt = "Your car photo preview";
                photoPreviews.appendChild(img);
              });
            }
          })
          .catch(function (err) {
            showError(err.message || "Photo problem. Please try again.");
            photoInput.value = "";
            compressedPhotos = [];
            if (photoPreviews) photoPreviews.innerHTML = "";
          });
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      successEl.hidden = true;

      var data = { type: type };
      new FormData(form).forEach(function (value, key) {
        if (key === "sellPhotos") return; // handled as compressed data URLs
        data[key] = String(value).trim();
      });
      data.whatsapp = cleanPhone(data.whatsapp);

      for (var i = 0; i < requiredFields.length; i++) {
        if (!data[requiredFields[i]]) {
          showError("Please fill all required fields marked with *.");
          return;
        }
      }
      if (!/^[6-9]\d{9}$/.test(data.whatsapp)) {
        showError("Please enter a valid 10-digit WhatsApp number.");
        return;
      }

      button.disabled = true;
      button.textContent = "Submitting…";

      photosReady
        .then(function () {
          if (type === "sell" && compressedPhotos.length) data.photos = compressedPhotos;
          return fetch("/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
          });
        })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (!res.ok) throw new Error(body.error || "Something went wrong. Please try again or call 9833464845.");
            return body;
          });
        })
        .then(function (body) {
          form.reset();
          compressedPhotos = [];
          if (photoPreviews) photoPreviews.innerHTML = "";
          successEl.textContent = (type === "sell" && body.photoCount)
            ? "Thank you! Your car details and photos are received. Photos are reviewed by Rehmani Motors first and are never shown publicly without approval. We will call you shortly."
            : "Thank you! We will call you back shortly.";
          successEl.hidden = false;
          successEl.scrollIntoView({ behavior: "smooth", block: "center" });
        })
        .catch(function (err) {
          showError(err.message || "Something went wrong. Please try again or call 9833464845.");
        })
        .finally(function () {
          button.disabled = false;
          button.textContent = buttonText;
        });
    });
  }

  setup("buy-form", "buy", ["name", "whatsapp", "location", "carWanted", "budget"]);
  setup("sell-form", "sell", ["name", "whatsapp", "location", "car", "year", "fuel", "transmission", "km", "owner", "loanRunning", "inspection"]);
})();
