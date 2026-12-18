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
