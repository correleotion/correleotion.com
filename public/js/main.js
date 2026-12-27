/* Mobile menu. */
(function () {
  "use strict";
  var nav = document.querySelector(".nav");
  var btn = document.querySelector('[data-action="toggle-menu"]');
  if (!nav || !btn) return;

  function setOpen(open) {
    nav.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "CLOSE" : "MENU";
  }
  btn.addEventListener("click", function () { setOpen(!nav.classList.contains("is-open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
})();

/* Highlight the nav link of the section being read. */
(function () {
  "use strict";
  if (!("IntersectionObserver" in window)) return;
  var links = document.querySelectorAll('.nav__link[href^="#"]');
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      links.forEach(function (a) {
        if (a.getAttribute("href") === "#" + en.target.id) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    });
  }, { rootMargin: "-30% 0px -65% 0px" });
  document.querySelectorAll("main section[id]").forEach(function (s) { io.observe(s); });
})();

/* Contact form: returning from FormSubmit with ?sent=1 shows the thank-you note. */
(function () {
  "use strict";
  if (new URLSearchParams(location.search).get("sent") !== "1") return;
  var note = document.querySelector('[data-role="form-sent"]');
  if (note) note.hidden = false;
  // clean the query string but keep the #contact anchor position
  history.replaceState(null, "", location.pathname + location.hash);
})();

/* Hero ASCII art: a live scatter plot that moves between negative, neutral,
   and positive correlation. Pauses off-screen / in hidden tabs. */
(function () {
  "use strict";

  var el = document.getElementById("hero-ascii");
  if (!el) return;

  var COLS = 64, ROWS = 32;
  var LEFT = 2, RIGHT = COLS - 2, TOP = 4, BOTTOM = ROWS - 3;
  var xs = [], noise = [], seed = 42;

  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (var p = 0; p < 110; p++) {
    xs.push(random() * 2 - 1);
    noise.push((random() + random() + random()) / 1.5 - 1);
  }

  function frame() {
    var b = new Array(COLS * ROWS).fill(" ");
    var r = Math.sin(performance.now() * 0.00045) * 0.92;
    var spread = Math.sqrt(1 - r * r) * 0.72;
    var cx = Math.round((LEFT + RIGHT) / 2);
    var cy = Math.round((TOP + BOTTOM) / 2);

    function put(x, y, char) {
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) b[x + COLS * y] = char;
    }
    function plotX(x) { return Math.round(LEFT + (x + 1) * 0.5 * (RIGHT - LEFT)); }
    function plotY(y) { return Math.round(BOTTOM - (y + 1) * 0.5 * (BOTTOM - TOP)); }

    for (var x = LEFT; x <= RIGHT; x++) put(x, cy, "-");
    for (var y = TOP; y <= BOTTOM; y++) put(cx, y, "|");
    put(cx, cy, "+");

    for (var col = LEFT; col <= RIGHT; col++) {
      var lineX = (col - LEFT) / (RIGHT - LEFT) * 2 - 1;
      put(col, plotY(r * lineX), ".");
    }

    for (var i = 0; i < xs.length; i++) {
      var px = plotX(xs[i]);
      var py = plotY(Math.max(-1, Math.min(1, r * xs[i] + spread * noise[i])));
      put(px, py, b[px + COLS * py] === " " ? "*" : "#");
    }

    var label = "r = " + (r >= 0 ? "+" : "") + r.toFixed(2) + "  " +
      (r > 0.15 ? "positive" : r < -0.15 ? "negative" : "no") + " correlation";
    for (var q = 0; q < label.length; q++) put(LEFT + q, 1, label[q]);

    var out = "";
    for (var k = 0; k < b.length; k++) {
      out += b[k] + (k % COLS === COLS - 1 ? "\n" : "");
    }
    el.textContent = out;
  }

  var running = false;
  var timer = null;
  function start() {
    if (running) return;
    running = true;
    timer = setInterval(frame, 55);
  }
  function stop() { running = false; clearInterval(timer); }

  frame(); // paint immediately so the panel is never empty
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  new IntersectionObserver(function (entries) {
    entries[0].isIntersecting ? start() : stop();
  }).observe(el);
  document.addEventListener("visibilitychange", function () {
    document.hidden ? stop() : start();
  });
})();
