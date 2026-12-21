// NeverNoShow live-link check for the site's live call buttons.
// Reads the public live availability of the NeverNoShow live call funnel
// and only reports live: true when a human rep is free during stated
// live hours (9am to 6pm Pacific). When only the after-hours AI rep is
// answering (data.ai is truthy) or outside live hours, live is false so
// the site shows the booking CTA instead of claiming a human rep is free.
// Read-only GET; it never starts a call.

var TEAM = "coolestcompanyevercom-llc";
var FUNNEL = "live-call-system";
var FUNNEL_URL = "https://go.nevernoshow.com/start/f/" + FUNNEL + "?team=" + TEAM;
var STATUS_URL = "https://go.nevernoshow.com/api/live-entry?team=" + TEAM + "&funnel=" + FUNNEL;

function inPacificLiveHours() {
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
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Robots-Tag", "noindex");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
    return;
  }

  var humanFree = null;
  var aiMode = null;
  var inHours = inPacificLiveHours();
  var controller = typeof AbortController === "function" ? new AbortController() : null;
  var timer = controller ? setTimeout(function () { controller.abort(); }, 4000) : null;
  try {
    var upstream = await fetch(STATUS_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller ? controller.signal : undefined
    });
    if (upstream.ok) {
      var data = await upstream.json();
      if (data && typeof data.ai === "string" && data.ai) aiMode = data.ai;
      if (data && typeof data.free === "boolean") {
        humanFree = data.free && !aiMode;
      }
    }
  } catch (e) {
    humanFree = null;
  } finally {
    if (timer) clearTimeout(timer);
  }

  var live = humanFree === null ? null : Boolean(humanFree && inHours);
  var body = {
    ok: live !== null,
    live: live,
    humanFree: humanFree,
    aiMode: aiMode,
    inHours: inHours,
    liveLink: FUNNEL_URL,
    link: FUNNEL_URL,
    mode: live === null ? "unknown" : live ? "live" : "book"
  };
  res.statusCode = 200;
  res.end(req.method === "HEAD" ? undefined : JSON.stringify(body));
};
