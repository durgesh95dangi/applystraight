/* ===== ApplyStraight homepage behaviour (v10, see DESIGN.md) ===== */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  /* Product window cards are static HTML (founder request).
     Only the hero chip's open-job total is read from /api/jobs/recent. */
  var countEl = document.getElementById("liveCount");
  if (countEl) {
    // Same number as Explore's default view (this week), so home and Explore agree.
    fetch(appOrigin + "/api/jobs/recent?limit=1&discovered=7d", { headers: { accept: "application/json" }, credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && typeof d.total === "number") countEl.innerHTML = "<strong>" + d.total.toLocaleString("en-US") + "</strong> open jobs this week"; })
      .catch(function () {});
  }

  /* The board's "of N open jobs" is the live total Explore shows by default
     (this week's jobs), never a fixed number (Dec 14 review). */
  var boardTotal = document.getElementById("boardTotal");
  if (boardTotal) {
    fetch(appOrigin + "/api/jobs/recent?limit=1&discovered=7d", { headers: { accept: "application/json" }, credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && typeof d.total === "number") boardTotal.textContent = d.total.toLocaleString("en-US"); })
      .catch(function () {});
  }

  /* Tabs (For your search) with arrow-key support */
  var tabs = [].slice.call(document.querySelectorAll('[role="tab"]'));
  function selectTab(t, focus) {
    tabs.forEach(function (o) {
      var on = o === t;
      o.setAttribute("aria-selected", on ? "true" : "false");
      o.tabIndex = on ? 0 : -1;
      var p = document.getElementById(o.getAttribute("aria-controls"));
      if (p) p.hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") selectTab(tabs[(i + 1) % tabs.length], true);
      if (e.key === "ArrowLeft") selectTab(tabs[(i - 1 + tabs.length) % tabs.length], true);
    });
  });

  /* FAQ: one answer open at a time (covers browsers without <details name>) */
  var faqs = [].slice.call(document.querySelectorAll(".faq-list details"));
  faqs.forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (!d.open) return;
      faqs.forEach(function (o) { if (o !== d && o.open) o.open = false; });
    });
  });

  /* Nav: border on scroll; phone menu */
  var nav = document.getElementById("nav"), toggle = document.getElementById("navToggle");
  function onNav() { if (nav) nav.classList.toggle("scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onNav, { passive: true }); onNav();
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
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

  /* Gentle fade-up as sections enter */
  var reveals = [].slice.call(document.querySelectorAll(".reveal"));
  if (reduce || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  }
})();