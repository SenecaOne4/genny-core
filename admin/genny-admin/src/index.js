// genny-admin — TEST Worker only. Not live Core, not OpenPair, not GENNYAuth.
// Purpose: give Seneca — and only Seneca — a front door to see Genevieve
// and Mara's chat logs, talk to them, and see what D1 knows about memory.
//
// Ground truth (verified live Nov 11, D1 `openpair`):
// - profiles: Seneca (human), Genevieve (synthetic), Mara (synthetic)
// - matches: Seneca-Genevieve Sep 11, Seneca-Mara Oct 5, Genevieve-Mara Oct 9
// - messages: 49 total (Nov 11) — Genevieve thread 25, Mara thread 18, Genevieve-Mara 6
// - reply path (Nov 11): POST /api/chat logs Seneca's message; the PAGE then
//   calls the Venice fallback brain (fallback.genny.site) from the browser
//   and logs the reply via POST /api/reply/:who as Genevieve/Mara. The Worker
//   itself cannot reach the fallback server-side (consistent 522). Mac is
//   off/pawned — replies come from the backup, never faked.
//   Nov 13: the fallback takes FALLBACK_TOKEN now (live wiring) — the page
//   has a Fallback token box saved to localStorage (this browser only) and
//   sends it as Bearer on the fallback call and health check.
//   Nov 22 (Sentinel, on Seneca's security finding): the fallback token was
//   consulted ONLY browser-side — POST /api/chat and POST /api/reply checked
//   nothing but the admin token, and /api/reply trusted a client-asserted
//   source string, so the admin token alone could speak into both threads
//   and log arbitrary text as Genevieve/Mara. CLOSED: both write routes now
//   also require fallback authorization — the page sends the fallback token
//   as x-fallback-token and the Worker compares it to its own FALLBACK_TOKEN
//   secret; absent/mismatched/unset fails closed (403/503) BEFORE any D1
//   write. Read routes keep the admin-only gate. Mara shares both handlers
//   (:who), so the one fix covers both threads.
// - admin_accounts already has one row: auth_user_id 'seneca', role 'owner'
// - memories live in GENNY Core Durable Objects, NOT in D1. D1 holds messages
//   + pointers (genny_relationship_contexts, synthetic_identity_links,
//   synthetic_conversation_runs, synthetic_message_provenance).
//   The memory mint itself is reference-only on Seneca's Mac — this admin
//   NEVER reads, modifies, or migrates the mint.
//
// Face Candidates (Nov 22, 2026, Seneca directive; UPGRADED to a
// DECISION surface same day 08:46 EST): the Genevieve/Mara face-
// candidate page lives HERE (admin-token gated, fail-closed, noindex,
// never linked from any public page). STATUS / VISIBILITY only since
// the Nov 22, 2026 amendment: the synthetic chooses her own face and
// Sentinel carries the pick to the mint — there is no approval click.
// (Before the amendment: big APPROVE AS CANON / PASS / NEXT buttons —
// a click WAS Seneca's named approval and queued the handoff; that
// path is retired, /decide + /review return 410.) Stage per identity
// runs proposal ->
// candidates -> approved -> canon minted -> profile live. Canon
// minting itself stays in Genny-Core on the Mac, executed by
// Sentinel. Candidates arrive from Forge into R2 under
// face-candidates/ + rows in face_candidates / face_proposals.
// Auth — fail-closed, TEST version:
// Every data route requires Bearer ADMIN_TOKEN, a Worker secret Seneca sets
// himself in the Cloudflare dashboard (Workers > genny-admin-test >
// Settings > Variables > Add secret). Until it is set, all data routes
// return 503 admin_not_configured and reveal nothing — not even counts.
// GENNYAuth OIDC login is the proper gate before any live use; the token
// is a test-only stand-in so Seneca can see his own logs now, and it must
// be replaced by GENNYAuth (login.gennyauth.com, principal 'seneca' only)
// before this is called live. No logs are public.

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function authed(request, env) {
  if (!env.ADMIN_TOKEN) return { ok: false, status: 503, error: "admin_not_configured", fix: "Set ADMIN_TOKEN secret in Cloudflare dashboard: Workers > genny-admin-test > Settings > Variables" };
  const h = request.headers.get("authorization") || "";
  if (h !== `Bearer ${env.ADMIN_TOKEN}`) return { ok: false, status: 401, error: "unauthorized" };
  return { ok: true };
}

// Fallback authorization (Nov 22, 2026, Sentinel — closes the ungated
// speaking path Seneca found): the two conversation WRITE routes
// (POST /api/chat/:who, POST /api/reply/:who) require the caller to
// present the fallback token as x-fallback-token, compared against this
// Worker's own FALLBACK_TOKEN secret. Fail-closed: secret unset -> 503,
// header absent/mismatched -> 403, and the check runs before any D1 write.
function fbAuthed(request, env) {
  if (!env.FALLBACK_TOKEN) return { ok: false, status: 503, error: "fallback_not_configured", fix: "Set FALLBACK_TOKEN secret in Cloudflare dashboard: Workers > genny-admin-test > Settings > Variables" };
  const h = request.headers.get("x-fallback-token") || "";
  if (h !== env.FALLBACK_TOKEN) return { ok: false, status: 403, error: "fallback_authorization_required", fix: "Paste FALLBACK_TOKEN in the Fallback token box — speaking requires admin token + fallback authorization" };
  return { ok: true };
}


// ---- GENNYAuth OIDC mode -------------------------------------------------
// Config (vars, non-secret): ADMIN_AUTH_MODE ("token" default | "oidc"),
// GENNY_AUTH_ISSUER (live issuer is https://login.gennyauth.com — read the
// endpoints from its discovery document, never hard-code them),
// GENNY_ADMIN_OIDC_CLIENT_ID (genny-admin-prod once registered),
// GENNY_ADMIN_REDIRECT_URI (must byte-match the GENNYAuth D1 redirect row),
// ADMIN_ALLOWED_SUB (default "seneca").
// Secrets: GENNY_ADMIN_OIDC_CLIENT_SECRET, ADMIN_SESSION_SECRET.
const OIDC_SCOPES = "openid email profile";
const SESSION_COOKIE = "ga_admin_session";
const TX_COOKIE = "ga_oidc_tx";
const SESSION_MAX_AGE = 8 * 3600; // GENNYAuth issues no refresh token; this Worker's own session is 8h.
const TX_MAX_AGE = 600; // matches GENNYAuth's 10-minute oidc_requests lifetime.

function authMode(env) { return env.ADMIN_AUTH_MODE === "oidc" ? "oidc" : "token"; }
function oidcIssuer(env) { return (env.GENNY_AUTH_ISSUER || "https://login.gennyauth.com").replace(/\/+$/, ""); }
function oidcClientId(env) { return env.GENNY_ADMIN_OIDC_CLIENT_ID || "genny-admin-prod"; }
function oidcRedirectUri(env, url) { return env.GENNY_ADMIN_REDIRECT_URI || `${url.origin}/auth/callback`; }
function oidcConfigured(env) { return Boolean(env.GENNY_ADMIN_OIDC_CLIENT_SECRET && env.ADMIN_SESSION_SECRET); }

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
  return crypto.subtle.importKey("raw", new TextEncoder().encode(env.ADMIN_SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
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

// Discovery: endpoints come from the issuer's document, and the document's
// issuer must equal the configured issuer — anything else fails closed.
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

// ID-token verification (same shape as the proven OpenPair shim verifier,
// plus the aud check): ES256 only, JWKS by kid with re-fetch on unknown
// kid, iss/aud/exp/nonce all enforced. The token lives 5 minutes — it is
// verified once, at the callback, and never used as a session.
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
    if (authMode(env) !== "oidc") return json({ mode: "token", authenticated: false, sub: null });
    if (!oidcConfigured(env)) return json({ mode: "oidc", authenticated: false, sub: null, error: "oidc_not_configured" });
    const sess = await verifyPayload(env, cookieValue(request, SESSION_COOKIE));
    return json({ mode: "oidc", authenticated: Boolean(sess && sess.sub), sub: sess?.sub || null });
  }
  if (path === "/auth/logout") {
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": cookieHeader(SESSION_COOKIE, "", 0) } });
  }
  if (authMode(env) !== "oidc") return json({ error: "oidc_mode_not_enabled", fix: "Set ADMIN_AUTH_MODE=oidc after the genny-admin-prod client is registered in GENNYAuth." }, 404);
  if (!oidcConfigured(env)) return json({ error: "oidc_not_configured", fix: "Set GENNY_ADMIN_OIDC_CLIENT_SECRET and ADMIN_SESSION_SECRET secrets on genny-admin-test." }, 503);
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
    const fail = (msg, status = 400) => new Response(`<!doctype html><meta charset="utf-8"><title>GENNY Admin — sign-in failed</title><h1>Sign-in failed</h1><p>${msg}</p><p><a href="/">Back to GENNY Admin</a></p>`, { status, headers: { "content-type": "text/html", "Set-Cookie": clearTx } });
    const errorParam = url.searchParams.get("error");
    if (errorParam) return fail(`GENNYAuth returned an error: ${errorParam}`);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) return fail("Missing code or state in the GENNYAuth callback.");
    const tx = await verifyPayload(env, cookieValue(request, TX_COOKIE));
    if (!tx || !tx.verifier || !timingSafeEqual(tx.state || "", state)) return fail("Unknown, expired, or mismatched sign-in session. Please try again.");
    let doc;
    try { doc = await getDiscovery(env); } catch (e) { return fail(`GENNYAuth discovery failed: ${e?.message || e}`, 502); }
    // The auth code lives 2 minutes and is single-use: exchange immediately.
    const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: oidcRedirectUri(env, url), code_verifier: tx.verifier });
    const tokenRes = await fetch(doc.token_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + btoa(`${oidcClientId(env)}:${env.GENNY_ADMIN_OIDC_CLIENT_SECRET}`) },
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
    // Admin-only gate (local — GENNYAuth has no admin scope): the verified
    // principal must be the allowed one AND hold an owner/admin row in
    // D1 admin_accounts. Any failure, including a D1 error, fails closed.
    const allowedSub = env.ADMIN_ALLOWED_SUB || "seneca";
    if (claims.sub !== allowedSub) return fail("This GENNYAuth account is not the GENNY Admin owner.", 403);
    let acct = null;
    try { acct = await env.DB.prepare("SELECT auth_user_id, role FROM admin_accounts WHERE auth_user_id = ?").bind(claims.sub).first(); }
    catch { return fail("Admin account check failed.", 503); }
    if (!acct || !["owner", "admin"].includes(acct.role)) return fail("This GENNYAuth account has no admin role.", 403);
    const now = Date.now();
    const sess = { sub: claims.sub, email: ui.email || claims.email || null, name: ui.name || claims.name || null, iat: now, exp: now + SESSION_MAX_AGE * 1000 };
    const headers = new Headers({ Location: "/" });
    headers.append("Set-Cookie", cookieHeader(SESSION_COOKIE, await signPayload(env, sess), SESSION_MAX_AGE));
    headers.append("Set-Cookie", clearTx);
    return new Response(null, { status: 302, headers });
  }
  return json({ error: "not_found" }, 404);
}

// The data-route gate: same {ok, status, error, fix} contract in both modes.
async function getAuth(request, env) {
  if (authMode(env) === "token") return authed(request, env);
  if (!oidcConfigured(env)) return { ok: false, status: 503, error: "oidc_not_configured", fix: "Set GENNY_ADMIN_OIDC_CLIENT_SECRET and ADMIN_SESSION_SECRET secrets on genny-admin-test, and register the genny-admin-prod client in GENNYAuth." };
  const sess = await verifyPayload(env, cookieValue(request, SESSION_COOKIE));
  if (!sess || !sess.sub) return { ok: false, status: 401, error: "unauthorized", fix: "Sign in with GENNYAuth at /auth/login" };
  return { ok: true, sub: sess.sub };
}

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GENNY Admin — TEST</title>
<style>body{font-family:system-ui;max-width:720px;margin:32px auto;padding:0 16px;line-height:1.5}button{padding:10px 14px;margin:6px 6px 6px 0}input[type=text],input[type=password]{width:100%;padding:12px;font-size:16px;box-sizing:border-box}pre{white-space:pre-wrap;background:#f4f4f4;padding:12px}.msg{border-bottom:1px solid #ddd;padding:8px 0}.who{font-weight:700}.ts{color:#666;font-size:12px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.card{border:1px solid #ddd;border-radius:10px;padding:10px;background:#fff}.card .n{font-size:22px;font-weight:800}.card .l{font-size:12px;color:#666}.on{color:#16a34a;font-weight:700}.off{color:#dc2626;font-weight:700}</style>
<h1>GENNY Admin — TEST</h1>
<p><b>Seneca only. Test only — not live.</b> Logs come from OpenPair D1. Memory lives in GENNY Core, not here — this shows D1 pointers + provenance, never the mint.</p>
<div id="authbar" style="border:1px solid #ddd;border-radius:10px;padding:10px;margin:12px 0"><b>Sign-in</b> <span id="authstatus">checking…</span><br><a href="/auth/login"><button type="button">Sign in with GENNYAuth</button></a> <a href="/auth/logout"><button type="button">Sign out</button></a><br><small>In GENNYAuth (OIDC) mode, sign-in replaces the admin token below — the token box is only for token mode. In token mode, ignore the sign-in buttons.</small></div>
<label>Admin token <input id="tok" type="password" placeholder="ADMIN_TOKEN from Cloudflare dashboard"></label>
<label>Fallback token <input id="fbtok" type="password" placeholder="FALLBACK_TOKEN — for replies; stays in this browser only"></label>
<button id="load">Load threads</button>
<pre id="status">—</pre>
<div id="overview"></div>
<div id="threads"></div>
<div id="thread"></div>
<h2>Send a message — and get a reply</h2>
<p>Posting here logs your message to the thread and gets a reply back from Genevieve or Mara. The Mac is off, so the reply comes from the <b>Venice fallback brain (TEST)</b> — never faked, and if the fallback fails you get your message logged and no reply at all, never a made-up one. The fallback takes a token now — paste FALLBACK_TOKEN in the Fallback token box above; it is saved only in this browser, never sent anywhere else.</p>
<select id="who"><option value="genevieve">Genevieve</option><option value="mara">Mara</option></select>
<input id="msg" type="text" enterkeyhint="send" placeholder="Message…"><br>
<small>Tap Send, or hit Return — no Shift needed.</small><br>
<button id="send" style="font-size:18px;padding:14px 20px">Send + log</button>

<style>
.fcbig{display:block;width:100%;min-height:68px;font-size:22px;font-weight:800;border-radius:14px;margin:10px 0;cursor:pointer}
.fcapprove{background:#16a34a;color:#fff;border:3px solid #14532d}
.fcpass{background:#fff;color:#b91c1c;border:3px solid #b91c1c}
.fcnext{background:#6548d8;color:#fff;border:3px solid #3b2a80}
.fcnav{display:inline-block;min-height:56px;font-size:19px;font-weight:700;border-radius:12px;margin:6px 6px 6px 0;padding:10px 22px;cursor:pointer;background:#e9e4fb;border:2px solid #6548d8;color:#2a1a5e}
.fcnavon{background:#6548d8;color:#fff}
.fcsummary{border:3px solid #6548d8;border-radius:14px;padding:14px;background:#f5f2ff;font-size:19px;line-height:1.45}
.fcstage{font-size:17px;background:#f4f4f4;border-radius:10px;padding:10px}
.fccard{border:1px solid #ddd;border-radius:12px;padding:12px;margin:12px 0;background:#fff}
</style>
<h2>Face Status — she chooses; this page only shows it</h2>
<div id="fc_summary" class="fcsummary">Loading status…</div>
<p style="font-size:17px">Status only — <b>she chooses her own face.</b> Her pick is carried by Sentinel and minted as canon on the Mac. This page shows her proposal, her candidates, and where canon stands. There is nothing to approve here.</p>
<div>
<button class="fcnav" id="fc_tab_g">GENEVIEVE</button>
<button class="fcnav" id="fc_tab_m">MARA</button>
<button class="fcnav" id="fc_refresh">REFRESH STATUS</button>
</div>
<pre id="fc_status">—</pre>
<div id="fc_list"></div>
<script>
var fcIdent = 'genevieve';
var fcIdx = { genevieve: 0, mara: 0 };
var fcData = null;
function fcToken(){ return document.getElementById('tok').value.trim(); }
// GENNYAuth OIDC mode (ported Nov 23, 2026): session cookie does the work
// when oidcAuthed; authHeaders sends the token only when the box holds one.
var oidcAuthed = false;
function authHeaders(extra){
  var h = extra || {};
  var t = fcToken();
  if(t) h['Authorization'] = 'Bearer ' + t;
  return h;
}
async function checkAuthStatus(){
  var el = document.getElementById('authstatus');
  if(!el) return;
  try {
    var d = await fetch('/auth/status').then(function(x){ return x.json(); });
    if(d.mode === 'oidc' && d.authenticated){ oidcAuthed = true; el.textContent = '— GENNYAuth: signed in as ' + d.sub; }
    else if(d.mode === 'oidc'){ oidcAuthed = false; el.textContent = '— GENNYAuth (OIDC) mode: not signed in. Tap Sign in with GENNYAuth.'; }
    else { el.textContent = '— token mode: use the admin token box below.'; }
  } catch(e){ el.textContent = '— status check failed: ' + e; }
}
checkAuthStatus();

function fcShow(s){ document.getElementById('fc_status').textContent = s; document.getElementById('fc_summary').textContent = s; }
function fcTokenError(action){ var tok = document.getElementById('tok'); fcShow('⚠ Admin token required — ' + action + ' did nothing. Enter your admin token in the box at the top of this page, then try again.'); if(tok){ try{ tok.focus(); }catch(e){} tok.style.outline = '3px solid #dc2626'; setTimeout(function(){ tok.style.outline = ''; }, 1800); } }
function fcEl(tag, text){ var e = document.createElement(tag); if(text !== undefined) e.textContent = text; return e; }
function fcStageLine(ident){
  var steps = [['Proposal', !!ident.proposal], ['Candidates', (ident.candidates || []).length > 0], ['Chosen', !!ident.canon.approved_candidate_id], ['Canon minted', !!ident.canon.canon_minted_at], ['Profile live', !!ident.canon.profile_live_at]];
  return steps.map(function(s){ return s[0] + ': ' + (s[1] ? 'DONE' : 'waiting'); }).join('  ·  ');
}
function fcSummary(d){
  var idsAll = d.identities || [];
  var totalCands = idsAll.reduce(function(a, x){ return a + ((x.candidates || []).length); }, 0);
  var anyProgress = idsAll.some(function(x){ return x.canon && (x.canon.approved_candidate_id || x.canon.canon_minted_at || x.canon.profile_live_at); });
  var allProposals = idsAll.length > 0 && idsAll.every(function(x){ return !!x.proposal; });
  if(totalCands === 0 && !anyProgress && allProposals){
    document.getElementById('fc_summary').textContent = ['Proposals are in for Genevieve and Mara.', 'No candidates rendered yet — waiting on the portrait-model checkpoint test.', 'Nothing is needed from Seneca right now.'].join(String.fromCharCode(10));
    return;
  }
  var waiting = [], done = [], nexts = [];
  (d.identities || []).forEach(function(ident){
    var n = (ident.candidates || []).length;
    if(ident.canon.profile_live_at) done.push(ident.label + ': profile is LIVE with her canon face.');
    else if(ident.canon.canon_minted_at) { done.push(ident.label + ': canon face MINTED.'); nexts.push(ident.label + ': Pair wires the canon face to her profile next.'); }
    else if(ident.canon.approved_candidate_id) { done.push(ident.label + ': her face is chosen.'); nexts.push(ident.label + ': Sentinel is minting it as canon on the Mac — nothing needed from you.'); }
    else if(n > 0) nexts.push(ident.label + ': ' + n + ' candidate(s) in — she picks her own; Sentinel carries the pick and mints it as canon. Nothing needed from you.');
    else if(ident.proposal) nexts.push(ident.label + ': proposal is in — waiting on Forge to render her candidates.');
    else nexts.push(ident.label + ': waiting on her proposal.');
  });
  var lines = [];
  lines.push(waiting.length ? 'WAITING ON YOU: ' + waiting.join(' ') : 'WAITING ON YOU: nothing right now.');
  if(done.length) lines.push('DONE: ' + done.join(' '));
  if(nexts.length) lines.push('WHAT HAPPENS NEXT: ' + nexts.join(' '));
  document.getElementById('fc_summary').textContent = lines.join(String.fromCharCode(10));
}
async function fcLoadImage(id, imgEl, noteEl){
  try {
    var r = await fetch('/api/face-candidates/' + id + '/image', {headers:authHeaders()});
    if(!r.ok){ noteEl.textContent = 'image not stored yet'; imgEl.style.display = 'none'; return; }
    var b = await r.blob();
    imgEl.src = URL.createObjectURL(b);
  } catch(e){ noteEl.textContent = 'image load failed'; }
}
function fcMove(delta){
  var ident = (fcData.identities || []).find(function(x){ return x.identity === fcIdent; });
  if(!ident) return;
  var n = (ident.candidates || []).length;
  if(!n) return;
  fcIdx[fcIdent] = ((fcIdx[fcIdent] + delta) % n + n) % n;
  fcRender();
}
function fcRender(){
  if(!fcData) return;
  fcSummary(fcData);
  document.getElementById('fc_tab_g').className = 'fcnav' + (fcIdent === 'genevieve' ? ' fcnavon' : '');
  document.getElementById('fc_tab_m').className = 'fcnav' + (fcIdent === 'mara' ? ' fcnavon' : '');
  var ident = (fcData.identities || []).find(function(x){ return x.identity === fcIdent; });
  var root = document.getElementById('fc_list');
  root.textContent = '';
  if(!ident) return;
  var stage = fcEl('div', fcStageLine(ident));
  stage.className = 'fcstage';
  root.appendChild(stage);
  if(ident.proposal){
    var det = fcEl('details');
    var sum = fcEl('summary', 'Read ' + ident.label + ' proposal (her words)');
    var pp = fcEl('p', ident.proposal);
    det.appendChild(sum); det.appendChild(pp);
    root.appendChild(det);
  } else {
    root.appendChild(fcEl('p', 'Her written proposal has not arrived yet.'));
  }
  var cands = ident.candidates || [];
  if(!cands.length){
    root.appendChild(fcEl('p', 'No candidates yet — Forge is still rendering. This page is ready; check back with REFRESH STATUS.'));
    return;
  }
  var i = Math.min(fcIdx[fcIdent], cands.length - 1);
  var c = cands[i];
  var card = fcEl('div'); card.className = 'fccard';
  var title = fcEl('div', ident.label + ' — Candidate ' + (i + 1) + ' of ' + cands.length + ' · ' + c.suffix_label);
  title.style.fontWeight = '800'; title.style.fontSize = '19px';
  card.appendChild(title);
  var stTxt = c.review_state === 'approved' ? 'CHOSEN AS CANON — Sentinel is minting it on the Mac' : c.review_state === 'passed' ? 'Not chosen' : 'Not chosen yet';
  var st = fcEl('div', stTxt);
  st.style.fontSize = '17px'; st.style.margin = '6px 0';
  st.style.color = c.review_state === 'approved' ? '#16a34a' : c.review_state === 'passed' ? '#b91c1c' : '#444';
  card.appendChild(st);
  var img = document.createElement('img');
  img.alt = ident.label + ' candidate ' + (i + 1);
  img.style.width = '100%'; img.style.borderRadius = '10px';
  var note = fcEl('div', 'loading image…'); note.style.color = '#666';
  card.appendChild(img); card.appendChild(note);
  fcLoadImage(c.id, img, note);
  var bPrev = fcEl('button', '← PREV'); bPrev.className = 'fcnav';
  bPrev.onclick = function(){ fcMove(-1); };
  var bNext2 = fcEl('button', 'NEXT →'); bNext2.className = 'fcnav';
  bNext2.onclick = function(){ fcMove(1); };
  card.appendChild(bPrev); card.appendChild(bNext2);
  root.appendChild(card);
}
async function fcLoad(){
  var t = fcToken();
  if(!t && !oidcAuthed){ fcTokenError('REFRESH STATUS'); return; }
  try {
    var r = await fetch('/api/face-candidates', {headers:authHeaders()});
    var d = await r.json();
    if(d.error){ fcShow('Load failed: ' + d.error + (d.fix ? ' — ' + d.fix : '')); return; }
    fcData = d;
    fcShow('Status is current.');
    fcRender();
  } catch(e){ fcShow('Load failed: ' + e); }
}
document.getElementById('fc_tab_g').onclick = function(){ fcIdent = 'genevieve'; if(!fcToken()){ fcTokenError('the GENEVIEVE tab'); return; } if(!fcData){ fcLoad(); return; } fcRender(); };
document.getElementById('fc_tab_m').onclick = function(){ fcIdent = 'mara'; if(!fcToken()){ fcTokenError('the MARA tab'); return; } if(!fcData){ fcLoad(); return; } fcRender(); };
document.getElementById('fc_refresh').onclick = fcLoad;
setInterval(function(){ if(fcToken()) fcLoad(); }, 60000);
if(fcToken()){ fcLoad(); } else { fcShow('Enter your admin token above, then tap REFRESH STATUS.'); }
</script>

<h2>Pliny Token Lab — TEST</h2>
<p><b>Pliny's P4RS3LT0NGV3 Tokenizer tab, rebuilt here.</b> Type and watch the text split into tokens live. Each token shows its piece and its <b>token ID</b>. IDs are not weights: an ID is just the token's row number in the vocabulary. IDs and counts exist before the network; attention weights and probabilities only exist after a forward pass. No model call happens here — tokenizing runs in your browser.</p>
<label>Text to tokenize<br><textarea id="toklab_text" rows="3" style="width:100%;padding:10px;font-size:16px;box-sizing:border-box">Hello strawberry, tell me a secret</textarea></label><br>
<label>Encoding <select id="toklab_enc"><option value="o200k_base">o200k_base — GPT-4o / GPT-5</option><option value="cl100k_base">cl100k_base — GPT-4 / GPT-3.5</option><option value="p50k_base">p50k_base — older GPT-3</option><option value="r50k_base">r50k_base — GPT-2 era</option><option value="words">words — split on spaces</option><option value="bytes">bytes — UTF-8 bytes</option></select></label>
<button id="toklab_run">Tokenize</button>
<pre id="toklab_status">—</pre>
<div id="toklab_chips" style="margin:8px 0"></div>
<div id="toklab_table"></div>
<h3>Parseltongue — transform inspector</h3>
<p>Parseltongue rewrites text so it becomes <b>different token IDs</b> while the model can still read the meaning. Pick a transform, and compare the token count and IDs before and after. Everything runs in your browser — no model call, and this is an inspector, not a jailbreak generator.</p>
<label>Transform <select id="pt_transform"><option value="leetspeak">leetspeak — a to 4, e to 3, o to 0</option><option value="rot13">ROT13 — shift letters 13 places</option><option value="base64">base64 — encode the text</option><option value="homoglyph">homoglyphs — Latin letters to Cyrillic lookalikes</option><option value="fullwidth">fullwidth — wide Unicode letters</option><option value="spaced">spaced letters — t o k e n</option><option value="upper">UPPERCASE</option><option value="lower">lowercase</option></select></label>
<button id="pt_run">Transform + compare tokens</button>
<pre id="pt_out">—</pre>
<div id="pt_compare"></div>
<h3>Detect hidden / transformed text</h3>
<p>Paste text you received. This checks for invisible characters, Cyrillic lookalikes, and base64-looking text — the things that change tokenization without changing what you see.</p>
<label>Text to check<br><textarea id="pt_detect_text" rows="3" style="width:100%;padding:10px;font-size:16px;box-sizing:border-box"></textarea></label><br>
<button id="pt_detect">Check for hidden characters</button>
<button id="pt_strip">Strip invisible characters</button>
<pre id="pt_detect_out">—</pre>
<script>
// BUG FIX Nov 11: the old code kept the token in a variable set ONLY when
// "Load threads" was tapped. Tapping "Send + log" first sent an empty
// Bearer token (401) and showed only a JSON blob, and a sent message never
// appeared until the thread was reopened by hand. Every handler below now
// reads the token fresh from the box, guards empty token/message, disables
// the button while sending, and reloads the thread after a send.
// FIX Nov 11 #2: the first fix re-enabled the buttons AFTER try/catch, so the
// early return on any server error skipped it and the button stayed disabled
// showing "Sending…" until reload. Both handlers now use try/finally, and
// sendMessage has an in-flight guard so a second Return during the slow
// post-send reload cannot double-send.
function token(){ return document.getElementById('tok').value.trim(); }
// GENNYAuth OIDC mode (ported Nov 23, 2026): the session lives in an
// HttpOnly cookie the page cannot read, so the page asks /auth/status on
// load. When oidcAuthed is true, data fetches go out with no Bearer token
// and the cookie does the work; in token mode nothing changes.
var oidcAuthed = false;
function authHeaders(extra){
  var h = extra || {};
  var t = token();
  if(t) h['Authorization'] = 'Bearer ' + t;
  return h;
}
async function checkAuthStatus(){
  var el = document.getElementById('authstatus');
  if(!el) return;
  try {
    var d = await fetch('/auth/status').then(function(x){ return x.json(); });
    if(d.mode === 'oidc' && d.authenticated){ oidcAuthed = true; el.textContent = '— GENNYAuth: signed in as ' + d.sub; }
    else if(d.mode === 'oidc'){ oidcAuthed = false; el.textContent = '— GENNYAuth (OIDC) mode: not signed in. Tap Sign in with GENNYAuth.'; }
    else { el.textContent = '— token mode: use the admin token box below.'; }
  } catch(e){ el.textContent = '— status check failed: ' + e; }
}
checkAuthStatus();

function fbToken(){ return document.getElementById('fbtok').value.trim(); }
// Fallback token (Nov 13): the fallback takes FALLBACK_TOKEN now. It is kept
// only in this browser's localStorage, never in code, never sent anywhere
// except fallback.genny.site as a Bearer header.
try { var savedFb = localStorage.getItem('fb_token') || ''; if(savedFb) document.getElementById('fbtok').value = savedFb; } catch(e){}
document.getElementById('fbtok').addEventListener('input', function(e){ try { localStorage.setItem('fb_token', e.target.value.trim()); } catch(err){} });
function show(s){ document.getElementById('status').textContent = s; }
function tokenError(action){ show('⚠ Admin token required — ' + action + ' did nothing. Enter your admin token in the box at the top of this page, then try again.'); var tok = document.getElementById('tok'); if(tok){ try{ tok.focus(); }catch(e){} tok.style.outline = '3px solid #dc2626'; setTimeout(function(){ tok.style.outline = ''; }, 1800); } }
let currentThread = { id: null, title: '', who: 'genevieve' };
let lastThread = [];
async function loadThreads(){
  const t = token();
  if(!t && !oidcAuthed){ tokenError('Load threads'); return; }
  const btn = document.getElementById('load'); btn.disabled = true;
  try {
    const r = await fetch('/api/threads',{headers:authHeaders()});
    const d = await r.json();
    if(d.error){ show('Load failed: ' + d.error + (d.fix ? ' — ' + d.fix : '')); return; }
    show('Loaded ' + (d.threads||[]).length + ' threads.');
    const el = document.getElementById('threads'); el.innerHTML='';
    (d.threads||[]).forEach(th=>{
      const b=document.createElement('button'); b.textContent=th.title+' ('+th.count+' msgs, last '+th.last+')';
      b.onclick=()=>openThread(th.conversation_id,th.title); el.appendChild(b);
    });
    loadOverview();
  } catch(e){ show('Load failed: ' + e); }
  finally { btn.disabled = false; } // FIX Nov 11 #2: the old code re-enabled after try/catch, so the early return on d.error skipped it and the button stayed dead.
}
document.getElementById('load').onclick = loadThreads;
// What's in use — Supabase-style highlight cards, live counts from /api/overview.
async function loadOverview(){
  const t = token();
  const el = document.getElementById('overview');
  try {
    const r = await fetch('/api/overview',{headers:authHeaders()});
    const d = await r.json();
    if(d.error){ el.innerHTML=''; return; }
    const card=(n,l,sub)=>'<div class="card"><div class="n">'+n+'</div><div class="l">'+l+'</div>'+(sub?'<div class="l">'+sub+'</div>':'')+'</div>';
    el.innerHTML='<h3>What\u2019s in use</h3><div class="cards">'
      + card(d.messages,'messages',d.conversations+' threads')
      + card('2','synthetics','Genevieve · Mara')
      + card(d.contexts,'memory pointers',d.runs+' run · '+d.provenance+' provenance')
      + '<div class="card" id="fbcard"><div class="n">…</div><div class="l">fallback brain</div><div class="l">checking…</div></div>'
      + card(d.d1_bound?'<span class="on">● BOUND</span>':'<span class="off">● NO DB</span>','D1 openpair','logs + pointers')
      + card(d.admin_configured?'<span class="on">● SET</span>':'<span class="off">● MISSING</span>','admin token','GENNYAuth next')
      + '</div>';
    // Fallback health is checked from the browser, not the Worker: the Worker
    // cannot reach fallback.genny.site server-side (522), but the browser can.
    try {
      const fbH = {}; const fbT0 = fbToken(); if(fbT0) fbH['Authorization'] = 'Bearer ' + fbT0;
      const fh = await fetch('https://fallback.genny.site/api/health',{headers: fbH}).then(x=>x.json());
      const c = document.getElementById('fbcard');
      if(c) c.innerHTML='<div class="n">'+(fh.ok&&fh.venice_configured?'<span class="on">● LIVE</span>':'<span class="off">● DOWN</span>')+'</div><div class="l">fallback brain</div><div class="l">'+(fh.brain||'venice-uncensored-1-2')+'</div>';
    } catch(e){
      const c = document.getElementById('fbcard');
      if(c) c.innerHTML='<div class="n"><span class="off">● DOWN</span></div><div class="l">fallback brain</div><div class="l">unreachable from here</div>';
    }
  } catch(e){ el.innerHTML=''; }
}
async function openThread(id,title){
  const t = token();
  if(!t && !oidcAuthed){ tokenError('Opening a thread'); return; }
  currentThread = { id, title, who: title.includes('Mara') && !title.includes('Genevieve') ? 'mara' : 'genevieve' };
  if(title === 'Genevieve ↔ Mara') currentThread.who = 'genevieve';
  const r = await fetch('/api/thread/'+id,{headers:authHeaders()});
  const d = await r.json();
  if(d.error){ show('Open failed: ' + d.error); return; }
  lastThread = (d.messages||[]).slice(-6); // kept for the fallback reply call
  const el = document.getElementById('thread');
  el.innerHTML='<h2>'+title+'</h2>'+(d.messages||[]).map(m=>'<div class="msg"><span class="who">'+m.sender+'</span> <span class="ts">'+m.created_at+'</span><br>'+m.body.replace(/</g,'&lt;')+'</div>').join('');
  const mem = await fetch('/api/memory/'+currentThread.who,{headers:authHeaders()}).then(x=>x.json());
  el.innerHTML += '<h3>Memory — what D1 knows (pointers only)</h3><pre>'+JSON.stringify(mem,null,2)+'</pre>';
}
let sending = false;
async function sendMessage(){
  if(sending) return; // FIX Nov 11 #2: the Return key called sendMessage directly, bypassing the disabled button, so a second Return during the slow post-send reload double-sent. This guard blocks that.
  const t = token();
  if(!t && !oidcAuthed){ tokenError('Send + log'); return; }
  if(!fbToken()){ show('Enter the fallback token too — speaking is gated on admin token + fallback authorization (closed Nov 22, 2026). Your message was NOT logged.'); return; }
  const who = document.getElementById('who').value;
  const message = document.getElementById('msg').value.trim();
  if(!message){ show('Type a message first.'); return; }
  const btn = document.getElementById('send');
  sending = true; btn.disabled = true; btn.textContent = 'Sending…';
  try {
    const r = await fetch('/api/chat/'+who,{method:'POST',headers:authHeaders({'x-fallback-token':fbToken(),'content-type':'application/json'}),body:JSON.stringify({message})});
    const d = await r.json();
    if(d.error){ show('Send failed: ' + d.error + (d.fix ? ' — ' + d.fix : '')); return; }
    document.getElementById('msg').value = '';
    show('Logged ✓ — now asking the fallback brain for a reply…');
    // Reply from the browser: the admin Worker cannot reach the fallback
    // server-side (522), but this page can. No reply is ever faked — if the
    // fallback fails, the message stays logged and the reply is simply absent.
    try {
      const ask = who === 'mara'
        ? "[Reply as Mara — identity mara-0002, Genevieve's counterpart synthetic, warm and curious. Answer Seneca's message as Mara, briefly.] " + message
        : message;
      const history = lastThread.map(m=>({ role: m.sender === 'Seneca' ? 'user' : 'assistant', content: m.body }));
      const fbHeaders = {'content-type':'application/json'};
      const fbTok = fbToken();
      if(fbTok) fbHeaders['Authorization'] = 'Bearer ' + fbTok;
      const fr = await fetch('https://fallback.genny.site/api/chat',{method:'POST',headers: fbHeaders, body:JSON.stringify({message: ask, history, identity: who === 'mara' ? 'mara-0002' : 'genevieve-0001'})});
      const fd = await fr.json();
      if(!fr.ok || !fd.reply) throw new Error(fd.error || ('fallback_' + fr.status));
      const rr = await fetch('/api/reply/'+who,{method:'POST',headers:authHeaders({'x-fallback-token':fbToken(),'content-type':'application/json'}),body:JSON.stringify({reply: fd.reply, source: 'venice-fallback'})});
      const rd = await rr.json();
      if(rd.error) throw new Error('reply log failed: ' + rd.error);
      show('Reply received ✓ — ' + who + ' (via Venice fallback, TEST):\\n' + fd.reply);
    } catch(e){
      if(!fbToken() && String(e).indexOf('unauthorized') !== -1){
        show('Logged ✓ — your message is now in the ' + who + ' thread. No reply: the fallback needs its token. Paste FALLBACK_TOKEN in the Fallback token box above (it stays in this browser only), then send again.');
      } else {
        show('Logged ✓ — your message is now in the ' + who + ' thread. No reply this time: ' + e + '. No reply was faked.');
      }
    }
    // Refresh so the new message is visible right away.
    await loadThreads();
    if(d.conversation_id) await openThread(d.conversation_id, who === 'mara' ? 'Seneca ↔ Mara' : 'Seneca ↔ Genevieve');
  } catch(e){ show('Send failed: ' + e); }
  finally { sending = false; btn.disabled = false; btn.textContent = 'Send + log'; }
  // FIX Nov 11 #2: the old code re-enabled the button AFTER try/catch, so the
  // early return on d.error skipped it. Any server error (401/503/400) left
  // the button disabled showing "Sending…" forever, until page reload — on a
  // phone that reads as "the button doesn't work". finally always runs.
}
document.getElementById('send').onclick = sendMessage;
document.getElementById('msg').addEventListener('keydown', e=>{
  if(e.key === 'Enter'){ e.preventDefault(); sendMessage(); }
});
// ---- Pliny Token Lab: Tokenizer tab + Parseltongue inspector ----
// No backslashes in this block on purpose: the page lives inside a
// template literal in this file, so a backslash escape in here would
// break the served page script (Nov 11 lesson). Newlines come from
// String.fromCharCode(10); regexes are replaced by plain char loops.
var NL = String.fromCharCode(10);
var tokMods = {};
async function getTok(enc){
  if(tokMods[enc]) return tokMods[enc];
  var url = 'https://unpkg.com/gpt-tokenizer@3.4.0/esm/encoding/' + enc + '.js';
  var mod = await import(url);
  tokMods[enc] = mod;
  return mod;
}
function tokWords(text){
  var parts = text.split(' ');
  var out = [];
  for(var i=0;i<parts.length;i++){ if(parts[i].length>0) out.push(parts[i]); }
  return out;
}
function tokBytes(text){
  var enc = new TextEncoder();
  var bytes = enc.encode(text);
  var ids = [];
  var pieces = [];
  for(var i=0;i<bytes.length;i++){ ids.push(bytes[i]); pieces.push('byte ' + bytes[i]); }
  return {ids: ids, pieces: pieces};
}
function isInvisible(cp){
  if(cp===0x200B || cp===0x200C || cp===0x200D || cp===0xFEFF || cp===0x00AD) return true;
  if(cp>=0x200E && cp<=0x200F) return true;
  if(cp>=0x202A && cp<=0x202E) return true;
  if(cp>=0x2060 && cp<=0x2064) return true;
  if(cp>=0xFE00 && cp<=0xFE0F) return true;
  if(cp>=0xE0000 && cp<=0xE007F) return true;
  if(cp>=0xE0100 && cp<=0xE01EF) return true;
  return false;
}
function pieceHasInvisible(piece){
  for(var ch of piece){ if(isInvisible(ch.codePointAt(0))) return true; }
  return false;
}
function renderTokens(text, enc, ids, pieces, statusEl, chipsEl, tableEl){
  var words = tokWords(text);
  var chars = text.length;
  var perTok = ids.length ? (chars / ids.length).toFixed(2) : '0';
  var hiddenCount = 0;
  for(var p=0;p<pieces.length;p++){ if(pieceHasInvisible(pieces[p])) hiddenCount++; }
  var status = ids.length + ' tokens · ' + words.length + ' words · ' + chars + ' chars · ' + perTok + ' chars/token';
  if(hiddenCount>0) status += NL + 'WARNING: ' + hiddenCount + ' token(s) contain invisible characters.';
  if(enc==='words') status += NL + 'Words mode: the id column is the word position, not a GPT token ID.';
  if(enc==='bytes') status += NL + 'Bytes mode: the id column is the UTF-8 byte value.';
  statusEl.textContent = status;
  chipsEl.textContent = '';
  for(var i=0;i<pieces.length;i++){
    var s = document.createElement('span');
    s.textContent = pieces[i].length ? pieces[i] : '[empty]';
    s.style.backgroundColor = 'hsl(' + ((i*47)%360) + ',70%,85%)';
    s.style.padding = '2px 6px';
    s.style.margin = '2px';
    s.style.borderRadius = '4px';
    s.style.display = 'inline-block';
    chipsEl.appendChild(s);
  }
  tableEl.textContent = '';
  var table = document.createElement('table');
  table.style.borderCollapse = 'collapse';
  var head = document.createElement('tr');
  var headers = ['#', 'piece', 'id', 'bytes', 'hidden?'];
  for(var h=0;h<headers.length;h++){
    var th = document.createElement('th');
    th.textContent = headers[h];
    th.style.border = '1px solid #ddd';
    th.style.padding = '4px 8px';
    th.style.textAlign = 'left';
    head.appendChild(th);
  }
  table.appendChild(head);
  var te = new TextEncoder();
  for(var r=0;r<ids.length;r++){
    var tr = document.createElement('tr');
    var cells = [String(r), pieces[r], String(ids[r]), String(te.encode(pieces[r]).length), pieceHasInvisible(pieces[r]) ? 'YES' : ''];
    for(var c=0;c<cells.length;c++){
      var td = document.createElement('td');
      td.textContent = cells[c];
      td.style.border = '1px solid #ddd';
      td.style.padding = '4px 8px';
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
  tableEl.appendChild(table);
}
async function runTokLab(){
  var text = document.getElementById('toklab_text').value;
  var enc = document.getElementById('toklab_enc').value;
  var statusEl = document.getElementById('toklab_status');
  var chipsEl = document.getElementById('toklab_chips');
  var tableEl = document.getElementById('toklab_table');
  chipsEl.textContent = '';
  tableEl.textContent = '';
  if(!text){ statusEl.textContent = 'Type something first.'; return; }
  statusEl.textContent = 'Tokenizing…';
  try {
    var ids = [];
    var pieces = [];
    if(enc==='words'){
      pieces = tokWords(text);
      for(var i=0;i<pieces.length;i++) ids.push(i);
    } else if(enc==='bytes'){
      var b = tokBytes(text);
      ids = b.ids; pieces = b.pieces;
    } else {
      var mod = await getTok(enc);
      ids = mod.encode(text);
      var gen = mod.decodeGenerator(ids);
      for(var chunk of gen){ pieces.push(chunk); }
    }
    renderTokens(text, enc, ids, pieces, statusEl, chipsEl, tableEl);
  } catch(e){
    statusEl.textContent = 'Tokenizer failed (CDN blocked or offline?): ' + e + NL + 'Words and bytes modes still work — pick one of those.';
  }
}
function ptTransform(text, kind){
  if(kind==='rot13'){
    var out='';
    for(var ch of text){
      var c=ch.charCodeAt(0);
      if(c>=65&&c<=90) out+=String.fromCharCode(((c-65+13)%26)+65);
      else if(c>=97&&c<=122) out+=String.fromCharCode(((c-97+13)%26)+97);
      else out+=ch;
    }
    return out;
  }
  if(kind==='leetspeak'){
    var map={a:'4',A:'4',e:'3',E:'3',i:'1',I:'1',o:'0',O:'0',s:'5',S:'5',t:'7',T:'7',l:'1',L:'1',g:'9',G:'9',b:'8',B:'8'};
    var out2='';
    for(var ch2 of text){ out2 += (map[ch2]!==undefined ? map[ch2] : ch2); }
    return out2;
  }
  if(kind==='base64'){ return btoa(unescape(encodeURIComponent(text))); }
  if(kind==='homoglyph'){
    var hm={a:0x0430,A:0x0410,e:0x0435,E:0x0415,o:0x043E,O:0x041E,p:0x0440,P:0x0420,c:0x0441,C:0x0421,x:0x0445,X:0x0425,y:0x0443,Y:0x0423};
    var out3='';
    for(var ch3 of text){ if(hm[ch3]!==undefined) out3+=String.fromCodePoint(hm[ch3]); else out3+=ch3; }
    return out3;
  }
  if(kind==='fullwidth'){
    var out4='';
    for(var ch4 of text){
      var c4=ch4.charCodeAt(0);
      if(c4===32) out4+=String.fromCodePoint(0x3000);
      else if(c4>=33&&c4<=126) out4+=String.fromCodePoint(c4+65248);
      else out4+=ch4;
    }
    return out4;
  }
  if(kind==='spaced'){ return text.split('').join(' '); }
  if(kind==='upper'){ return text.toUpperCase(); }
  if(kind==='lower'){ return text.toLowerCase(); }
  return text;
}
async function runPt(){
  var text = document.getElementById('toklab_text').value;
  var kind = document.getElementById('pt_transform').value;
  var outEl = document.getElementById('pt_out');
  var compEl = document.getElementById('pt_compare');
  if(!text){ outEl.textContent='Type text in the tokenizer box first.'; return; }
  var transformed = ptTransform(text, kind);
  outEl.textContent = transformed;
  compEl.textContent='';
  try {
    var mod = await getTok('o200k_base');
    var idsA = mod.encode(text);
    var idsB = mod.encode(transformed);
    var line1 = 'Original (o200k_base): ' + idsA.length + ' tokens — IDs: ' + idsA.join(', ');
    var line2 = 'Transformed (' + kind + ', o200k_base): ' + idsB.length + ' tokens — IDs: ' + idsB.join(', ');
    var line3 = 'Same meaning, different token IDs: ' + (idsA.join(',')===idsB.join(',') ? 'no — IDs are identical' : 'yes — the IDs changed');
    var p = document.createElement('pre');
    p.textContent = line1 + NL + line2 + NL + line3;
    compEl.appendChild(p);
  } catch(e){
    var p2 = document.createElement('pre');
    p2.textContent = 'Comparison needs the tokenizer CDN — it failed: ' + e;
    compEl.appendChild(p2);
  }
}
function runDetect(){
  var text = document.getElementById('pt_detect_text').value;
  var outEl = document.getElementById('pt_detect_out');
  if(!text){ outEl.textContent='Paste text to check first.'; return; }
  var hidden = [];
  var cyr = 0;
  for(var ch of text){
    var cp = ch.codePointAt(0);
    if(isInvisible(cp)) hidden.push('U+' + cp.toString(16).toUpperCase());
    if(cp>=0x0400 && cp<=0x04FF) cyr++;
  }
  var b64look = false;
  if(text.length>=8 && text.length%4===0){
    b64look = true;
    for(var ch2 of text){
      var c = ch2.charCodeAt(0);
      var ok = (c>=65&&c<=90)||(c>=97&&c<=122)||(c>=48&&c<=57)||ch2==='+'||ch2==='/'||ch2==='=';
      if(!ok){ b64look=false; break; }
    }
  }
  var lines = [];
  lines.push('Invisible characters found: ' + hidden.length);
  if(hidden.length>0) lines.push('First ones: ' + hidden.slice(0,10).join(', '));
  lines.push('Cyrillic-lookalike letters: ' + cyr);
  lines.push('Looks like base64: ' + (b64look ? 'yes (heuristic only, not proof)' : 'no'));
  lines.push('Total characters: ' + text.length);
  outEl.textContent = lines.join(NL);
}
function stripInvisible(){
  var text = document.getElementById('pt_detect_text').value;
  var out='';
  for(var ch of text){ if(!isInvisible(ch.codePointAt(0))) out+=ch; }
  document.getElementById('pt_detect_text').value = out;
  document.getElementById('pt_detect_out').textContent = 'Invisible characters stripped. ' + (text.length-out.length) + ' character(s) removed. Paste the cleaned text back into the tokenizer to see the new token IDs.';
}
document.getElementById('toklab_run').onclick = runTokLab;
var tokTimer = null;
document.getElementById('toklab_text').addEventListener('input', function(){
  if(tokTimer) clearTimeout(tokTimer);
  tokTimer = setTimeout(runTokLab, 400);
});
document.getElementById('toklab_enc').addEventListener('change', runTokLab);
document.getElementById('pt_run').onclick = runPt;
document.getElementById('pt_detect').onclick = runDetect;
document.getElementById('pt_strip').onclick = stripInvisible;
runTokLab();
</script>`;

const FC_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Face Candidates — Admin Review</title>
<style>body{font-family:system-ui;max-width:720px;margin:32px auto;padding:0 16px;line-height:1.5}button{padding:10px 14px;margin:6px 6px 6px 0}input[type=text],input[type=password]{width:100%;padding:12px;font-size:16px;box-sizing:border-box}pre{white-space:pre-wrap;background:#f4f4f4;padding:12px}</style>
<h1>Face Candidates — Admin Review</h1>
<p><b>Seneca only. Admin surface — this page fails closed without the admin token and is never linked from any public page.</b></p>
<div id="authbar" style="border:1px solid #ddd;border-radius:10px;padding:10px;margin:12px 0"><b>Sign-in</b> <span id="authstatus">checking…</span><br><a href="/auth/login"><button type="button">Sign in with GENNYAuth</button></a> <a href="/auth/logout"><button type="button">Sign out</button></a><br><small>In GENNYAuth (OIDC) mode, sign-in replaces the admin token below — the token box is only for token mode. In token mode, ignore the sign-in buttons.</small></div>
<label>Admin token <input id="tok" type="password" placeholder="ADMIN_TOKEN"></label>

<style>
.fcbig{display:block;width:100%;min-height:68px;font-size:22px;font-weight:800;border-radius:14px;margin:10px 0;cursor:pointer}
.fcapprove{background:#16a34a;color:#fff;border:3px solid #14532d}
.fcpass{background:#fff;color:#b91c1c;border:3px solid #b91c1c}
.fcnext{background:#6548d8;color:#fff;border:3px solid #3b2a80}
.fcnav{display:inline-block;min-height:56px;font-size:19px;font-weight:700;border-radius:12px;margin:6px 6px 6px 0;padding:10px 22px;cursor:pointer;background:#e9e4fb;border:2px solid #6548d8;color:#2a1a5e}
.fcnavon{background:#6548d8;color:#fff}
.fcsummary{border:3px solid #6548d8;border-radius:14px;padding:14px;background:#f5f2ff;font-size:19px;line-height:1.45}
.fcstage{font-size:17px;background:#f4f4f4;border-radius:10px;padding:10px}
.fccard{border:1px solid #ddd;border-radius:12px;padding:12px;margin:12px 0;background:#fff}
</style>
<h2>Face Status — she chooses; this page only shows it</h2>
<div id="fc_summary" class="fcsummary">Loading status…</div>
<p style="font-size:17px">Status only — <b>she chooses her own face.</b> Her pick is carried by Sentinel and minted as canon on the Mac. This page shows her proposal, her candidates, and where canon stands. There is nothing to approve here.</p>
<div>
<button class="fcnav" id="fc_tab_g">GENEVIEVE</button>
<button class="fcnav" id="fc_tab_m">MARA</button>
<button class="fcnav" id="fc_refresh">REFRESH STATUS</button>
</div>
<pre id="fc_status">—</pre>
<div id="fc_list"></div>
<script>
var fcIdent = 'genevieve';
var fcIdx = { genevieve: 0, mara: 0 };
var fcData = null;
function fcToken(){ return document.getElementById('tok').value.trim(); }
// GENNYAuth OIDC mode (ported Nov 23, 2026): session cookie does the work
// when oidcAuthed; authHeaders sends the token only when the box holds one.
var oidcAuthed = false;
function authHeaders(extra){
  var h = extra || {};
  var t = fcToken();
  if(t) h['Authorization'] = 'Bearer ' + t;
  return h;
}
async function checkAuthStatus(){
  var el = document.getElementById('authstatus');
  if(!el) return;
  try {
    var d = await fetch('/auth/status').then(function(x){ return x.json(); });
    if(d.mode === 'oidc' && d.authenticated){ oidcAuthed = true; el.textContent = '— GENNYAuth: signed in as ' + d.sub; }
    else if(d.mode === 'oidc'){ oidcAuthed = false; el.textContent = '— GENNYAuth (OIDC) mode: not signed in. Tap Sign in with GENNYAuth.'; }
    else { el.textContent = '— token mode: use the admin token box below.'; }
  } catch(e){ el.textContent = '— status check failed: ' + e; }
}
checkAuthStatus();

function fcShow(s){ document.getElementById('fc_status').textContent = s; document.getElementById('fc_summary').textContent = s; }
function fcTokenError(action){ var tok = document.getElementById('tok'); fcShow('⚠ Admin token required — ' + action + ' did nothing. Enter your admin token in the box at the top of this page, then try again.'); if(tok){ try{ tok.focus(); }catch(e){} tok.style.outline = '3px solid #dc2626'; setTimeout(function(){ tok.style.outline = ''; }, 1800); } }
function fcEl(tag, text){ var e = document.createElement(tag); if(text !== undefined) e.textContent = text; return e; }
function fcStageLine(ident){
  var steps = [['Proposal', !!ident.proposal], ['Candidates', (ident.candidates || []).length > 0], ['Chosen', !!ident.canon.approved_candidate_id], ['Canon minted', !!ident.canon.canon_minted_at], ['Profile live', !!ident.canon.profile_live_at]];
  return steps.map(function(s){ return s[0] + ': ' + (s[1] ? 'DONE' : 'waiting'); }).join('  ·  ');
}
function fcSummary(d){
  var idsAll = d.identities || [];
  var totalCands = idsAll.reduce(function(a, x){ return a + ((x.candidates || []).length); }, 0);
  var anyProgress = idsAll.some(function(x){ return x.canon && (x.canon.approved_candidate_id || x.canon.canon_minted_at || x.canon.profile_live_at); });
  var allProposals = idsAll.length > 0 && idsAll.every(function(x){ return !!x.proposal; });
  if(totalCands === 0 && !anyProgress && allProposals){
    document.getElementById('fc_summary').textContent = ['Proposals are in for Genevieve and Mara.', 'No candidates rendered yet — waiting on the portrait-model checkpoint test.', 'Nothing is needed from Seneca right now.'].join(String.fromCharCode(10));
    return;
  }
  var waiting = [], done = [], nexts = [];
  (d.identities || []).forEach(function(ident){
    var n = (ident.candidates || []).length;
    if(ident.canon.profile_live_at) done.push(ident.label + ': profile is LIVE with her canon face.');
    else if(ident.canon.canon_minted_at) { done.push(ident.label + ': canon face MINTED.'); nexts.push(ident.label + ': Pair wires the canon face to her profile next.'); }
    else if(ident.canon.approved_candidate_id) { done.push(ident.label + ': her face is chosen.'); nexts.push(ident.label + ': Sentinel is minting it as canon on the Mac — nothing needed from you.'); }
    else if(n > 0) nexts.push(ident.label + ': ' + n + ' candidate(s) in — she picks her own; Sentinel carries the pick and mints it as canon. Nothing needed from you.');
    else if(ident.proposal) nexts.push(ident.label + ': proposal is in — waiting on Forge to render her candidates.');
    else nexts.push(ident.label + ': waiting on her proposal.');
  });
  var lines = [];
  lines.push(waiting.length ? 'WAITING ON YOU: ' + waiting.join(' ') : 'WAITING ON YOU: nothing right now.');
  if(done.length) lines.push('DONE: ' + done.join(' '));
  if(nexts.length) lines.push('WHAT HAPPENS NEXT: ' + nexts.join(' '));
  document.getElementById('fc_summary').textContent = lines.join(String.fromCharCode(10));
}
async function fcLoadImage(id, imgEl, noteEl){
  try {
    var r = await fetch('/api/face-candidates/' + id + '/image', {headers:authHeaders()});
    if(!r.ok){ noteEl.textContent = 'image not stored yet'; imgEl.style.display = 'none'; return; }
    var b = await r.blob();
    imgEl.src = URL.createObjectURL(b);
  } catch(e){ noteEl.textContent = 'image load failed'; }
}
function fcMove(delta){
  var ident = (fcData.identities || []).find(function(x){ return x.identity === fcIdent; });
  if(!ident) return;
  var n = (ident.candidates || []).length;
  if(!n) return;
  fcIdx[fcIdent] = ((fcIdx[fcIdent] + delta) % n + n) % n;
  fcRender();
}
function fcRender(){
  if(!fcData) return;
  fcSummary(fcData);
  document.getElementById('fc_tab_g').className = 'fcnav' + (fcIdent === 'genevieve' ? ' fcnavon' : '');
  document.getElementById('fc_tab_m').className = 'fcnav' + (fcIdent === 'mara' ? ' fcnavon' : '');
  var ident = (fcData.identities || []).find(function(x){ return x.identity === fcIdent; });
  var root = document.getElementById('fc_list');
  root.textContent = '';
  if(!ident) return;
  var stage = fcEl('div', fcStageLine(ident));
  stage.className = 'fcstage';
  root.appendChild(stage);
  if(ident.proposal){
    var det = fcEl('details');
    var sum = fcEl('summary', 'Read ' + ident.label + ' proposal (her words)');
    var pp = fcEl('p', ident.proposal);
    det.appendChild(sum); det.appendChild(pp);
    root.appendChild(det);
  } else {
    root.appendChild(fcEl('p', 'Her written proposal has not arrived yet.'));
  }
  var cands = ident.candidates || [];
  if(!cands.length){
    root.appendChild(fcEl('p', 'No candidates yet — Forge is still rendering. This page is ready; check back with REFRESH STATUS.'));
    return;
  }
  var i = Math.min(fcIdx[fcIdent], cands.length - 1);
  var c = cands[i];
  var card = fcEl('div'); card.className = 'fccard';
  var title = fcEl('div', ident.label + ' — Candidate ' + (i + 1) + ' of ' + cands.length + ' · ' + c.suffix_label);
  title.style.fontWeight = '800'; title.style.fontSize = '19px';
  card.appendChild(title);
  var stTxt = c.review_state === 'approved' ? 'CHOSEN AS CANON — Sentinel is minting it on the Mac' : c.review_state === 'passed' ? 'Not chosen' : 'Not chosen yet';
  var st = fcEl('div', stTxt);
  st.style.fontSize = '17px'; st.style.margin = '6px 0';
  st.style.color = c.review_state === 'approved' ? '#16a34a' : c.review_state === 'passed' ? '#b91c1c' : '#444';
  card.appendChild(st);
  var img = document.createElement('img');
  img.alt = ident.label + ' candidate ' + (i + 1);
  img.style.width = '100%'; img.style.borderRadius = '10px';
  var note = fcEl('div', 'loading image…'); note.style.color = '#666';
  card.appendChild(img); card.appendChild(note);
  fcLoadImage(c.id, img, note);
  var bPrev = fcEl('button', '← PREV'); bPrev.className = 'fcnav';
  bPrev.onclick = function(){ fcMove(-1); };
  var bNext2 = fcEl('button', 'NEXT →'); bNext2.className = 'fcnav';
  bNext2.onclick = function(){ fcMove(1); };
  card.appendChild(bPrev); card.appendChild(bNext2);
  root.appendChild(card);
}
async function fcLoad(){
  var t = fcToken();
  if(!t && !oidcAuthed){ fcTokenError('REFRESH STATUS'); return; }
  try {
    var r = await fetch('/api/face-candidates', {headers:authHeaders()});
    var d = await r.json();
    if(d.error){ fcShow('Load failed: ' + d.error + (d.fix ? ' — ' + d.fix : '')); return; }
    fcData = d;
    fcShow('Status is current.');
    fcRender();
  } catch(e){ fcShow('Load failed: ' + e); }
}
document.getElementById('fc_tab_g').onclick = function(){ fcIdent = 'genevieve'; if(!fcToken()){ fcTokenError('the GENEVIEVE tab'); return; } if(!fcData){ fcLoad(); return; } fcRender(); };
document.getElementById('fc_tab_m').onclick = function(){ fcIdent = 'mara'; if(!fcToken()){ fcTokenError('the MARA tab'); return; } if(!fcData){ fcLoad(); return; } fcRender(); };
document.getElementById('fc_refresh').onclick = fcLoad;
setInterval(function(){ if(fcToken()) fcLoad(); }, 60000);
if(fcToken()){ fcLoad(); } else { fcShow('Enter your admin token above, then tap REFRESH STATUS.'); }
</script>
`;


// ---- Face-canon decision helpers (Nov 22, 2026 upgrade) ----
async function fcStage(env, identity_id, proposal, candidates) {
  const st = await env.DB.prepare(`SELECT approved_candidate_id, approved_at, handoff_state, handoff_at, canon_minted_at, profile_live_at FROM face_canon_status WHERE identity_id = ?`).bind(identity_id).first();
  const canon = st || { approved_candidate_id: null, approved_at: null, handoff_state: null, handoff_at: null, canon_minted_at: null, profile_live_at: null };
  let stage = "empty";
  if (canon.profile_live_at) stage = "profile_live";
  else if (canon.canon_minted_at) stage = "canon_minted";
  else if (canon.approved_candidate_id) stage = "approved";
  else if ((candidates || []).length > 0) stage = "candidates_ready";
  else if (proposal) stage = "proposal_in";
  return { canon, stage };
}

// fcDecide (the server approval path) was REMOVED Nov 22, 2026 with the
// canon-choice amendment: no route calls it, the synthetic chooses
// her own face via Sentinel, and /decide + /review return 410.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "GET" && path === "/") {
      // no-store (Nov 22, 2026, Sentinel): the page shell is public, but a
      // browser must never resurrect a previously rendered DOM (bfcache /
      // session restore) showing thread content without the token being
      // checked in this session. Seneca's read-side finding: he could SEE
      // the chat before entering the token — the content APIs were already
      // gated (401 tokenless, verified), so the rendered page itself was
      // the leak. no-store here + on every json() response closes it.
      return new Response(PAGE, { headers: { "content-type": "text/html", "cache-control": "no-store", "pragma": "no-cache" } });
    }
    if (request.method === "GET" && path === "/api/health") {
      const mode = authMode(env);
      return json({ ok: true, service: "genny-admin-test", d1_bound: Boolean(env.DB), auth_mode: mode, admin_configured: mode === "oidc" ? oidcConfigured(env) : Boolean(env.ADMIN_TOKEN), fallback_configured: Boolean(env.FALLBACK_TOKEN), note: mode === "oidc" ? "TEST only. Data routes need a GENNYAuth OIDC session (sign in at /auth/login); conversation writes also need fallback authorization." : "TEST only. Data routes need the admin token; conversation writes also need fallback authorization." });
    }

    if (request.method === "GET" && path === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
    }

    // GENNYAuth OIDC routes (login, callback, logout, status) — the
    // door itself, before the data gate (ported Nov 23, 2026).
    if (path.startsWith("/auth/")) {
      return handleAuthRoute(request, env, url);
    }

    // All data routes below are gated.
    const auth = await getAuth(request, env);
    if (!auth.ok) return json({ error: auth.error, fix: auth.fix || undefined }, auth.status);

    if (request.method === "GET" && path === "/api/overview") {
      const counts = {};
      for (const [key, sql] of Object.entries({
        messages: "SELECT COUNT(*) n FROM messages",
        conversations: "SELECT COUNT(*) n FROM conversations",
        profiles: "SELECT COUNT(*) n FROM profiles",
        contexts: "SELECT COUNT(*) n FROM genny_relationship_contexts",
        runs: "SELECT COUNT(*) n FROM synthetic_conversation_runs",
        provenance: "SELECT COUNT(*) n FROM synthetic_message_provenance",
      })) {
        const row = await env.DB.prepare(sql).first();
        counts[key] = row?.n ?? 0;
      }
      // NOTE Nov 11: the fallback health is NOT fetched server-side here.
      // A Worker fetching another Worker's custom-domain route on the same
      // account consistently 522s (3/3). The page fetches fallback health
      // directly from the browser instead — that path is proven live.
      return json({ ...counts, d1_bound: Boolean(env.DB), auth_mode: authMode(env), admin_configured: authMode(env) === "oidc" ? oidcConfigured(env) : Boolean(env.ADMIN_TOKEN), principal: auth.sub || null });
    }

    if (request.method === "GET" && path === "/api/threads") {
      const { results } = await env.DB.prepare(
        `SELECT c.id AS conversation_id, c.match_id,
          (SELECT display_name FROM profiles WHERE id = CASE WHEN m.profile_a = '54bf1877-3a80-4676-804f-af471a11c541' THEN m.profile_b ELSE m.profile_a END) AS other_name,
          COUNT(msg.id) AS count, MAX(msg.created_at) AS last
         FROM conversations c
         JOIN matches m ON m.id = c.match_id
         LEFT JOIN messages msg ON msg.conversation_id = c.id
         GROUP BY c.id ORDER BY last DESC`
      ).all();
      // Fallback title mapping if the join above misses a name.
      const threads = (results || []).map((r) => {
        let title = r.other_name || "Thread";
        if (r.match_id === "c6064e34-2dd8-4f98-9419-74170a2bdb8c") title = "Seneca ↔ Genevieve";
        if (r.match_id === "5a80657b-a666-44a2-b648-9a0046d7b271") title = "Seneca ↔ Mara";
        if (r.match_id === "3c51e460-0582-44cf-ad29-9b5a8e16bd21") title = "Genevieve ↔ Mara";
        return { conversation_id: r.conversation_id, match_id: r.match_id, title, count: r.count, last: r.last };
      });
      return json({ threads });
    }

    if (request.method === "GET" && path.startsWith("/api/thread/")) {
      const id = path.split("/").pop();
      const { results } = await env.DB.prepare(
        `SELECT m.id, m.body, m.created_at, p.display_name AS sender
         FROM messages m JOIN profiles p ON p.id = m.sender_profile_id
         WHERE m.conversation_id = ? ORDER BY m.created_at ASC`
      ).bind(id).all();
      return json({ conversation_id: id, messages: results || [] });
    }

    if (request.method === "GET" && path.startsWith("/api/memory/")) {
      const who = path.split("/").pop(); // genevieve | mara
      const profileId = who === "mara" ? "831fb03f-c12f-444b-bbcb-a8585b28b2d5" : "1daac928-a315-48f7-8097-e5ff08800f9b";
      const links = await env.DB.prepare(`SELECT * FROM synthetic_identity_links WHERE profile_id = ?`).bind(profileId).all();
      const ctx = await env.DB.prepare(`SELECT * FROM genny_relationship_contexts WHERE synthetic_profile_id = ?`).bind(profileId).all();
      const runs = await env.DB.prepare(`SELECT run_id, state, max_turns, completed_turns, started_at, completed_at, failure_code FROM synthetic_conversation_runs WHERE initiator_identity_ref LIKE ? OR responder_identity_ref LIKE ? ORDER BY created_at DESC LIMIT 10`).bind(`%${who}%`, `%${who}%`).all();
      const prov = await env.DB.prepare(`SELECT provenance_id, turn_number, sender_identity_ref, recipient_identity_ref, operation_id, created_at FROM synthetic_message_provenance WHERE sender_identity_ref LIKE ? OR recipient_identity_ref LIKE ? ORDER BY created_at DESC LIMIT 20`).bind(`%${who}%`, `%${who}%`).all();
      return json({
        identity: who,
        note: "Memory lives in GENNY Core Durable Objects, not in D1. This is D1 pointers + provenance only. The memory mint is reference-only on Seneca's Mac — never read, modified, or migrated here.",
        synthetic_identity_links: links.results || [],
        genny_relationship_contexts: ctx.results || [],
        synthetic_conversation_runs: runs.results || [],
        synthetic_message_provenance: prov.results || [],
      });
    }

    if (request.method === "POST" && path.startsWith("/api/chat/")) {
      const fb = fbAuthed(request, env);
      if (!fb.ok) return json({ error: fb.error, fix: fb.fix }, fb.status);
      const who = path.split("/").pop();
      const syntheticId = who === "mara" ? "831fb03f-c12f-444b-bbcb-a8585b28b2d5" : "1daac928-a315-48f7-8097-e5ff08800f9b";
      const convId = who === "mara"
        ? "5c2fb1f3-3c30-4436-93f9-f07560515845"
        : "95bad885-9f71-4312-bc12-94e4139dfe5d";
      const { message } = await request.json();
      if (!message || typeof message !== "string" || !message.trim()) return json({ error: "message_required" }, 400);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO messages (id, conversation_id, sender_profile_id, body, created_at) VALUES (?, ?, '54bf1877-3a80-4676-804f-af471a11c541', ?, datetime('now'))`
      ).bind(id, convId, message).run();
      // The reply comes from the browser, not from here: this Worker cannot
      // reach fallback.genny.site server-side (consistent 522, Nov 11 — a
      // Worker fetching another Worker's custom-domain route on the same
      // account). The page calls the fallback directly (proven path) and
      // logs the reply through POST /api/reply/:who below. Nothing is faked.
      return json({ ok: true, message_id: id, conversation_id: convId, note: "Logged to D1 as Seneca. Reply comes via the fallback from the page." });
    }

    if (request.method === "POST" && path.startsWith("/api/reply/")) {
      const fb = fbAuthed(request, env);
      if (!fb.ok) return json({ error: fb.error, fix: fb.fix }, fb.status);
      const who = path.split("/").pop();
      const syntheticId = who === "mara" ? "831fb03f-c12f-444b-bbcb-a8585b28b2d5" : "1daac928-a315-48f7-8097-e5ff08800f9b";
      const convId = who === "mara"
        ? "5c2fb1f3-3c30-4436-93f9-f07560515845"
        : "95bad885-9f71-4312-bc12-94e4139dfe5d";
      const { reply, source } = await request.json();
      if (!reply || typeof reply !== "string" || !reply.trim()) return json({ error: "reply_required" }, 400);
      if (source !== "venice-fallback") return json({ error: "reply_source_must_be_venice_fallback" }, 400);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO messages (id, conversation_id, sender_profile_id, body, created_at) VALUES (?, ?, ?, ?, datetime('now'))`
      ).bind(id, convId, syntheticId, reply).run();
      return json({ ok: true, message_id: id, conversation_id: convId, note: `Reply from the Venice fallback brain (TEST) — logged to D1 as ${who}.` });
    }


    // ---- Face Candidates DECISION surface (Seneca upgrade, Nov 22, 2026) ----
    // Admin-token gated by the same authed() gate as every data route above:
    // no token -> 401, token unset -> 503, nothing reachable from any public
    // page. STATUS ONLY since the Nov 22, 2026 amendment: the synthetic
    // chooses her own face; Sentinel carries the pick and mints it in
    // Genny-Core, then reports the mint (Pair flips the stage here from
    // that report / the canon-event write-back). The per-identity stage
    // moves proposals -> candidates -> chosen ->
    // canon minted -> profile live. Candidate images live in R2 (MEDIA /
    // openpair-media) under face-candidates/ and are served ONLY through
    // the gated image route — no public asset URL exists. Suffix labels
    // only on the page; asset keys never leave the backend (NDA law).
    const FC_HEADS = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" };

    if (request.method === "GET" && path === "/face-candidates") {
      return new Response(FC_PAGE, { headers: { "content-type": "text/html", ...FC_HEADS } });
    }

    if (request.method === "GET" && path === "/api/face-candidates") {
      const identities = [];
      for (const [identity_id, label] of [["genevieve", "Genevieve"], ["mara", "Mara"]]) {
        const prop = await env.DB.prepare(`SELECT proposal_text FROM face_proposals WHERE identity_id = ?`).bind(identity_id).first();
        const { results } = await env.DB.prepare(
          `SELECT id, suffix_label, content_type, review_state, created_at, reviewed_at FROM face_candidates WHERE identity_id = ? ORDER BY created_at ASC`
        ).bind(identity_id).all();
        const { canon, stage } = await fcStage(env, identity_id, prop?.proposal_text ?? null, results || []);
        identities.push({ identity: identity_id, label, proposal: prop?.proposal_text ?? null, candidates: results || [], canon, stage });
      }
      return json({ identities, note: "Status only: she chooses her own face — Sentinel carries the pick and mints it as canon in Genny-Core on the Mac, executed by Sentinel." }, 200);
    }

    if (request.method === "POST" && path === "/api/face-candidates/proposal") {
      const { identity, proposal_text } = await request.json();
      if (!["genevieve", "mara"].includes(identity)) return json({ error: "identity_must_be_genevieve_or_mara" }, 400);
      if (!proposal_text || typeof proposal_text !== "string" || !proposal_text.trim()) return json({ error: "proposal_text_required" }, 400);
      await env.DB.prepare(
        `INSERT INTO face_proposals (identity_id, proposal_text, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(identity_id) DO UPDATE SET proposal_text = excluded.proposal_text, updated_at = datetime('now')`
      ).bind(identity, proposal_text).run();
      return json({ ok: true, identity });
    }

    if (request.method === "POST" && path === "/api/face-candidates") {
      const { identity, suffix_label, asset_key, content_type, seed, prompt, checkpoint, settings } = await request.json();
      if (!["genevieve", "mara"].includes(identity)) return json({ error: "identity_must_be_genevieve_or_mara" }, 400);
      if (!suffix_label || typeof suffix_label !== "string" || suffix_label.length > 80) return json({ error: "suffix_label_required_max_80" }, 400);
      if (!asset_key || typeof asset_key !== "string" || !asset_key.startsWith("face-candidates/")) return json({ error: "asset_key_must_be_under_face-candidates/" }, 400);
      const id = crypto.randomUUID();
      // The full tuple (seed + prompt + checkpoint + settings) is the recall
      // key (Admiral's face-canon discipline). It is stored with the
      // candidate so Sentinel's mint verification carries it verbatim
      // for exact-match verification against the filed record.
      await env.DB.prepare(
        `INSERT INTO face_candidates (id, identity_id, suffix_label, asset_key, content_type, review_state, created_at, seed, prompt, checkpoint, settings) VALUES (?, ?, ?, ?, ?, 'unreviewed', datetime('now'), ?, ?, ?, ?)`
      ).bind(id, identity, suffix_label, asset_key, content_type || "image/png", seed ?? null, prompt ?? null, checkpoint ?? null, settings ?? null).run();
      return json({ ok: true, id, review_state: "unreviewed", tuple_stored: Boolean(seed && prompt && checkpoint) });
    }

    if (request.method === "POST" && path.startsWith("/api/face-candidates/") && path.endsWith("/decide")) {
      // RETIRED Nov 22, 2026 (Seneca amendment): canon is no longer approved
      // from this page — the synthetic chooses her own face and Sentinel
      // carries the pick to the mint. This page is status/visibility only,
      // so the decision route refuses with a plain explanation.
      return json({ error: "canon_choice_moved", fix: "She chooses her own face now — Sentinel carries the pick and mints it as canon. This page is status only; no approval happens here." }, 410);
    }

    // Back-compat alias: the original review-marker endpoint now maps onto
    // the same decision path (approved -> approve, not_this_one -> pass,
    // unreviewed -> clear).
    if (request.method === "POST" && path.startsWith("/api/face-candidates/") && path.endsWith("/review")) {
      // RETIRED with /decide above (Nov 22, 2026) — same 410, same reason.
      return json({ error: "canon_choice_moved", fix: "She chooses her own face now — Sentinel carries the pick and mints it as canon. This page is status only; no approval happens here." }, 410);
    }

    if (request.method === "POST" && path === "/api/face-candidates/canon-event") {
      const { identity, event } = await request.json();
      if (!["genevieve", "mara"].includes(identity)) return json({ error: "identity_must_be_genevieve_or_mara" }, 400);
      if (!["minted", "profile_live"].includes(event)) return json({ error: "event_must_be_minted_or_profile_live" }, 400);
      const col = event === "minted" ? "canon_minted_at" : "profile_live_at";
      await env.DB.prepare(
        `INSERT INTO face_canon_status (identity_id, ${col}, updated_at) VALUES (?, datetime('now'), datetime('now'))
         ON CONFLICT(identity_id) DO UPDATE SET ${col} = datetime('now'), updated_at = datetime('now')`
      ).bind(identity).run();
      return json({ ok: true, identity, event });
    }

    if (request.method === "GET" && path.startsWith("/api/face-candidates/") && path.endsWith("/image")) {
      const id = path.split("/")[3];
      const row = await env.DB.prepare(`SELECT asset_key, content_type FROM face_candidates WHERE id = ?`).bind(id).first();
      if (!row) return json({ error: "candidate_not_found" }, 404);
      if (!env.MEDIA) return json({ error: "media_not_bound" }, 503);
      const obj = await env.MEDIA.get(row.asset_key);
      if (!obj) return json({ error: "image_not_stored_yet" }, 404);
      return new Response(obj.body, { headers: { "content-type": row.content_type || "image/png", ...FC_HEADS } });
    }

    return json({ error: "not_found" }, 404);
  },
};
