// NeverNoShow live-link check for the site's live call buttons.
// Reads the public live availability of the NeverNoShow live call funnel
// (the same check the funnel page itself makes on load) and returns the
// right link for the visitor. The funnel page then shows the live call
// button when a rep is free and the booking form when nobody is.
// Read-only GET; it never starts a call.

var TEAM = "coolestcompanyevercom-llc";
var FUNNEL = "live-call-system";
var FUNNEL_URL = "https://go.nevernoshow.com/start/f/" + FUNNEL + "?team=" + TEAM;
var STATUS_URL = "https://go.nevernoshow.com/api/live-entry?team=" + TEAM + "&funnel=" + FUNNEL;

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

  var live = null;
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
      if (data && typeof data.free === "boolean") live = data.free;
    }
  } catch (e) {
    live = null;
  } finally {
    if (timer) clearTimeout(timer);
  }

  var body = {
    ok: live !== null,
    live: live,
    liveLink: FUNNEL_URL,
    link: FUNNEL_URL,
    mode: live === null ? "unknown" : live ? "live" : "book"
  };
  res.statusCode = 200;
  res.end(req.method === "HEAD" ? undefined : JSON.stringify(body));
};
