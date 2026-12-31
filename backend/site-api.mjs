// The site's /api routes (approved backend contract: sign-in with Google,
// Stripe checkout and webhook, the contact form and events). worker.mjs hands
// every /api request here before it serves a page.
import crypto from "node:crypto";

const SESSION_COOKIE = "shipsite_session";
const OAUTH_COOKIE = "shipsite_oauth";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const hex = (bytes) => crypto.randomBytes(bytes).toString("hex");

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const redirect = (location, headers = {}) =>
  new Response(null, { status: 302, headers: { location, "cache-control": "no-store", ...headers } });
const noContent = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
const form = (obj) => Object.entries(obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v ?? ""))}`).join("&");
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const wantsJson = (request) =>
  (request.headers.get("accept") ?? "").includes("application/json") || request.headers.get("x-requested-with") === "fetch";

function secure(response, env) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  if (env.SHIPSITE_ENVIRONMENT !== "preview") response.headers.set("X-Frame-Options", "DENY");
  return response;
}

function parseCookies(request) {
  const out = {};
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at <= 0) continue;
    try { out[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1).trim()); } catch { /* skip a malformed pair */ }
  }
  return out;
}

const setCookie = (request, name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;

// Per-isolate rate limit: enough for one form and one sign-in probe, and
// keyed on the QA visit header when a QA browser sends one.
const buckets = new Map();
function limited(key, limit, windowMs) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    if (buckets.size > 5000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
    buckets.set(key, { count: 1, reset: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}
const visitor = (request) =>
  request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "unknown";

const origin = (request, env) =>
  env.SHIPSITE_ENVIRONMENT === "production" && env.NEXT_PUBLIC_SITE_URL
    ? String(env.NEXT_PUBLIC_SITE_URL).replace(/\/$/, "")
    : new URL(request.url).origin;

/** A same-site page path ("/", "/pricing/"), never an outside URL. */
function safeReturnTo(value) {
  const path = text(value, 400);
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/api/") ? path : "/";
}

// ---- Accounts ----------------------------------------------------------------

const signInReady = (env) => Boolean(String(env.GOOGLE_CLIENT_ID ?? "").trim() && String(env.GOOGLE_CLIENT_SECRET ?? "").trim());

const HINT_COOKIE = "shipsite_session_hint";

async function currentUser(request, env) {
  if (!env.DB) return null;
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  try {
    const row = await env.DB.prepare(
      "SELECT s.user_sub AS user_id, s.user_email AS email, u.stripe_customer_id FROM shipsite_sessions s LEFT JOIN shipsite_users u ON u.id = s.user_sub WHERE s.token_hash = ? AND s.expires_at > ?",
    ).bind(hash, new Date().toISOString()).first();
    return row ? { userId: row.user_id, email: row.email, stripeCustomerId: row.stripe_customer_id ?? "" } : null;
  } catch {
    return null;
  }
}

async function signInRedirect(request, env) {
  if (!signInReady(env)) {
    if (wantsJson(request)) return json(409, { error: "google_auth_not_configured" });
    return redirect(`${origin(request, env)}/?sign_in=google_auth_not_configured`);
  }
  const url = new URL(request.url);
  const state = hex(16);
  const verifier = hex(32);
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const ticket = Buffer.from(JSON.stringify({ state, verifier, return_to: safeReturnTo(url.searchParams.get("return_to")) })).toString("base64url");
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.search = new URLSearchParams({
    client_id: String(env.GOOGLE_CLIENT_ID).trim(),
    redirect_uri: `${origin(request, env)}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  if (limited(`signin:${visitor(request)}`, 20, 60_000)) return json(429, { error: "rate_limited" });
  return redirect(target.toString(), { "set-cookie": setCookie(request, OAUTH_COOKIE, ticket, 600) });
}

async function signInCallback(request, env) {
  const url = new URL(request.url);
  const code = text(url.searchParams.get("code"), 600);
  const state = text(url.searchParams.get("state"), 80);
  let ticket = null;
  try { ticket = JSON.parse(Buffer.from(parseCookies(request)[OAUTH_COOKIE] ?? "", "base64url").toString("utf8")); } catch { ticket = null; }
  const drop = { "set-cookie": setCookie(request, OAUTH_COOKIE, "", 0) };
  if (!code || !ticket || !ticket.state || ticket.state !== state) return json(400, { error: "invalid_state_or_code" }, drop);
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form({
      code,
      client_id: String(env.GOOGLE_CLIENT_ID ?? "").trim(),
      client_secret: String(env.GOOGLE_CLIENT_SECRET ?? "").trim(),
      redirect_uri: `${origin(request, env)}/api/auth/google/callback`,
      grant_type: "authorization_code",
      code_verifier: ticket.verifier,
    }),
  });
  if (!tokenRes.ok) return json(400, { error: "invalid_state_or_code" }, drop);
  const tokens = await tokenRes.json();
  let email = "";
  try {
    const claims = JSON.parse(Buffer.from(String(tokens.id_token).split(".")[1], "base64url").toString("utf8"));
    if (claims.email_verified !== false) email = String(claims.email ?? "").toLowerCase();
  } catch { email = ""; }
  if (!email || !env.DB) return json(400, { error: "invalid_state_or_code" }, drop);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("INSERT INTO shipsite_users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING")
    .bind(`u_${hex(8)}`, email, now).run();
  const user = await env.DB.prepare("SELECT id FROM shipsite_users WHERE email = ?").bind(email).first();
  const token = crypto.randomBytes(32).toString("base64url");
  await env.DB.prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), crypto.createHash("sha256").update(token).digest("hex"), user.id, email, new Date((now + SESSION_SECONDS) * 1000).toISOString()).run();
  return redirect(`${origin(request, env)}${safeReturnTo(ticket.return_to)}`, { "set-cookie": setCookie(request, SESSION_COOKIE, token, SESSION_SECONDS) });
}

// ---- Payments ----------------------------------------------------------------

function stripeKey(env) {
  const live = String(env.STRIPE_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "").trim();
  const test = String(env.STRIPE_TEST_SECRET_KEY ?? env.PAYMENT_TEST_SECRET_KEY ?? "").trim();
  return env.SHIPSITE_ENVIRONMENT === "production" ? live : test || live;
}
function webhookSecret(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") return String(env.STRIPE_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET ?? "").trim();
  return String(env.STRIPE_TEST_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET ?? "").trim();
}

async function stripe(env, method, path, params) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { authorization: `Bearer ${stripeKey(env)}`, "content-type": "application/x-www-form-urlencoded" },
    body: params ? form(params) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

/** The limits the pricing contract gives each tier (lib/site-config.json). */
function tiersWithLimits(node, found = []) {
  if (Array.isArray(node)) for (const item of node) tiersWithLimits(item, found);
  else if (node && typeof node === "object") {
    if ("swaps_per_month" in node) found.push(node);
    for (const value of Object.values(node)) tiersWithLimits(value, found);
  }
  return found;
}
function limitsFor(config, tier) {
  const all = tiersWithLimits(config);
  const match = all.find((t) => t.id === tier || t.tier === tier || t.name === tier) ?? all.find((t) => t.id === "free") ?? {};
  // The pricing page's own numbers, used when the config lists no limits.
  const stated = {
    free: { swaps_per_month: 30, faces_per_run: 1, photos_per_batch: 1, max_export_px: 1024, queue: "local" },
    pro: { swaps_per_month: 300, faces_per_run: 5, photos_per_batch: 10, max_export_px: 2048, queue: "priority" },
    studio: { swaps_per_month: 2000, faces_per_run: 10, photos_per_batch: 50, max_export_px: 4096, queue: "priority" },
  };
  const base = stated[String(tier).toLowerCase()] ?? stated.free;
  const n = (key) => (Number.isFinite(Number(match[key])) ? Number(match[key]) : base[key]);
  return { swaps_per_month: n("swaps_per_month"), faces_per_run: n("faces_per_run"), photos_per_batch: n("photos_per_batch"), max_export_px: n("max_export_px"), queue: match.queue ? String(match.queue) : base.queue };
}

async function currentPlan(request, env, config) {
  const user = await currentUser(request, env);
  let row = null;
  if (user) {
    try { row = await env.DB.prepare("SELECT tier, status, renews_at FROM shipsite_plans WHERE user_id = ?").bind(user.userId).first(); } catch { row = null; }
  }
  const tier = row && row.status === "active" ? row.tier : "free";
  return { tier, limits: limitsFor(config, tier), renews_at: row && row.status === "active" && row.renews_at ? new Date(Number(row.renews_at) * 1000).toISOString() : null };
}

async function checkout(request, env) {
  if (!stripeKey(env)) return json(503, { error: "payment_not_connected" });
  const url = new URL(request.url);
  const user = await currentUser(request, env);
  if (!user) {
    const back = `/api/pay/checkout${url.search}`;
    if (wantsJson(request)) return json(401, { error: "not_signed_in" });
    return redirect(`${url.origin}/api/auth/google/start?return_to=${encodeURIComponent(back)}`);
  }
  const price = text(url.searchParams.get("price"), 80);
  const tier = text(url.searchParams.get("tier"), 40);
  if (!/^price_[A-Za-z0-9]+$/.test(price)) return json(400, { error: "missing_price" });
  const subscription = url.searchParams.get("period") !== "one_time";
  let customer = user.stripeCustomerId;
  if (!customer) {
    const made = await stripe(env, "POST", "customers", { email: user.email, "metadata[user_id]": user.userId });
    if (made.status >= 400) return json(502, { error: "payment_provider_error" });
    customer = made.body.id;
    await env.DB.prepare("UPDATE shipsite_users SET stripe_customer_id = ? WHERE id = ?").bind(customer, user.userId).run();
  }
  const site = origin(request, env);
  const params = {
    customer,
    "line_items[0][price]": price,
    mode: subscription ? "subscription" : "payment",
    client_reference_id: user.userId,
    "metadata[user_id]": user.userId,
    "metadata[tier]": tier,
    "metadata[project]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[shipsite_tier_id]": tier,
    "metadata[order_id]": "{CHECKOUT_SESSION_ID}",
    success_url: `${site}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/pricing/?checkout=cancelled`,
  };
  if (subscription) {
    params["subscription_data[metadata][user_id]"] = user.userId;
    params["subscription_data[metadata][tier]"] = tier;
    params["subscription_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID ?? "";
    params["subscription_data[metadata][shipsite_tier_id]"] = tier;
    params["subscription_data[metadata][order_id]"] = "{CHECKOUT_SESSION_ID}";
  } else {
    params["payment_intent_data[metadata][user_id]"] = user.userId;
    params["payment_intent_data[metadata][tier]"] = tier;
    params["payment_intent_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID ?? "";
    params["payment_intent_data[metadata][shipsite_tier_id]"] = tier;
    params["payment_intent_data[metadata][order_id]"] = "{CHECKOUT_SESSION_ID}";
  }
  const made = await stripe(env, "POST", "checkout/sessions", params);
  if (made.status >= 400 || !made.body.url) return json(502, { error: "payment_provider_error" });
  return redirect(made.body.url);
}

async function keepOrder(env, session, status = "paid") {
  if (!env.DB || !session?.id) return;
  const meta = session.metadata ?? {};
  await env.DB.prepare("INSERT OR IGNORE INTO shipsite_orders (id, user_id, tier, period, status, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(session.id, meta.user_id ?? session.client_reference_id ?? "", meta.tier ?? meta.shipsite_tier_id ?? "", session.mode ?? "", status, Math.floor(Date.now() / 1000)).run();
}
async function keepSubscription(env, subscriptionId, fallback = {}) {
  if (!env.DB || !subscriptionId) return;
  const { status, body } = await stripe(env, "GET", `subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (status >= 400) return;
  const userId = body.metadata?.user_id ?? fallback.user_id ?? "";
  const tier = body.metadata?.tier ?? fallback.tier ?? "";
  if (!userId || !tier) return;
  const active = body.status === "active" || body.status === "trialing" || body.status === "past_due";
  await env.DB.prepare(
    "INSERT INTO shipsite_plans (user_id, tier, status, stripe_subscription_id, renews_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, status = excluded.status, stripe_subscription_id = excluded.stripe_subscription_id, renews_at = excluded.renews_at",
  ).bind(userId, tier, active ? "active" : "cancelled", subscriptionId, active ? body.current_period_end : null).run();
}

// Shared fulfillment for an ALREADY VERIFIED Stripe event: /api/pay/webhook
// (after its Stripe-Signature check) and the Shipsite relay (after
// handleShipsiteRelay's OWNER_RELAY_SECRET check) both call it. No signature
// or relay-secret check here. One Stripe event id is processed once across
// both paths (shipsite_relay_events), and the order insert is idempotent by
// order id, so duplicate and cross-path callbacks cannot double-grant.
export async function fulfillStripeEvent(event, env) {
  const type = String(event?.type ?? "");
  const data = event?.data?.object ?? {};
  try {
    if (env.DB && event?.id) {
      const seen = await env.DB.prepare("SELECT 1 AS x FROM shipsite_relay_events WHERE event_id = ?").bind(String(event.id)).first();
      if (seen) return { received: true };
    }
    if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
      if (data.payment_status && data.payment_status !== "paid") {
        await keepOrder(env, data, "pending");
      } else {
        await keepOrder(env, data);
        if (data.subscription) await keepSubscription(env, data.subscription, { user_id: data.metadata?.user_id, tier: data.metadata?.tier ?? data.metadata?.shipsite_tier_id });
      }
    } else if (type === "customer.subscription.updated") {
      await keepSubscription(env, data.id);
    } else if (type === "customer.subscription.deleted") {
      if (env.DB) await env.DB.prepare("UPDATE shipsite_plans SET status = 'cancelled', renews_at = NULL WHERE stripe_subscription_id = ?").bind(String(data.id)).run();
    } else if (type === "invoice.paid" && data.subscription) {
      await keepSubscription(env, data.subscription);
    } else if (type === "charge.refunded" && env.DB) {
      const sessionId = String(data.metadata?.session_id ?? data.metadata?.checkout_session_id ?? "");
      if (sessionId) await env.DB.prepare("UPDATE shipsite_orders SET status = 'refunded' WHERE id = ?").bind(sessionId).run();
    }
    if (env.DB && event?.id) {
      await env.DB.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id, type, order_id, created_at_ms) VALUES (?, ?, ?, ?)")
        .bind(String(event.id), type, data.id ? String(data.id) : "", Date.now()).run();
    }
  } catch (error) {
    console.error(`fulfill-stripe-failed:${type}: ${error?.message ?? error}`);
    return false;
  }
  return { received: true };
}

async function webhook(request, env) {
  const secret = webhookSecret(env);
  const header = request.headers.get("stripe-signature") ?? "";
  const timestamp = /(?:^|,)\s*t=(\d+)/.exec(header)?.[1] ?? "";
  const given = /(?:^|,)\s*v1=([0-9a-f]+)/.exec(header)?.[1] ?? "";
  const payload = await request.text();
  if (!secret || !given || !timestamp) return json(400, { error: "invalid signature" });
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return json(400, { error: "invalid signature" });
  let event = {};
  try { event = JSON.parse(payload); } catch { return json(400, { error: "invalid signature" }); }
  const done = await fulfillStripeEvent(event, env);
  if (!done) return json(500, { error: "fulfillment_failed" });
  return json(200, { received: true });
}

async function payReturn(request, env) {
  const url = new URL(request.url);
  const sessionId = text(url.searchParams.get("session_id"), 120);
  if (!sessionId) return json(400, { error: "missing session_id" });
  if (stripeKey(env)) {
    const { status, body } = await stripe(env, "GET", `checkout/sessions/${encodeURIComponent(sessionId)}`);
    if (status < 400) {
      await keepOrder(env, body);
      if (body.subscription) await keepSubscription(env, body.subscription, { user_id: body.metadata?.user_id, tier: body.metadata?.tier });
    }
  }
  return redirect(`${origin(request, env)}/pricing/?checkout=complete`);
}

async function portal(request, env) {
  if (!stripeKey(env)) return json(503, { error: "payment_not_connected" });
  const url = new URL(request.url);
  const user = await currentUser(request, env);
  const buyer = user?.stripeCustomerId;
  if (!user || !buyer) {
    if (wantsJson(request)) return json(401, { error: "not a known buyer" });
    return redirect(`${url.origin}/api/auth/google/start?return_to=${encodeURIComponent("/pricing/")}`);
  }
  const { status, body } = await stripe(env, "POST", "billing_portal/sessions", { customer: buyer, return_url: `${origin(request, env)}/pricing/` });
  if (status >= 400 || !body.url) return json(502, { error: "payment_provider_error" });
  return redirect(body.url);
}

// ---- Contact and events ------------------------------------------------------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function contact(request, env) {
  if (!env.DB) return json(503, { error: "store_not_connected" });
  if (limited(`contact:${visitor(request)}`, 5, 10 * 60_000)) return json(429, { error: "rate_limited" });
  let body = {};
  try { body = await request.json(); } catch { return json(400, { error: "invalid input" }); }
  const name = text(body.name, 120);
  const email = text(body.email, 200);
  const message = text(body.message, 5000);
  const page = text(body.page, 200);
  if (!EMAIL.test(email) || message.length < 10 || !safeReturnTo(page)) return json(400, { error: "invalid input" });
  const payload = { name, email, message };
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, name, email, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(`msg_${hex(8)}`, page, JSON.stringify(payload), name, email, message, new Date().toISOString()).run();
  return json(200, { ok: true });
}

// Live proof only. Counts come from consented output_showcase rows in the last 7 days;
// a missing table or an empty window is an honest zero, never a typed number.
async function conversionProof(request, env, config) {
  if (limited(`proof:${visitor(request)}`, 60, 60_000)) return json(429, { error: "rate_limited" });
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  let results = 0;
  let reviews = 0;
  if (env.DB) {
    try {
      const rows = await env.DB.prepare(
        "SELECT props FROM shipsite_events WHERE name = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 200",
      ).bind("output_showcase", since).all();
      for (const row of rows?.results ?? []) {
        let props = {};
        try { props = JSON.parse(row.props || "{}"); } catch { props = {}; }
        if (String(props.consent ?? "") !== "yes") continue;
        results += 1;
        if (typeof props.comment === "string" && props.comment.trim()) reviews += 1;
      }
    } catch (error) {
      console.error(`proof-read-failed:${error?.message ?? error}`);
    }
  }
  // Reviews and showcase stay off. The 7-day count is live only when the switch says so.
  const proof = config?.conversion?.proof ?? {};
  const usageLive = proof.usage === "live";
  return json(200, {
    proof: {
      usage: usageLive ? "live" : "off",
      testimonials: proof.testimonials === "live" ? "live" : "off",
      showcase: proof.showcase === "live" ? "live" : "off",
    },
    usage: usageLive ? { results_7d: results, consented_outputs_7d: results } : null,
    testimonials: [],
    showcase: [],
    hidden_outputs: reviews,
    refund_url: "/refund/",
  });
}

async function events(request, env) {
  let body = null;
  try { body = await request.json(); } catch { body = null; }
  const name = text(body?.name, 80);
  if (!name || !env.DB) return noContent();
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, sid, name, path, props, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(`evt_${hex(8)}`, text(body?.sid, 80), name, safeReturnTo(body?.path ?? "/"), JSON.stringify(body?.props ?? {}).slice(0, 8000), new Date().toISOString()).run();
  } catch (error) {
    console.error(`event-store-failed:${error?.message ?? error}`);
  }
  return noContent();
}

// ---- Router ------------------------------------------------------------------

export async function handleApi(request, env, config) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;
  let response;
  try {
    if (path === "/api/auth/config" && method === "GET") {
      if (limited(`authcfg:${visitor(request)}`, 60, 60_000)) response = json(429, { error: "rate_limited" });
      else response = json(200, { sign_in_ready: signInReady(env) });
    } else if (path === "/api/auth/google/start" && method === "GET") response = await signInRedirect(request, env);
    else if (path === "/api/auth/google/callback" && method === "GET") response = await signInCallback(request, env);
    else if (path === "/api/auth/me" && method === "GET") {
      const user = await currentUser(request, env);
      if (!user) {
        response = json(401, { signedIn: false });
      } else {
        const plan = await currentPlan(request, env, config);
        const tier = plan?.tier ?? "free";
        response = json(200, { signedIn: true, user: { email: user.email ?? null, name: user.email ? String(user.email).split("@")[0] : null, picture: null }, plan: tier, subscription: tier !== "free" });
      }
    } else if (path === "/api/auth/logout" && method === "POST") {
      const token = parseCookies(request)[SESSION_COOKIE];
      if (token && env.DB) {
        try { await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(crypto.createHash("sha256").update(token).digest("hex")).run(); } catch { /* nothing to delete */ }
      }
      const cookieHeaders = new Headers({ "content-type": "application/json; charset=utf-8" });
      cookieHeaders.append("set-cookie", setCookie(request, SESSION_COOKIE, "", 0));
      cookieHeaders.append("set-cookie", setCookie(request, HINT_COOKIE, "", 0));
      if (wantsJson(request)) {
        response = new Response(JSON.stringify({ ok: true }), { status: 200, headers: cookieHeaders });
      } else {
        response = new Response(null, { status: 303, headers: { location: `${origin(request, env)}/`, "set-cookie": cookieHeaders.getSetCookie().join(", ") } });
      }
    } else if (path === "/api/pay/checkout" && method === "GET") response = await checkout(request, env);
    else if (path === "/api/pay/return" && method === "GET") response = await payReturn(request, env);
    else if (path === "/api/pay/webhook" && method === "POST") response = await webhook(request, env);
    else if (path === "/api/pay/plan" && method === "GET") response = json(200, await currentPlan(request, env, config));
    else if (path === "/api/pay/portal" && method === "GET") response = await portal(request, env);
    else if (path === "/api/pay/status" && method === "GET") {
      const key = stripeKey(env);
      response = json(200, { keysBound: Boolean(key), mode: /^r?[sk]_live_/.test(key) ? "live" : "test", project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
    } else if (path === "/api/_site/contact" && method === "POST") response = await contact(request, env);
    else if (path === "/api/_site/events" && method === "POST") response = await events(request, env);
    else if (path === "/api/conversion-proof" && method === "GET") response = await conversionProof(request, env, config);
    else response = json(404, { error: "not_found" });
  } catch (error) {
    console.error(`api-failed:${path}: ${error?.message ?? error}`);
    response = json(500, { error: "server_error" });
  }
  return secure(response, env);
}
