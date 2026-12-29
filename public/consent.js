/*
 * The cookie question. It never opens by itself (Durga, 29 Dec 2026): only
 * with the button on the privacy page. PostHog (src/lib/analytics.ts) and
 * Google Analytics (google-tag.js) start only after "Yes", so they are off
 * for everyone who didn't say it. Docs: PROJECT_KNOWLEDGE/ANALYTICS-GOOGLE.md
 *
 * The answer is kept in localStorage "as-consent": "yes" or "no".
 * Other code listens for the window event "as-consent". The privacy page
 * opens the question with the event "as-consent-open".
 */
(function () {
  var KEY = "as-consent";
  var host = location.hostname;
  var box = null;

  function read(area, key) {
    try {
      return window[area].getItem(key);
    } catch (error) {
      return null;
    }
  }

  // Cookies and saved ids that PostHog and Google left on earlier visits.
  function forget() {
    try {
      Object.keys(localStorage).forEach(function (key) {
        if (/^(ph_|__ph_)/.test(key)) localStorage.removeItem(key);
      });
    } catch (error) {
      // Storage unavailable: nothing was saved there.
    }
    var root = host.replace(/^www\./, "");
    document.cookie.split(";").forEach(function (part) {
      var name = part.split("=")[0].trim();
      if (!/^(ph_|_ga)/.test(name)) return;
      ["", "; domain=" + root, "; domain=." + root].forEach(function (domain) {
        document.cookie = name + "=; path=/; max-age=0" + domain;
      });
    });
  }

  function answer(value) {
    var before = read("localStorage", KEY);
    try {
      localStorage.setItem(KEY, value);
    } catch (error) {
      // Storage unavailable: a yes lasts for this page only.
    }
    close();
    if (value === "no") {
      forget();
      // Already running: a fresh page is the sure way to stop it.
      if (before === "yes") location.reload();
      return;
    }
    if (before !== "yes") window.dispatchEvent(new Event("as-consent"));
  }

  function close() {
    if (box) box.remove();
    box = null;
  }

  function style(element, rules) {
    Object.keys(rules).forEach(function (name) {
      element.style[name] = rules[name];
    });
    return element;
  }

  // Both answers look the same, so neither is pushed.
  function button(label, value) {
    var element = style(document.createElement("button"), {
      flex: "1 1 130px",
      minHeight: "44px",
      padding: "0 16px",
      border: "1px solid #D5DAE1",
      borderRadius: "8px",
      background: "#fff",
      color: "#0E1116",
      font: "inherit",
      fontWeight: "600",
      cursor: "pointer",
    });
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", function () {
      answer(value);
    });
    return element;
  }

  function open() {
    if (box || /^\/admin(\/|$)/.test(location.pathname)) return;
    box = style(document.createElement("section"), {
      position: "fixed",
      left: "12px",
      right: "12px",
      bottom: "12px",
      zIndex: "60",
      maxWidth: "440px",
      boxSizing: "border-box",
      padding: "16px",
      border: "1px solid #E4E7EC",
      borderRadius: "12px",
      background: "#fff",
      color: "#4B5260",
      fontSize: "14px",
      lineHeight: "1.5",
      boxShadow: "0 12px 40px -12px rgba(14,17,22,.3)",
    });
    box.setAttribute("aria-label", "Cookies");

    var text = style(document.createElement("p"), { margin: "0 0 12px" });
    text.textContent =
      "Can we use cookies to see how people use ApplyStraight? It means " +
      "PostHog, with screen recordings, and Google Analytics. It helps us " +
      "fix confusing pages. No ads. ";
    var more = style(document.createElement("a"), {
      color: "#1A33B0",
      textDecoration: "underline",
    });
    more.href = "/privacy";
    more.textContent = "Privacy policy";
    text.appendChild(more);

    var row = style(document.createElement("div"), {
      display: "flex",
      flexWrap: "wrap",
      gap: "8px",
    });
    row.appendChild(button("No thanks", "no"));
    row.appendChild(button("Yes, that’s fine", "yes"));
    box.appendChild(text);
    box.appendChild(row);
    document.body.appendChild(box);
  }

  window.addEventListener("as-consent-open", open);
})();
