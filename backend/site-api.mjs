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

async function currentUser(request, env) {
  if (!env.DB) return null;
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  try {
    const row = await env.DB.prepare(
      "SELECT s.user_id, u.email, u.stripe_customer_id FROM shipsite_sessions s JOIN shipsite_users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?",
    ).bind(hash, Math.floor(Date.now() / 1000)).first();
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
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  // The module's column names beside the original ones, so a session created
  // by this direct login is valid for both code paths.
  await env.DB.prepare("INSERT INTO shipsite_sessions (id, token, token_hash, user_id, user_sub, email, user_email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(`s_${hex(8)}`, tokenHash, tokenHash, user.id, user.id, email, email, now, now + SESSION_SECONDS).run();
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
  return String(env.STRIPE_TEST_WEBHOOK_SECRET ?? env.PAYMENT_TEST_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET ?? "").trim();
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

// Fallback session routes, used while the platform auth module
// (lib/shipsite-auth.mjs) is unbound. Same contract it serves: sessions in
// shipsite_sessions keyed by the SHA-256 hex of the shipsite_session cookie
// token (token_hash; the token column holds the same hash), expires_at as
// epoch seconds or an ISO string.
function sessionHash(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
async function sessionMe(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token || !env.DB) return json(401, { signedIn: false });
  let row = null;
  try { row = await env.DB.prepare("SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?").bind(sessionHash(token)).first(); } catch { row = null; }
  const expMs = row ? (typeof row.expires_at === "number" ? Number(row.expires_at) * 1000 : Date.parse(String(row.expires_at))) : NaN;
  if (!row || !Number.isFinite(expMs) || expMs <= Date.now()) return json(401, { signedIn: false });
  let tier = "free";
  let subscribed = false;
  try {
    const prow = await env.DB.prepare("SELECT tier, status FROM shipsite_plans WHERE user_id = ?").bind(String(row.user_sub ?? "")).first();
    if (prow && prow.status === "active") { tier = String(prow.tier); subscribed = true; }
  } catch { /* no plan row: free */ }
  const email = String(row.user_email ?? "");
  return json(200, {
    signedIn: true,
    user: { email, name: email ? email.split("@")[0] : "", picture: "" },
    plan: tier,
    subscription: subscribed,
  });
}
async function sessionLogout(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (token && env.DB) {
    try { await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ? OR token = ?").bind(sessionHash(token), sessionHash(token)).run(); } catch { /* nothing to delete */ }
  }
  const headers = new Headers({ "cache-control": "no-store" });
  headers.append("set-cookie", setCookie(request, SESSION_COOKIE, "", 0));
  headers.append("set-cookie", setCookie(request, "shipsite_session_hint", "", 0));
  if (wantsJson(request)) {
    headers.set("content-type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }
  headers.set("location", `${origin(request, env)}/`);
  return new Response(null, { status: 303, headers });
}

/**
 * The price catalog the checkout charges with, read from the one var the
 * environment sets (PAYMENT_PRICE_CATALOG, a JSON object mapping tier id →
 * billing period "month" | "year" | "one_time" → provider price id). Empty
 * or missing means nothing is sold: every checkout request is rejected, and
 * /api/pay/status reports an empty catalog from the same source.
 */
function priceCatalog(env) {
  const raw = String(env.PAYMENT_PRICE_CATALOG ?? "").trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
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
  const tier = text(url.searchParams.get("plan") ?? url.searchParams.get("tier"), 40);
  const period = text(url.searchParams.get("period"), 20) || "month";
  if (!["month", "year", "one_time"].includes(period)) return json(400, { error: "wrong_interval" });
  const entry = priceCatalog(env)[tier];
  if (!entry) return json(400, { error: "unknown_plan" });
  const price = String(entry[period] ?? "").trim();
  if (!/^price_[A-Za-z0-9]+$/.test(price)) return json(400, { error: "missing_price" });
  const subscription = period !== "one_time";
  let customer = user.stripeCustomerId;
  if (!customer) {
    const made = await stripe(env, "POST", "customers", { email: user.email, "metadata[user_id]": user.userId });
    if (made.status >= 400) return json(502, { error: "payment_provider_error" });
    customer = made.body.id;
    await env.DB.prepare("UPDATE shipsite_users SET stripe_customer_id = ? WHERE id = ?").bind(customer, user.userId).run();
  }
  const site = origin(request, env);
  // An opaque order bound to the buyer before redirect: a return or webhook
  // joins back to exactly this checkout through metadata[order_id].
  const orderId = `ord_${hex(8)}`;
  await env.DB.prepare("INSERT OR IGNORE INTO shipsite_orders (id, user_id, tier, period, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)")
    .bind(orderId, user.userId, tier, subscription ? "subscription" : "one_time", Math.floor(Date.now() / 1000)).run();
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
    "metadata[order_id]": orderId,
    success_url: `${site}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/pricing/?checkout=cancelled`,
  };
  if (subscription) {
    params["subscription_data[metadata][user_id]"] = user.userId;
    params["subscription_data[metadata][tier]"] = tier;
    params["subscription_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID ?? "";
    params["subscription_data[metadata][shipsite_tier_id]"] = tier;
    params["subscription_data[metadata][order_id]"] = orderId;
  } else {
    params["payment_intent_data[metadata][shipsite_project_id]"] = env.SHIPSITE_PROJECT_ID ?? "";
    params["payment_intent_data[metadata][shipsite_tier_id]"] = tier;
    params["payment_intent_data[metadata][order_id]"] = orderId;
  }
  const made = await stripe(env, "POST", "checkout/sessions", params);
  if (made.status >= 400 || !made.body.url) return json(502, { error: "payment_provider_error" });
  return redirect(made.body.url);
}

async function keepOrder(env, session) {
  if (!env.DB || !session?.id) return;
  const meta = session.metadata ?? {};
  // The opaque order persisted before redirect carries the row; a session
  // without one (older checkouts) keys the row by the checkout session id.
  const orderId = String(meta.order_id ?? session.id);
  await env.DB.prepare("INSERT INTO shipsite_orders (id, user_id, tier, period, status, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status")
    .bind(orderId, meta.user_id ?? session.client_reference_id ?? "", meta.tier ?? meta.shipsite_tier_id ?? "", session.mode ?? "", "paid", Math.floor(Date.now() / 1000)).run();
}
async function keepSubscription(env, subscriptionId, fallback = {}) {
  if (!env.DB || !subscriptionId) return;
  const { status, body } = await stripe(env, "GET", `subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (status >= 400) return;
  const userId = body.metadata?.user_id ?? fallback.user_id ?? "";
  const tier = body.metadata?.tier ?? body.metadata?.shipsite_tier_id ?? fallback.tier ?? "";
  if (!userId || !tier) return;
  const active = body.status === "active" || body.status === "trialing" || body.status === "past_due";
  await env.DB.prepare(
    "INSERT INTO shipsite_plans (user_id, tier, status, stripe_subscription_id, renews_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, status = excluded.status, stripe_subscription_id = excluded.stripe_subscription_id, renews_at = excluded.renews_at",
  ).bind(userId, tier, active ? "active" : "cancelled", subscriptionId, active ? body.current_period_end : null).run();
}

/**
 * Stripe fulfillment for an ALREADY VERIFIED event. /api/pay/webhook calls it
 * after checking Stripe-Signature; /api/pay/relay calls it after
 * handleShipsiteRelay has verified the platform relay signature. No secret or
 * signature check happens in here. Unrelated event types are acknowledged
 * without side effects. Duplicate deliveries (same Stripe event id, from
 * either path) are recorded once in shipsite_processed_events and skipped.
 * Returns { received: true } only after the DB writes commit, and false when
 * a write fails so the caller answers an error and Stripe retries.
 */
export async function fulfillStripeEvent(event, env) {
  const type = String(event?.type ?? "");
  const data = event?.data?.object ?? {};
  const eventId = String(event?.id ?? "");
  try {
    if (eventId && env.DB) {
      const seen = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_processed_events (id, created_at) VALUES (?, ?)")
        .bind(eventId, Math.floor(Date.now() / 1000)).run();
      if ((seen?.meta?.changes ?? 1) === 0) return { received: true, duplicate: true };
    }
    if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
      // An unpaid session stays pending: nothing is granted until payment settles.
      if (data.payment_status !== "paid") return { received: true, pending: true };
      await keepOrder(env, data);
      if (data.subscription) await keepSubscription(env, data.subscription, { user_id: data.metadata?.user_id, tier: data.metadata?.tier ?? data.metadata?.shipsite_tier_id });
    } else if (type === "customer.subscription.updated") {
      await keepSubscription(env, data.id);
    } else if (type === "customer.subscription.deleted") {
      if (env.DB) await env.DB.prepare("UPDATE shipsite_plans SET status = 'cancelled', renews_at = NULL WHERE stripe_subscription_id = ?").bind(String(data.id)).run();
    } else if (type === "invoice.paid" && data.subscription) {
      await keepSubscription(env, data.subscription);
    } else if (type === "charge.refunded" && env.DB) {
      const orderId = String(data.metadata?.order_id ?? "");
      const sessionId = String(data.metadata?.session_id ?? data.metadata?.checkout_session_id ?? "");
      if (orderId) await env.DB.prepare("UPDATE shipsite_orders SET status = 'refunded' WHERE id = ?").bind(orderId).run();
      else if (sessionId) await env.DB.prepare("UPDATE shipsite_orders SET status = 'refunded' WHERE id = ?").bind(sessionId).run();
    }
  } catch (error) {
    console.error(`fulfillment-failed:${type}: ${error?.message ?? error}`);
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
  const out = await fulfillStripeEvent(event, env);
  if (out === false) return json(500, { error: "fulfillment_failed" });
  return json(200, out ?? { received: true });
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
    else if (path === "/api/auth/me" && method === "GET") response = await sessionMe(request, env);
    else if (path === "/api/auth/logout" && (method === "POST" || method === "GET")) response = await sessionLogout(request, env);
    else if (path === "/api/pay/checkout" && (method === "GET" || method === "POST")) response = await checkout(request, env);
    else if (path === "/api/pay/return" && method === "GET") response = await payReturn(request, env);
    else if (path === "/api/pay/webhook" && method === "POST") response = await webhook(request, env);
    else if (path === "/api/pay/plan" && method === "GET") response = json(200, await currentPlan(request, env, config));
    else if (path === "/api/pay/portal" && method === "GET") response = await portal(request, env);
    else if (path === "/api/pay/status" && method === "GET") {
      const key = stripeKey(env);
      // The price ids checkout actually charges with, from the same catalog
      // source checkout resolves prices from (owner-accounts.md).
      const catalog = priceCatalog(env);
      const products = [];
      for (const [tier, periods] of Object.entries(catalog)) {
        for (const [period, price] of Object.entries(periods ?? {})) {
          if (/^price_[A-Za-z0-9]+$/.test(String(price))) products.push({ tier, period, price });
        }
      }
      response = json(200, { keysBound: Boolean(key), mode: /^r?[sk]_live_/.test(key) ? "live" : "test", project: env.SHIPSITE_PROJECT_ID ?? null, products });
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
