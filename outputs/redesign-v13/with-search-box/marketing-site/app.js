/* ===== ApplyStraight public pages (see DESIGN.md) ===== */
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

  /* Role suggestions. The roles are in the page (#roleData), so there is no
     request while typing. Without data or script the box is a plain search. */
  var input = document.getElementById("roleInput"), dataEl = document.getElementById("roleData");
  var roles = [];
  try { roles = JSON.parse(dataEl.textContent); } catch (e) { /* plain search */ }
  if (input && roles.length) {
    var clean = function (s) { return s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim(); };
    roles = roles.map(function (r) {
      return { label: r[0], path: r[1], count: r[2], name: clean(r[0]), other: r[3].map(clean) };
    });
    // Every typed word must start a word of the name.
    var fits = function (name, words) {
      var parts = name.split(" ");
      return words.every(function (w) { return parts.some(function (p) { return p.indexOf(w) === 0; }); });
    };
    var score = function (r, text, words) {
      if (r.name === text) return 0;
      if (fits(r.name, words)) return 1;
      if (r.other.indexOf(text) >= 0) return 2;
      return r.other.some(function (o) { return fits(o, words); }) ? 3 : 9;
    };
    var form = input.form, found = [], at = -1;
    var box = document.createElement("div"), list = document.createElement("ul");
    var none = document.createElement("p"), say = document.createElement("p");
    box.className = "sug"; box.hidden = true;
    list.id = "roleList"; list.setAttribute("role", "listbox"); list.setAttribute("aria-label", "Roles");
    none.textContent = "No role with that name. Press Find jobs to search every job.";
    say.className = "sr"; say.setAttribute("role", "status");
    box.appendChild(list); box.appendChild(none); form.appendChild(box); form.appendChild(say);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", "roleList");

    var mark = function (i) {
      at = i;
      [].forEach.call(list.children, function (li, n) { li.setAttribute("aria-selected", n === i ? "true" : "false"); });
      if (i < 0) input.removeAttribute("aria-activedescendant");
      else input.setAttribute("aria-activedescendant", "role-" + i);
    };
    var close = function () { box.hidden = true; input.setAttribute("aria-expanded", "false"); mark(-1); };
    var open = function (r) { close(); input.value = r.label; location.href = appOrigin + r.path; };
    var show = function () {
      var text = clean(input.value), words = text.split(" ");
      found = !text ? [] : roles
        .map(function (r) { return { r: r, s: score(r, text, words) }; })
        .filter(function (m) { return m.s < 9; })
        .sort(function (a, b) { return a.s - b.s || b.r.count - a.r.count; })
        .slice(0, 6);
      list.textContent = "";
      found.forEach(function (m, i) {
        var li = document.createElement("li"), n = document.createElement("span");
        li.id = "role-" + i; li.setAttribute("role", "option");
        li.appendChild(document.createTextNode(m.r.label));
        n.textContent = m.r.count.toLocaleString("en-US") + (m.r.count === 1 ? " job" : " jobs");
        li.appendChild(n); list.appendChild(li);
      });
      mark(-1);
      none.hidden = !text || found.length > 0;
      box.hidden = !text;
      input.setAttribute("aria-expanded", found.length ? "true" : "false");
      say.textContent = !text ? "" : found.length ? found.length + (found.length === 1 ? " role" : " roles") : none.textContent;
    };
    input.setAttribute("aria-expanded", "false");
    input.addEventListener("input", show);
    input.addEventListener("focus", function () { if (input.value) show(); });
    input.addEventListener("blur", close);
    input.addEventListener("keydown", function (e) {
      if (e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (box.hidden) show();
        if (!found.length) return;
        e.preventDefault();
        var step = e.key === "ArrowDown" ? 1 : -1, n = found.length;
        mark(at < 0 ? (step > 0 ? 0 : n - 1) : (at + step + n) % n);
      } else if (e.key === "Escape" && !box.hidden) { e.preventDefault(); close(); }
    });
    // Keep the focus in the box, so a press is not lost to the blur.
    box.addEventListener("mousedown", function (e) { e.preventDefault(); });
    list.addEventListener("mousemove", function (e) {
      var li = e.target.closest("li"), i = [].indexOf.call(list.children, li);
      if (i !== at) mark(i);
    });
    list.addEventListener("click", function (e) {
      var i = [].indexOf.call(list.children, e.target.closest("li"));
      if (found[i]) open(found[i].r);
    });
    // The marked role, a role typed in full, or the only one left. Any
    // other text searches every job.
    form.addEventListener("submit", function (e) {
      var picked = at;
      if (picked < 0) {
        show();
        if (found.length && (found[0].s === 0 || found[0].s === 2 || found.length === 1)) picked = 0;
      }
      if (!found[picked]) return;
      e.preventDefault(); open(found[picked].r);
    });
    if (document.activeElement === input && input.value) show();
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
