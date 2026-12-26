/* ===== ApplyStraight public pages (v11, see DESIGN.md) ===== */
(function () {
  "use strict";

  // Local preview only: the homepage runs on :8787 and the app on :5173, so
  // send app links and API calls to the app. On the real domain both share
  // one origin and links stay relative.
  var appOrigin = "";
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.port === "8787") {
    appOrigin = "http://127.0.0.1:5173";
    [].forEach.call(document.querySelectorAll('a[href^="/"]'), function (a) {
      a.href = appOrigin + a.getAttribute("href");
    });
  }
  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();

  /* FAQ: one answer open at a time (covers browsers without <details name>) */
  var faqs = [].slice.call(document.querySelectorAll(".faq-list details"));
  faqs.forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (!d.open) return;
      faqs.forEach(function (o) { if (o !== d && o.open) o.open = false; });
    });
  });

  /* Phone menu */
  var nav = document.getElementById("nav"), toggle = document.getElementById("navToggle");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !nav.classList.contains("open")) return;
      nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); toggle.focus();
    });
    nav.querySelectorAll(".nav-links a").forEach(function (a) {
      a.addEventListener("click", function () { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); });
    });
  }

  /* Phone sticky CTA: show after the hero, hide at the final call to action */
  var mbar = document.getElementById("mbar"), heroEl = document.querySelector(".hero"), endEl = document.querySelector(".final");
  function onBar() {
    if (!mbar || !heroEl) return;
    var past = heroEl.getBoundingClientRect().bottom < 0;
    var nearEnd = endEl && endEl.getBoundingClientRect().top < window.innerHeight;
    mbar.classList.toggle("show", past && !nearEnd);
  }
  window.addEventListener("scroll", onBar, { passive: true }); onBar();

})();
