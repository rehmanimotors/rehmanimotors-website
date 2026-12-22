// Rehmani Motors — native Buy/Sell lead forms. Posts to /api/leads (Cloudflare Pages Function + D1).
(function () {
  function cleanPhone(v) {
    var digits = String(v || "").replace(/\D/g, "");
    if (digits.length === 12 && digits.indexOf("91") === 0) digits = digits.slice(2);
    if (digits.length === 11 && digits.charAt(0) === "0") digits = digits.slice(1);
    return digits;
  }

  function setup(formId, type, requiredFields) {
    var form = document.getElementById(formId);
    if (!form) return;
    var errorEl = form.querySelector(".form-error");
    var successEl = form.querySelector(".form-success");
    var button = form.querySelector('button[type="submit"]');
    var buttonText = button.textContent;

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errorEl.hidden = true;
      successEl.hidden = true;

      var data = { type: type };
      new FormData(form).forEach(function (value, key) {
        data[key] = String(value).trim();
      });
      data.whatsapp = cleanPhone(data.whatsapp);

      for (var i = 0; i < requiredFields.length; i++) {
        if (!data[requiredFields[i]]) {
          errorEl.textContent = "Please fill all required fields marked with *.";
          errorEl.hidden = false;
          return;
        }
      }
      if (!/^[6-9]\d{9}$/.test(data.whatsapp)) {
        errorEl.textContent = "Please enter a valid 10-digit WhatsApp number.";
        errorEl.hidden = false;
        return;
      }

      button.disabled = true;
      button.textContent = "Submitting…";

      fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (!res.ok) throw new Error(body.error || "Something went wrong. Please try again or call 9833464845.");
            return body;
          });
        })
        .then(function () {
          form.reset();
          successEl.textContent = "Thank you! We will call you back shortly.";
          successEl.hidden = false;
          successEl.scrollIntoView({ behavior: "smooth", block: "center" });
        })
        .catch(function (err) {
          errorEl.textContent = err.message || "Something went wrong. Please try again or call 9833464845.";
          errorEl.hidden = false;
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
