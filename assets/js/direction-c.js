(function () {
  // 1. Pacific-time live hours CTA swap (9am to 6pm America/Los_Angeles)
  var isLive = true;
  try {
    var hour = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        hour: "numeric",
        hourCycle: "h23"
      }).format(new Date())
    );
    isLive = hour >= 9 && hour < 18;
  } catch (e) {
    isLive = true;
  }

  // Preview QA override: ?hours=after forces the after-hours state, ?hours=live forces live hours.
  try {
    var forced = new URLSearchParams(window.location.search).get("hours");
    if (forced === "after") isLive = false;
    else if (forced === "live") isLive = true;
  } catch (e) {}

  // Hours state on <body>: drives accent colors (green live, orange after hours).
  var body = document.body;
  body.classList.toggle("hours-live", isLive);
  body.classList.toggle("hours-after", !isLive);
  body.setAttribute("data-hours", isLive ? "live" : "after");

  // Icon state: green-orb 4A during live hours, orange-orb 4A after hours.
  // Static HTML keeps the green icon for no-JS visitors and crawlers.
  if (!isLive) {
    document.querySelectorAll("img.brand-icon").forEach(function (img) {
      img.setAttribute("src", "/assets/logo/n-person-4a-orange-primary.svg");
    });
    var iconMap = {
      "/favicon.ico": "/favicon-orange.ico",
      "/favicon.svg": "/favicon-orange.svg",
      "/favicon-32.png": "/favicon-orange-32.png",
      "/favicon-16.png": "/favicon-orange-16.png"
    };
    document.querySelectorAll('link[rel~="icon"]').forEach(function (link) {
      var href = link.getAttribute("href");
      if (iconMap[href]) link.setAttribute("href", iconMap[href]);
    });
  }

  var liveCtas = document.querySelectorAll("[data-live-cta]");
  liveCtas.forEach(function (el) {
    if (isLive) {
      el.textContent = "Start a live call";
    } else {
      el.textContent = "Book a time";
      if (el.href && el.href.indexOf("_talk_now") !== -1) {
        el.href = el.href.replace("_talk_now", "_book_time");
      }
    }
  });

  var livePillText = document.querySelector("[data-live-pill-text]");
  var liveDot = document.querySelector("[data-live-dot]");
  if (livePillText) {
    if (isLive) {
      livePillText.textContent = "LIVE CALL ACTIVE";
    } else {
      livePillText.textContent = "LIVE CALLS 9AM TO 6PM PT";
      if (liveDot) liveDot.classList.remove("pulse");
    }
  }

  // 2. Mobile navigation drawer
  var toggle = document.getElementById("nav-toggle");
  var drawer = document.getElementById("mobile-drawer");
  if (toggle && drawer) {
    toggle.addEventListener("click", function () {
      var open = drawer.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    drawer.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        drawer.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // 3. Optional walkthrough video player inside hero media
  var watchBtn = document.getElementById("watch-walkthrough");
  var heroMedia = document.getElementById("hero-media");
  if (watchBtn && heroMedia) {
    watchBtn.addEventListener("click", function () {
      var src = heroMedia.getAttribute("data-video");
      if (!src || heroMedia.querySelector("video")) return;
      var v = document.createElement("video");
      v.src = src;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.poster = "/assets/hero/closer-live-call.webp";
      heroMedia.innerHTML = "";
      heroMedia.appendChild(v);
      if (v.play) v.play().catch(function () {});
    });
  }
})();
