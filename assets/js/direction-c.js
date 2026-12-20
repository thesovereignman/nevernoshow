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

  // Hours state on <body>. The emerald brand accent and the green-orb logo
  // and favicon stay the same in live hours and after hours.
  var body = document.body;
  body.classList.toggle("hours-live", isLive);
  body.classList.toggle("hours-after", !isLive);
  body.setAttribute("data-hours", isLive ? "live" : "after");

  var liveCtas = document.querySelectorAll("[data-live-cta]");
  liveCtas.forEach(function (el) {
    // Funnel-style buttons keep their label and subline in child spans.
    var label = el.querySelector(".cta-label") || el;
    var sub = el.querySelector(".cta-sub-text");
    var videoIco = el.querySelector(".cta-sub .cta-ico:not(.cta-ico-book)");
    var bookIco = el.querySelector(".cta-sub .cta-ico-book");
    if (isLive) {
      label.textContent = "Start a live call";
      if (sub) sub.textContent = "Live in seconds, with a real person";
      if (videoIco) videoIco.removeAttribute("hidden");
      if (bookIco) bookIco.setAttribute("hidden", "");
    } else {
      label.textContent = "Book a time";
      if (sub) sub.textContent = "Live calls 9am to 6pm PT";
      if (videoIco) videoIco.setAttribute("hidden", "");
      if (bookIco) bookIco.removeAttribute("hidden");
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

// 4. Measurement: CTA clicks and calculator use (Google Analytics 4 + Meta Pixel).
// Non-blocking: listeners only queue events; navigation is never delayed.
(function () {
  function ga(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params);
      else if (window.dataLayer) window.dataLayer.push(["event", name, params]);
    } catch (e) {}
  }
  function meta(name, params) {
    try {
      if (typeof window.fbq === "function") window.fbq("track", name, params);
    } catch (e) {}
  }
  function ctaId(a) {
    try {
      var c = new URL(a.href, window.location.href).searchParams.get("utm_content");
      if (c) return c;
    } catch (e) {}
    return a.id || "cta";
  }
  function ctaLocation(a) {
    if (a.closest(".sticky-bar")) return "sticky";
    if (a.closest(".hero, [class*=hero]")) return "hero";
    if (a.closest("header, nav, .site-header, #mobile-drawer")) return "nav";
    if (a.closest("footer")) return "footer";
    return "body";
  }

  document.addEventListener(
    "click",
    function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!a) return;
      var url;
      try { url = new URL(a.href, window.location.href); } catch (e) { return; }
      if (url.hostname !== "go.nevernoshow.com") return;

      var id = ctaId(a);
      var label = (a.textContent || "").trim();
      var isBook =
        /book/i.test(label) ||
        /book_time/i.test(id) ||
        /book_time/i.test(url.searchParams.get("utm_content") || "");
      var name = isBook ? "book_time_click" : "start_live_call_click";
      var params = {
        cta_id: id,
        cta_location: ctaLocation(a),
        cta_text: label.slice(0, 60),
        live_hours: document.body.getAttribute("data-hours") !== "after",
        link_url: url.origin + url.pathname,
        page_path: window.location.pathname,
        transport_type: "beacon"
      };
      ga(name, params);
      ga("cta_click", params);
      ga("outbound_offer_click", params);
      meta(isBook ? "Lead" : "Contact", { content_name: id, content_category: params.cta_location });
    },
    true
  );

  // Calculator: fire once per page view when a valid result is shown.
  var results = document.getElementById("results");
  if (results && document.getElementById("booked")) {
    var fired = false;
    var check = function () {
      if (fired || results.hidden) return;
      fired = true;
      ga("calculator_used", { calculator_id: "no_show_cost_calculator", page_path: window.location.pathname });
    };
    ["booked", "show", "close", "deal", "target", "cpl"].forEach(function (fid) {
      var el = document.getElementById(fid);
      if (el) el.addEventListener("input", function () { setTimeout(check, 0); });
    });
    check();
  }
})();
