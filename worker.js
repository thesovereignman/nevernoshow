// Cloudflare Worker for nevernoshow.com static assets + /api/live-link + redirects
const TEAM = "coolestcompanyevercom-llc";
const FUNNEL = "live-call-system";
const FUNNEL_URL = "https://go.nevernoshow.com/start/f/" + FUNNEL + "?team=" + TEAM;
const STATUS_URL = "https://go.nevernoshow.com/api/live-entry?team=" + TEAM + "&funnel=" + FUNNEL;

async function handleLiveLink(request) {
  const baseHeaders = {
    "Cache-Control": "no-store, max-age=0",
    "Content-Type": "application/json; charset=utf-8",
    "X-Robots-Tag": "noindex",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(
      JSON.stringify({ ok: false, error: "method_not_allowed" }),
      {
        status: 405,
        headers: { ...baseHeaders, Allow: "GET, HEAD" },
      }
    );
  }

  let live = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const upstream = await fetch(STATUS_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (upstream.ok) {
      const data = await upstream.json();
      if (data && typeof data.free === "boolean") live = data.free;
    }
  } catch {
    live = null;
  } finally {
    clearTimeout(timer);
  }

  const body = {
    ok: live !== null,
    live,
    liveLink: FUNNEL_URL,
    link: FUNNEL_URL,
    mode: live === null ? "unknown" : live ? "live" : "book",
  };

  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
    status: 200,
    headers: baseHeaders,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Host redirect: site.nevernoshow.com and www.nevernoshow.com -> nevernoshow.com
    if (url.hostname === "site.nevernoshow.com" || url.hostname === "www.nevernoshow.com") {
      return Response.redirect(
        "https://nevernoshow.com" + url.pathname + url.search,
        308
      );
    }

    // Path redirects from vercel.json
    if (
      url.pathname === "/compare/calendly-alternative" ||
      url.pathname === "/compare/calendly-alternative/"
    ) {
      return Response.redirect(
        url.origin + "/compare/calendly" + url.search,
        308
      );
    }

    // Serverless API port: /api/live-link
    if (url.pathname === "/api/live-link") {
      return handleLiveLink(request);
    }

    return env.ASSETS.fetch(request);
  },
};
