// Cloudflare Worker for nevernoshow.com static assets + /api/live-link + /api/apply + redirects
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

// Careers: roofing sales rep applications (POST /api/apply).
// Saves each application to the APPLICATIONS KV namespace, then emails Jason.
// Nothing is sent to the applicant. No secrets live in this file.
const APPLY_TO = "jason@coolestcompanyever.com";
const APPLY_FROM = { email: "hello@jasonrashidnia.com", name: "NeverNoShow careers" };
const TRADE_OPTIONS = ["Roofing", "Other home service", "Other"];

function applyJson(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex",
      ...(extra || {}),
    },
  });
}

function clean(v, max) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
}

async function readApplyBody(request) {
  const type = (request.headers.get("content-type") || "").toLowerCase();
  if (type.includes("application/json")) return await request.json();
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    const fd = await request.formData();
    const obj = {};
    for (const [k, v] of fd.entries()) {
      if (k === "trades") (obj.trades = obj.trades || []).push(v);
      else obj[k] = v;
    }
    obj.consent = obj.consent === "yes" || obj.consent === "on" || obj.consent === "true";
    return obj;
  }
  return null;
}

function applicationText(a) {
  return [
    "New application: Sales Rep (roofing background), nevernoshow.com/careers/roofing-sales-rep/",
    "",
    "Name: " + a.name,
    "Email: " + a.email,
    "Phone: " + a.phone,
    "City, state: " + a.location,
    "Years managing a call center or inside sales: " + a.years,
    "Team size managed: " + a.team_size,
    "Trades worked: " + a.trades.join(", "),
    "LinkedIn: " + (a.linkedin || "(not given)"),
    "",
    "The worst call-center problem they fixed:",
    a.problem,
    "",
    "Consent: agreed we can contact them about this role.",
    "Received: " + a.received_pt + " PT",
    "Application ID: " + a.id,
    a.test ? "NOTE: this is a TEST submission." : "",
  ].filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}

async function handleApply(request, env, ctx) {
  if (request.method !== "POST") {
    return applyJson({ ok: false, error: "method_not_allowed" }, 405, { Allow: "POST" });
  }
  const len = Number(request.headers.get("content-length") || 0);
  if (len > 20000) return applyJson({ ok: false, error: "too_large", message: "That application is too long." }, 413);

  let body;
  try {
    body = await readApplyBody(request);
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") {
    return applyJson({ ok: false, error: "bad_request", message: "That didn't go through. Please try again." }, 400);
  }

  // Honeypot: bots fill the hidden field. Answer as if it worked, keep nothing.
  if (clean(body.company_website, 200)) return applyJson({ ok: true }, 200);

  const tradesRaw = Array.isArray(body.trades) ? body.trades : body.trades ? [body.trades] : [];
  const a = {
    name: clean(body.name, 120),
    email: clean(body.email, 200).toLowerCase(),
    phone: clean(body.phone, 40),
    location: clean(body.location, 120),
    years: clean(body.years, 10),
    team_size: clean(body.team_size, 10),
    trades: tradesRaw.map((t) => clean(t, 40)).filter((t) => TRADE_OPTIONS.includes(t)),
    linkedin: clean(body.linkedin, 300),
    problem: clean(body.problem, 3000),
    consent: body.consent === true || body.consent === "yes" || body.consent === "on" || body.consent === "true",
  };

  const missing = [];
  if (!a.name) missing.push("name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) missing.push("email");
  if (a.phone.replace(/\D/g, "").length < 7) missing.push("phone");
  if (!a.location) missing.push("location");
  if (!/^\d{1,2}$/.test(a.years) || Number(a.years) > 60) missing.push("years");
  if (!/^\d{1,5}$/.test(a.team_size)) missing.push("team_size");
  if (!a.trades.length) missing.push("trades");
  if (!a.problem) missing.push("problem");
  if (!a.consent) missing.push("consent");
  if (a.linkedin && !/^(https?:\/\/)?([a-z0-9-]+\.)*linkedin\.com\/.+/i.test(a.linkedin) && !/^https?:\/\/[^\s]+$/i.test(a.linkedin)) {
    missing.push("linkedin");
  }
  if (missing.length) {
    return applyJson({ ok: false, error: "validation", fields: missing, message: "Please check the highlighted fields and try again." }, 400);
  }
  if (a.linkedin && !/^https?:\/\//i.test(a.linkedin)) a.linkedin = "https://" + a.linkedin;

  const now = new Date();
  const id = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z") + "-" + crypto.randomUUID().slice(0, 8);
  const receivedPt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short",
  }).format(now);
  const test = /^test\b/i.test(a.name) || /\btest\b/i.test(a.name);
  const record = {
    id,
    received_at: now.toISOString(),
    received_pt: receivedPt,
    role: "Sales Rep (roofing background)",
    tags: ["sales-rep-applicant", "careers-roofing"].concat(test ? ["test-submission"] : []),
    test,
    ...a,
    page: "https://nevernoshow.com/careers/roofing-sales-rep/",
    country: request.headers.get("cf-ipcountry") || null,
    email_status: "pending",
    synced_to_account: false,
  };

  if (!env.APPLICATIONS) {
    return applyJson({ ok: false, error: "storage_unavailable", message: "That didn't go through. Please try again, or talk to Jason live now." }, 503);
  }
  const key = "application:" + id;
  try {
    await env.APPLICATIONS.put(key, JSON.stringify(record));
  } catch {
    return applyJson({ ok: false, error: "storage_failed", message: "That didn't go through. Please try again, or talk to Jason live now." }, 503);
  }

  // Email Jason. The application is already saved, so a failed email never loses it.
  let emailStatus = "skipped";
  if (env.APPLY_EMAIL && env.APPLY_EMAIL.send) {
    try {
      const sent = await env.APPLY_EMAIL.send({
        to: APPLY_TO,
        from: APPLY_FROM,
        replyTo: a.email,
        subject: (test ? "[TEST] " : "") + "New sales rep application: " + a.name,
        text: applicationText(record),
      });
      emailStatus = sent && sent.messageId ? "sent" : "accepted";
    } catch (e) {
      emailStatus = "failed";
    }
  }
  record.email_status = emailStatus;
  try { await env.APPLICATIONS.put(key, JSON.stringify(record)); } catch {}

  return applyJson({ ok: true, id }, 200);
}

export default {
  async fetch(request, env, ctx) {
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

    // Careers: roofing sales rep applications
    if (url.pathname === "/api/apply") {
      return handleApply(request, env, ctx);
    }

    // /careers and /careers/ go to the roofing sales rep page
    if (url.pathname === "/careers" || url.pathname === "/careers/") {
      return Response.redirect(url.origin + "/careers/roofing-sales-rep/" + url.search, 302);
    }

    return env.ASSETS.fetch(request);
  },
};
