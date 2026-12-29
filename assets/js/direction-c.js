(function () {
  // 1. Live vs booking CTA state.
  //    Source of truth: the NeverNoShow live-link API on this site (/api/live-link),
  //    which reads real rep availability from the NeverNoShow live call funnel.
  //    Fallback when that API is unreachable: Pacific-time live hours (9am to 6pm).
  var body = document.body;

  function ptHoursLive() {
    try {
      var hour = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "America/Los_Angeles",
          hour: "numeric",
          hourCycle: "h23"
        }).format(new Date())
      );
      return hour >= 9 && hour < 18;
    } catch (e) {
      return true;
    }
  }

  // Preview QA override: ?hours=after forces the booking state, ?hours=live forces live.
  var forced = null;
  try {
    var f = new URLSearchParams(window.location.search).get("hours");
    if (f === "after" || f === "live") forced = f;
  } catch (e) {}

  // The link the API confirmed (same funnel link the buttons already carry).
  var apiLink = null;

  function applyState(isLive, source) {
    if (forced === "after") isLive = false;
    else if (forced === "live") isLive = true;

    // Hours state on <body>. The emerald brand accent and the green-orb logo
    // and favicon stay the same in live hours and after hours.
    body.classList.toggle("hours-live", isLive);
    body.classList.toggle("hours-after", !isLive);
    body.setAttribute("data-hours", isLive ? "live" : "after");
    body.setAttribute("data-live-source", source);

    var liveCtas = document.querySelectorAll("[data-live-cta]");
    liveCtas.forEach(function (el) {
      // Funnel-style buttons keep their label and subline in child spans.
      var label = el.querySelector(".cta-label") || el;
      var sub = el.querySelector(".cta-sub-text");
      var videoIco = el.querySelector(".cta-sub .cta-ico:not(.cta-ico-book)");
      var bookIco = el.querySelector(".cta-sub .cta-ico-book");
      if (!el.hasAttribute("data-utm-content")) {
        try {
          el.setAttribute("data-utm-content", new URL(el.href, window.location.href).searchParams.get("utm_content") || "");
        } catch (e) {}
      }
      var baseContent = el.getAttribute("data-utm-content") || "";
      if (isLive) {
        label.textContent = "Talk to a rep now";
        if (sub) sub.textContent = "Live in seconds, with a real person";
        if (videoIco) videoIco.removeAttribute("hidden");
        if (bookIco) bookIco.setAttribute("hidden", "");
      } else {
        label.textContent = "Book a time";
        if (sub) sub.textContent = "Live calls 9am to 6pm PT";
        if (videoIco) videoIco.setAttribute("hidden", "");
        if (bookIco) bookIco.removeAttribute("hidden");
      }
      // Keep each button's own name on its funnel link as nns_cta, with the
      // suffix swapped so booking clicks stay labeled as booking.
      try {
        var u = new URL(el.href, window.location.href);
        if (apiLink && u.hostname === "go.nevernoshow.com") {
          var target = new URL(apiLink);
          u.protocol = target.protocol;
          u.hostname = target.hostname;
          u.pathname = target.pathname;
          if (!u.searchParams.get("team")) u.searchParams.set("team", target.searchParams.get("team"));
        }
        if (baseContent) {
          var content = baseContent;
          if (isLive) content = baseContent.replace("_book_time", "_talk_now");
          else content = baseContent.replace("_talk_now", "_book_time");
          u.searchParams.set("nns_cta", content);
        }
        el.href = u.toString();
      } catch (e) {}
    });

    var livePillText = document.querySelector("[data-live-pill-text]");
    var liveDot = document.querySelector("[data-live-dot]");
    if (livePillText) {
      if (isLive) {
        livePillText.textContent = "LIVE CALL ACTIVE";
        if (liveDot) liveDot.classList.add("pulse");
      } else {
        livePillText.textContent = "LIVE CALLS 9AM TO 6PM PT";
        if (liveDot) liveDot.classList.remove("pulse");
      }
    }
  }

  // First paint: Pacific-time hours, same as before. Then the API answer wins.
  applyState(true, "default");

  function askApi() {
    if (!window.fetch) return;
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 5000) : null;
    fetch("/api/live-link", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: controller ? controller.signal : undefined
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || d.ok !== true || typeof d.live !== "boolean") return;
        if (typeof d.link === "string" && /^https:\/\/go\.nevernoshow\.com\/start\/f\/live-call-system\?/.test(d.link)) {
          apiLink = d.link;
        }
        applyState(d.live, "api");
      })
      .catch(function () {
        // API unreachable: keep the Pacific-time hours state and the direct funnel link.
      })
      .then(function () { if (timer) clearTimeout(timer); });
  }
  askApi();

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
      v.poster = "/assets/vsl/nevernoshow-vsl-poster.webp?v=20261222d";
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
      var c = new URL(a.href, window.location.href).searchParams.get("nns_cta") || a.getAttribute("data-utm-content");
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

  // The visitor's last source, under our own names so it never overrides GA4's.
  function withSource(params) {
    try {
      var last = window.nnsAttribution.get().last;
      if (last.utm_source) params.nns_source = last.utm_source;
      if (last.utm_medium) params.nns_medium = last.utm_medium;
      if (last.utm_campaign) params.nns_campaign = last.utm_campaign;
      if (last.utm_content) params.nns_content = last.utm_content;
    } catch (e) {}
    return params;
  }

  // Walkthrough video: once per page view, when playback really starts.
  var vslPlayed = false;
  document.addEventListener(
    "playing",
    function (ev) {
      var v = ev.target;
      if (vslPlayed || !v || v.tagName !== "VIDEO") return;
      if (!/nevernoshow-vsl/.test(v.currentSrc || v.src || "")) return;
      vslPlayed = true;
      ga("vsl_play", withSource({
        video_title: "NeverNoShow 49-second walkthrough",
        video_location: v.closest("[role=dialog]") ? "modal" : "hero",
        page_path: window.location.pathname
      }));
    },
    true
  );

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
        /book_time/i.test(id);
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
      ga(name, withSource(params));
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

  // 4. Mobile sticky bar: stay hidden until the visitor scrolls past the first
  //    in-page CTA (never the header or sticky CTA itself). Pages with no
  //    in-page CTA fall back to showing it after 320px of scroll.
  (function () {
    var bar = document.querySelector(".sticky-bar");
    if (!bar) return;
    var mq = window.matchMedia("(max-width: 768px)");
    var anchor = null;
    var ctas = document.querySelectorAll("[data-live-cta]");
    for (var i = 0; i < ctas.length; i++) {
      var el = ctas[i];
      if (el.closest(".site-nav, .sticky-bar, .mobile-drawer")) continue;
      anchor = el;
      break;
    }
    var barLink = bar.querySelector("a, button");
    function setVisible(show) {
      bar.classList.toggle("is-visible", show);
      if (!mq.matches) {
        bar.removeAttribute("aria-hidden");
        if (barLink) barLink.removeAttribute("tabindex");
        return;
      }
      bar.setAttribute("aria-hidden", show ? "false" : "true");
      if (barLink) {
        if (show) barLink.removeAttribute("tabindex");
        else barLink.setAttribute("tabindex", "-1");
      }
    }
    function update() {
      if (!mq.matches) { setVisible(false); return; }
      var show;
      if (anchor) {
        var nav = document.querySelector(".site-nav");
        var navH = nav ? nav.getBoundingClientRect().height : 0;
        show = anchor.getBoundingClientRect().bottom <= navH;
      } else {
        show = window.scrollY > 320;
      }
      // Keep the footer fully reachable: hide the bar as soon as the footer
      // comes within reach of it.
      var footer = document.querySelector("footer.site-footer") || document.querySelector("footer");
      if (show && footer) {
        var barH = bar.offsetHeight || 0;
        if (footer.getBoundingClientRect().top <= window.innerHeight - barH) show = false;
      }
      setVisible(show);
    }
    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () { ticking = false; update(); });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("load", update);
    if (mq.addEventListener) mq.addEventListener("change", update);
    update();
  })();
})();

// 5. Attribution: remember the first and last source that brought a visitor, and
//    pass the last one onto go.nevernoshow.com, app.nevernoshow.com and Stripe links.
//    Stored in localStorage and in the first-party cookie _nns_attr (shared across
//    nevernoshow.com subdomains on the live site only). The CTA's own name travels
//    as nns_cta, so utm_* always describe where the visitor really came from.
(function () {
  var UTMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];
  var CLICKS = ["fbclid", "gclid", "gbraid", "wbraid", "ttclid", "msclkid", "r_ad_id", "fbc_id"];
  var STORE = "nns_attr";
  var COOKIE = "_nns_attr";
  var MAX_AGE_DAYS = 90;
  var host = window.location.hostname;
  var isProd = host === "nevernoshow.com" || host === "www.nevernoshow.com";

  function clip(v, n) { return String(v).slice(0, n); }
  function isOwnHost(h) { return h === "nevernoshow.com" || /\.nevernoshow\.com$/.test(h); }

  function readCookie() {
    try {
      var m = document.cookie.match(/(?:^|; )_nns_attr=([^;]*)/);
      return m ? JSON.parse(decodeURIComponent(m[1])) : null;
    } catch (e) { return null; }
  }
  function readStore() {
    try { return JSON.parse(window.localStorage.getItem(STORE) || "null"); } catch (e) { return null; }
  }
  function fresh(s) {
    return s && s.first && s.last && Date.now() - (s.last.ts || 0) < MAX_AGE_DAYS * 864e5 ? s : null;
  }

  // What brought this page view, or null when it is an internal or direct view.
  function currentTouch() {
    var touch = {};
    var found = false;
    try {
      var q = new URLSearchParams(window.location.search);
      var internal = isOwnHost((q.get("utm_source") || "").toLowerCase());
      UTMS.forEach(function (k) {
        var v = q.get(k);
        if (v && !internal) { touch[k] = clip(v, 200); found = true; }
      });
      CLICKS.forEach(function (k) {
        var v = q.get(k);
        if (v) { touch[k] = clip(v, 500); found = true; }
      });
    } catch (e) {}
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ""; } catch (e) {}
    var external =
      ref && !isOwnHost(ref) && ref !== "localhost" && !/^[\d.]+$/.test(ref) &&
      !/\.vercel\.app$/.test(ref) && !/(^|\.)stripe\.com$/.test(ref);
    if (!found && external) {
      var search = ref.match(/^(?:www\.|search\.)?(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex)\./);
      touch.utm_source = search ? search[1] : ref.replace(/^www\./, "");
      touch.utm_medium = search ? "organic" : "referral";
      found = true;
    }
    if (!found) return null;
    return touch;
  }

  function stamp(touch) {
    touch.landing_page = clip(window.location.pathname, 200);
    touch.ts = Date.now();
    return touch;
  }

  var state = fresh(readStore()) || fresh(readCookie());
  var touch = currentTouch();
  if (touch) {
    stamp(touch);
    // A direct first visit stays first touch; the last non-direct source is last touch.
    if (!state) state = { first: touch, last: touch };
    else state.last = touch;
  } else if (!state) {
    var direct = stamp({});
    state = { first: direct, last: direct };
  }
  if (!state.first_referrer) {
    try { state.first_referrer = document.referrer ? clip(new URL(document.referrer).origin, 200) : "(direct)"; }
    catch (e) { state.first_referrer = "(direct)"; }
  }

  try { window.localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
  try {
    var value = encodeURIComponent(JSON.stringify(state));
    if (value.length > 3500) {
      // Keep the cookie under the browser limit: drop first-touch click ids first.
      var small = JSON.parse(JSON.stringify(state));
      CLICKS.forEach(function (k) { delete small.first[k]; });
      value = encodeURIComponent(JSON.stringify(small));
    }
    if (value.length <= 3900) {
      document.cookie =
        COOKIE + "=" + value + "; path=/; max-age=" + MAX_AGE_DAYS * 86400 + "; samesite=lax" +
        (isProd ? "; domain=.nevernoshow.com" : "") +
        (window.location.protocol === "https:" ? "; secure" : "");
    }
  } catch (e) {}

  var last = state.last;

  function decorateUrl(href) {
    var url;
    try { url = new URL(href, window.location.href); } catch (e) { return href; }
    var h = url.hostname;
    var funnel = h === "go.nevernoshow.com" || h === "app.nevernoshow.com";
    if (!funnel && h !== "buy.stripe.com" && h !== "checkout.stripe.com") return href;
    var p = url.searchParams;
    var content = p.get("utm_content");
    if (funnel && content && content !== last.utm_content && !p.get("nns_cta")) p.set("nns_cta", content);
    // The page's built-in utm tags would overwrite the real source, so they never travel.
    UTMS.forEach(function (k) {
      if (last[k]) p.set(k, last[k]);
      else p.delete(k);
    });
    CLICKS.forEach(function (k) { if (last[k]) p.set(k, last[k]); });
    return url.toString();
  }

  function decorate(a) {
    if (!a || !a.href) return;
    var next = decorateUrl(a.href);
    if (next !== a.href) a.href = next;
  }
  function decorateAll() {
    var links = document.querySelectorAll(
      'a[href*="go.nevernoshow.com"], a[href*="app.nevernoshow.com"], a[href*="buy.stripe.com"], a[href*="checkout.stripe.com"]'
    );
    for (var i = 0; i < links.length; i++) decorate(links[i]);
  }

  window.nnsAttribution = { get: function () { return state; }, decorateUrl: decorateUrl };

  decorateAll();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", decorateAll);
  window.addEventListener("load", decorateAll);
  // The live-link check can rewrite CTA hrefs after load; re-apply shortly after.
  setTimeout(decorateAll, 1500);
  setTimeout(decorateAll, 6000);

  // Last line of defense: decorate right before a click or tap navigates.
  ["click", "auxclick", "contextmenu", "touchstart", "keydown"].forEach(function (type) {
    document.addEventListener(
      type,
      function (ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
        if (a) decorate(a);
      },
      true
    );
  });
})();

// 6. Live Rep Popup Modal for Talk to a rep now CTAs
(function () {
  var modalEl = null;
  var iframeEl = null;
  var extLinkEl = null;
  var lastFocus = null;

  function injectStyles() {
    if (document.getElementById("nns-rep-modal-css")) return;
    var s = document.createElement("style");
    s.id = "nns-rep-modal-css";
    s.textContent =
      ".nns-modal-backdrop{position:fixed;inset:0;z-index:9999;background:rgba(18,18,18,0.8);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;padding:16px}" +
      ".nns-modal-backdrop.open{display:flex}" +
      ".nns-modal-dialog{position:relative;width:min(960px,100%);height:min(760px,calc(100dvh - 32px));background:#0b1414;border:1px solid rgba(27,224,158,0.28);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,0.55)}" +
      ".nns-modal-bar{flex:0 0 52px;background:#042729;color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 12px 0 18px;border-bottom:1px solid rgba(255,255,255,0.12)}" +
      ".nns-modal-title{display:inline-flex;align-items:center;gap:10px;font-family:'Inter',system-ui,sans-serif;font-weight:700;font-size:15px;letter-spacing:-0.01em;color:#ffffff;min-width:0}" +
      ".nns-modal-dot{width:9px;height:9px;border-radius:999px;background:#1be09e;box-shadow:0 0 0 4px rgba(27,224,158,0.22);flex-shrink:0}" +
      ".nns-modal-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}" +
      ".nns-modal-ext{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;font-family:'Inter',system-ui,sans-serif;font-size:13px;font-weight:600;color:#d8e6e4;text-decoration:underline;text-underline-offset:4px}" +
      ".nns-modal-ext:hover{color:#ffffff}" +
      ".nns-modal-close{width:44px;height:44px;border-radius:10px;border:1px solid rgba(255,255,255,0.18);background:transparent;color:#ffffff;font-size:24px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}" +
      ".nns-modal-close:hover{background:rgba(255,255,255,0.12)}" +
      ".nns-modal-close:focus-visible,.nns-modal-ext:focus-visible{outline:2px solid #1be09e;outline-offset:2px}" +
      ".nns-modal-body{position:relative;flex:1 1 auto;background:#ffffff;overflow:hidden}" +
      ".nns-modal-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#ffffff}" +
      "@media (max-width:640px){.nns-modal-backdrop{padding:8px}.nns-modal-dialog{height:calc(100dvh - 16px);border-radius:12px}.nns-modal-ext{display:none}}";
    document.head.appendChild(s);
  }

  function ensureModal() {
    if (modalEl) return;
    injectStyles();
    modalEl = document.createElement("div");
    modalEl.id = "nns-rep-modal";
    modalEl.className = "nns-modal-backdrop";
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-label", "Talk to a NeverNoShow rep live");
    modalEl.innerHTML =
      '<div class="nns-modal-dialog">' +
        '<div class="nns-modal-bar">' +
          '<span class="nns-modal-title"><span class="nns-modal-dot" aria-hidden="true"></span>NeverNoShow Live Rep</span>' +
          '<div class="nns-modal-actions">' +
            '<a class="nns-modal-ext" href="#" target="_blank" rel="noopener noreferrer">Open in new tab</a>' +
            '<button type="button" class="nns-modal-close" aria-label="Close live call window">&times;</button>' +
          '</div>' +
        '</div>' +
        '<div class="nns-modal-body">' +
          '<iframe class="nns-modal-frame" title="NeverNoShow live call room" allow="camera; microphone; autoplay; display-capture; fullscreen; clipboard-write" allowfullscreen></iframe>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modalEl);
    iframeEl = modalEl.querySelector(".nns-modal-frame");
    extLinkEl = modalEl.querySelector(".nns-modal-ext");
    var closeBtn = modalEl.querySelector(".nns-modal-close");
    closeBtn.addEventListener("click", closeModal);
    modalEl.addEventListener("click", function (ev) {
      if (ev.target === modalEl) closeModal();
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && modalEl && modalEl.classList.contains("open")) closeModal();
    });
  }

  function openModal(url) {
    ensureModal();
    if (window.nnsAttribution) url = window.nnsAttribution.decorateUrl(url);
    lastFocus = document.activeElement;
    if (extLinkEl) extLinkEl.href = url;
    if (iframeEl) iframeEl.src = url;
    modalEl.classList.add("open");
    document.documentElement.style.overflow = "hidden";
    var closeBtn = modalEl.querySelector(".nns-modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!modalEl) return;
    modalEl.classList.remove("open");
    document.documentElement.style.overflow = "";
    if (iframeEl) iframeEl.src = "about:blank";
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target && ev.target.closest ? ev.target.closest("a[data-live-cta]") : null;
    if (!a || !a.href) return;
    ev.preventDefault();
    openModal(a.href);
  });
})();
