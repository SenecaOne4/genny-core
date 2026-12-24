// genny-door-gate — the Quick Door's remote gate (Dec 16, 2026, Seneca's order).
// door.genny.site -> GENNYAuth OIDC (seneca-only) -> proxy to the Mac door.
// The door itself is untouched: this Worker only authenticates and proxies.
// Auth core ported faithfully from the proven genny-admin-test Worker.
// Origin: the Mac publishes its current tunnel hostname to D1 (kv.origin)
// authenticated by the shared door key; every proxied request also carries
// that key as X-Door-Key, and the Mac-side gate proxy refuses without it.
// Env: GENNY_AUTH_ISSUER, DOOR_OIDC_CLIENT_ID, DOOR_ALLOWED_SUB,
//      D1 binding DB (genny-door). Secrets: DOOR_OIDC_CLIENT_SECRET,
//      DOOR_SESSION_SECRET, DOOR_KEY.
const OIDC_SCOPES = "openid email profile";
const SESSION_COOKIE = "gd_session";
const TX_COOKIE = "gd_oidc_tx";
const SESSION_MAX_AGE = 8 * 3600;
const TX_MAX_AGE = 600;

function oidcIssuer(env) { return (env.GENNY_AUTH_ISSUER || "https://login.gennyauth.com").replace(/\/+$/, ""); }
function oidcClientId(env) { return env.DOOR_OIDC_CLIENT_ID || "genny-door"; }
function oidcRedirectUri(env, url) { return env.DOOR_REDIRECT_URI || `${url.origin}/auth/callback`; }
function oidcConfigured(env) { return Boolean(env.DOOR_OIDC_CLIENT_SECRET && env.DOOR_SESSION_SECRET); }
function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } }); }

function b64urlEncode(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function randomB64url(n) { return b64urlEncode(crypto.getRandomValues(new Uint8Array(n))); }
async function sha256B64url(str) { return b64urlEncode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str))); }
function timingSafeEqual(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
async function hmacKey(env) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(env.DOOR_SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function signPayload(env, obj) {
  const payload = b64urlEncode(new TextEncoder().encode(JSON.stringify(obj)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(sig)}`;
}
async function verifyPayload(env, value) {
  if (!value || typeof value !== "string") return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = value.slice(0, dot);
  let sig;
  try { sig = b64urlDecode(value.slice(dot + 1)); } catch { return null; }
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(env), sig, new TextEncoder().encode(payload));
  if (!ok) return null;
  try {
    const obj = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    if (!obj.exp || Date.now() > obj.exp) return null;
    return obj;
  } catch { return null; }
}
function cookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("=") || "");
  }
  return "";
}
function cookieHeader(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

let discoveryCache = { doc: null, issuer: "", fetchedAt: 0 };
async function getDiscovery(env) {
  const issuer = oidcIssuer(env);
  if (discoveryCache.doc && discoveryCache.issuer === issuer && Date.now() - discoveryCache.fetchedAt < 3600 * 1000) return discoveryCache.doc;
  const res = await fetch(`${issuer}/.well-known/openid-configuration`);
  if (!res.ok) throw new Error(`discovery_failed_${res.status}`);
  const doc = await res.json();
  if (doc.issuer !== issuer) throw new Error("discovery_issuer_mismatch");
  if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.userinfo_endpoint || !doc.jwks_uri) throw new Error("discovery_incomplete");
  discoveryCache = { doc, issuer, fetchedAt: Date.now() };
  return doc;
}

let jwksCache = { keys: null, uri: "", fetchedAt: 0 };
async function verifyIdToken(env, doc, idToken, expectedNonce) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw new Error("malformed_id_token");
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  if (header.alg !== "ES256") throw new Error("unsupported_id_token_alg");
  if (payload.iss !== oidcIssuer(env)) throw new Error("id_token_issuer_mismatch");
  if (payload.aud !== oidcClientId(env)) throw new Error("id_token_audience_mismatch");
  if (Date.now() / 1000 > (payload.exp || 0) + 5) throw new Error("id_token_expired");
  if (expectedNonce && payload.nonce !== expectedNonce) throw new Error("id_token_nonce_mismatch");
  if (!jwksCache.keys || jwksCache.uri !== doc.jwks_uri || Date.now() - jwksCache.fetchedAt > 3600 * 1000 || !jwksCache.keys.find((k) => k.kid === header.kid)) {
    const res = await fetch(doc.jwks_uri);
    if (!res.ok) throw new Error(`jwks_failed_${res.status}`);
    jwksCache = { keys: (await res.json()).keys || [], uri: doc.jwks_uri, fetchedAt: Date.now() };
  }
  const jwk = jwksCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("no_matching_jwks_key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error("id_token_signature_invalid");
  return payload;
}

async function handleAuthRoute(request, env, url) {
  const path = url.pathname;
  if (path === "/auth/status") {
    if (!oidcConfigured(env)) return json({ mode: "oidc", authenticated: false, sub: null, error: "oidc_not_configured" });
    const sess = await verifyPayload(env, cookieValue(request, SESSION_COOKIE));
    return json({ mode: "oidc", authenticated: Boolean(sess && sess.sub), sub: sess?.sub || null });
  }
  if (path === "/auth/logout") {
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": cookieHeader(SESSION_COOKIE, "", 0) } });
  }
  if (!oidcConfigured(env)) return json({ error: "oidc_not_configured" }, 503);
  if (path === "/auth/login") {
    let doc;
    try { doc = await getDiscovery(env); } catch (e) { return json({ error: "oidc_discovery_failed", detail: String(e?.message || e) }, 502); }
    const verifier = randomB64url(32);
    const tx = { state: randomB64url(24), nonce: randomB64url(24), verifier, exp: Date.now() + TX_MAX_AGE * 1000 };
    const authUrl = new URL(doc.authorization_endpoint);
    authUrl.searchParams.set("client_id", oidcClientId(env));
    authUrl.searchParams.set("redirect_uri", oidcRedirectUri(env, url));
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", OIDC_SCOPES);
    authUrl.searchParams.set("state", tx.state);
    authUrl.searchParams.set("nonce", tx.nonce);
    authUrl.searchParams.set("code_challenge", await sha256B64url(verifier));
    authUrl.searchParams.set("code_challenge_method", "S256");
    return new Response(null, { status: 302, headers: { Location: authUrl.toString(), "Set-Cookie": cookieHeader(TX_COOKIE, await signPayload(env, tx), TX_MAX_AGE) } });
  }
  if (path === "/auth/callback") {
    const clearTx = cookieHeader(TX_COOKIE, "", 0);
    const fail = (msg, status = 400) => new Response(`<!doctype html><meta charset="utf-8"><title>GENNY Door — sign-in failed</title><h1>Sign-in failed</h1><p>${msg}</p><p><a href="/">Back to the door</a></p>`, { status, headers: { "content-type": "text/html", "Set-Cookie": clearTx } });
    const errorParam = url.searchParams.get("error");
    if (errorParam) return fail(`GENNYAuth returned an error: ${errorParam}`);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return fail("Missing code or state in the GENNYAuth callback.");
    const tx = await verifyPayload(env, cookieValue(request, TX_COOKIE));
    if (!tx || !tx.verifier || !timingSafeEqual(tx.state || "", state)) return fail("Unknown, expired, or mismatched sign-in session. Please try again.");
    let doc;
    try { doc = await getDiscovery(env); } catch (e) { return fail(`GENNYAuth discovery failed: ${e?.message || e}`, 502); }
    const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: oidcRedirectUri(env, url), code_verifier: tx.verifier });
    const tokenRes = await fetch(doc.token_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + btoa(`${oidcClientId(env)}:${env.DOOR_OIDC_CLIENT_SECRET}`) },
      body: form.toString(),
    });
    if (!tokenRes.ok) return fail(`GENNYAuth token exchange failed (${tokenRes.status}).`, 502);
    const tokenJson = await tokenRes.json();
    let claims;
    try { claims = await verifyIdToken(env, doc, tokenJson.id_token, tx.nonce); }
    catch (e) { return fail(`ID token verification failed: ${e?.message || e}`, 401); }
    if (!claims.sub) return fail("GENNYAuth ID token has no subject.", 401);
    const uiRes = await fetch(doc.userinfo_endpoint, { headers: { authorization: `Bearer ${tokenJson.access_token}` } });
    if (!uiRes.ok) return fail(`GENNYAuth userinfo failed (${uiRes.status}).`, 502);
    const ui = await uiRes.json();
    if (ui.sub !== claims.sub) return fail("GENNYAuth userinfo subject does not match the ID token.", 401);
    const allowedSub = env.DOOR_ALLOWED_SUB || "seneca";
    if (claims.sub !== allowedSub) return fail("This GENNYAuth account is not the door's owner.", 403);
    const now = Date.now();
    const sess = { sub: claims.sub, email: ui.email || claims.email || null, name: ui.name || claims.name || null, iat: now, exp: now + SESSION_MAX_AGE * 1000 };
    const headers = new Headers({ Location: "/" });
    headers.append("Set-Cookie", cookieHeader(SESSION_COOKIE, await signPayload(env, sess), SESSION_MAX_AGE));
    headers.append("Set-Cookie", clearTx);
    return new Response(null, { status: 302, headers });
  }
  return json({ error: "not_found" }, 404);
}

async function proxyToDoor(request, env, url) {
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k = ?").bind("origin").first();
  const origin = row?.v || null;
  if (!origin) return json({ error: "door_origin_offline", fix: "The Mac door tunnel has not published an origin. Check the Mac." }, 503);
  const target = new URL(url.pathname + url.search, origin);
  const headers = new Headers(request.headers);
  headers.delete("x-door-key");
  headers.delete("cookie");
  headers.set("x-door-key", env.DOOR_KEY);
  headers.set("host", target.host);
  const init = { method: request.method, headers, redirect: "manual" };
  if (!["GET", "HEAD"].includes(request.method)) init.body = request.body;
  let resp;
  try { resp = await fetch(target.toString(), init); }
  catch (e) { return json({ error: "door_origin_unreachable", detail: String(e?.message || e) }, 502); }
  const respHeaders = new Headers(resp.headers);
  respHeaders.delete("set-cookie");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: respHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The Mac publishes its tunnel origin here, keyed — never session-gated.
    if (url.pathname === "/internal/origin" && request.method === "PUT") {
      if (!timingSafeEqual(request.headers.get("x-door-key") || "", env.DOOR_KEY || "")) return json({ error: "unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      if (!body.origin || !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(body.origin)) return json({ error: "bad_origin" }, 400);
      await env.DB.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("origin", body.origin).run();
      return json({ ok: true });
    }
    if (url.pathname.startsWith("/auth/")) return handleAuthRoute(request, env, url);
    const sess = await verifyPayload(env, cookieValue(request, SESSION_COOKIE));
    if (!sess || !sess.sub) {
      if (url.pathname.startsWith("/api/")) return json({ error: "unauthorized", fix: "Sign in with GENNYAuth at /auth/login" }, 401);
      return new Response(null, { status: 302, headers: { Location: "/auth/login" } });
    }
    return proxyToDoor(request, env, url);
  },
};
