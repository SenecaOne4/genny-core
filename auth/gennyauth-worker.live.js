var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var enc = new TextEncoder();

function rootPageResponse() {
  const html = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GENNYAuth \u2014 Identity & Security for Genny-Core</title>
<meta name="description" content="This host is part of GENNYAuth, the fail-closed identity and security plane for Genny-Core.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='5' fill='%230e1626'/%3E%3Cpath d='M12 4l6 2.6v4.2c0 3.9-2.5 6.9-6 8.5-3.5-1.6-6-4.6-6-8.5V6.6L12 4z' stroke='%237fb0ff' stroke-width='1.6'/%3E%3Cpath d='M9.2 12l2 2 3.8-3.8' stroke='%2337d67a' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<style>
  :root{color-scheme:dark}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#07090d;color:#e8ecf3}
  .wrap{max-width:720px;margin:0 auto;padding:72px 22px 64px}
  h1{font-size:30px;margin:0 0 6px;letter-spacing:.02em}
  h1 span{color:#7fb0ff}
  .tag{color:#9fb0c8;margin:0 0 28px}
  p{line-height:1.55;color:#c6d2e4}
  code{background:#101722;padding:2px 6px;border-radius:5px;color:#9fd0ff}
  .row{display:flex;gap:10px;flex-wrap:wrap;margin-top:30px}
  a.btn{display:inline-block;padding:10px 16px;border-radius:9px;text-decoration:none;font-weight:600;border:1px solid #26344a;color:#dbe7f7}
  a.primary{background:#1d4ed8;border-color:#1d4ed8;color:#fff}
  .status{margin-top:34px;color:#8fa5c0;font-size:14px}
  .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#37d67a;margin-right:7px}
</style>
<div class="wrap">
  <h1>GENNY<span>Auth</span></h1>
  <p class="tag">Identity &amp; security plane for Genny-Core</p>
  <p>This host is part of GENNYAuth, the fail-closed identity service behind Genny-Core. There is nothing to do here \u2014 sign-in happens inside Genny-Core products, and this address serves the service machinery (discovery, keys, and token endpoints) rather than pages.</p>
  <div class="row">
    <a class="btn primary" href="https://gennyauth.com">About GENNYAuth</a>
    <a class="btn" href="https://login.gennyauth.com/.well-known/openid-configuration">Developer discovery document</a>
  </div>
  <div class="status"><span class="dot"></span> GENNYAuth is live \u2014 issuer <code>https://login.gennyauth.com</code></div>
</div>`;
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff"
    }
  });
}

var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const requestId = crypto.randomUUID();
    if (request.method === "GET" && url.pathname === "/") {
      return rootPageResponse();
    }
    try {
      if (request.method === "GET" && url.pathname === "/v1/health") {
        return json({ status: "ok", service: "GENNY Authority Layer", issuer: env.ISSUER, request_id: requestId });
      }
      if (request.method === "GET" && url.pathname === "/.well-known/jwks.json") {
        const jwk = JSON.parse(env.AUTH_SIGNING_PUBLIC_JWK);
        return json({ keys: [{ ...jwk, use: "sig", alg: "ES256", kid: env.AUTH_SIGNING_KID }] });
      }
      if (request.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
        return oidcDiscovery(env);
      }
      if (request.method === "GET" && url.pathname === "/v1/oidc/authorize") {
        return oidcAuthorize(request, env, requestId);
      }
      if (request.method === "GET" && url.pathname === "/v1/oidc/google/callback") {
        return oidcGoogleCallback(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/oidc/token") {
        return oidcToken(request, env, requestId);
      }
      if (request.method === "GET" && url.pathname === "/v1/oidc/userinfo") {
        return oidcUserInfo(request, env, requestId);
      }
      if (request.method === "GET" && url.pathname === "/v1/oauth/google/start") {
        return startGoogleOAuth(request, env, requestId);
      }
      if (request.method === "GET" && url.pathname === "/v1/oauth/google/callback") {
        return finishGoogleOAuth(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/oauth/token") {
        return redeemOAuthCode(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/challenges") {
        return createChallenge(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/sessions") {
        return createSession(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/federated/sessions") {
        return createFederatedSession(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/federated/provision") {
        return provisionFederatedPrincipal(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/authorize") {
        return authorize(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/delegate") {
        return delegateAuthority(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/introspect") {
        return introspect(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/execution/requests/authorize") {
        return authorizeExecutionRequest(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/execution/requests/introspect") {
        return introspectExecutionRequest(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/execution/actions/authorize") {
        return authorizeExecutionAction(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/execution/actions/introspect") {
        return introspectExecutionAction(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/audit/anchor") {
        return anchorAuditChain(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/audit/anchor/latest") {
        return latestAuditAnchor(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/transport/bindings") {
        return listTransportBindings(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/transport/resolve") {
        return resolveTransportBinding(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/transport/bind-self") {
        return bindSelfTransport(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/transport/attestors/register") {
        return registerTransportAttestor(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/identity-roots/initialize") {
        return initializeIdentityAuthorityRoot(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/core/identities/register") {
        return registerCoreIdentity(request, env, requestId);
      }
      if (request.method === "POST" && url.pathname === "/v1/revoke") {
        return revoke(request, env, requestId);
      }
      return json({ error: "not_found", request_id: requestId }, 404);
    } catch (err) {
      console.error(JSON.stringify({ request_id: requestId, error: String(err?.stack || err) }));
      return json({ error: "internal_error", request_id: requestId }, 500);
    }
  }
};
var GOOGLE_OAUTH_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
var GOOGLE_OAUTH_AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
var GOOGLE_OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
var GOOGLE_OAUTH_JWKS_ENDPOINT = "https://www.googleapis.com/oauth2/v3/certs";
var GOOGLE_AUTH_CONTEXT = "gennyauth";
var GOOGLE_AUTH_IDENTITY_SCOPE = "gennyauth:principal";
function oidcIssuer(env) {
  return String(env.ISSUER || "https://gennyauth.site").replace(/\/+$/, "");
}
__name(oidcIssuer, "oidcIssuer");
function oidcDiscovery(env) {
  const issuer = oidcIssuer(env);
  const publicOrigin = String(env.AUTH_PUBLIC_ORIGIN || issuer).replace(/\/$/, "");
  return json({
    issuer,
    authorization_endpoint: `${publicOrigin}/v1/oidc/authorize`,
    token_endpoint: `${issuer}/v1/oidc/token`,
    userinfo_endpoint: `${issuer}/v1/oidc/userinfo`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["ES256"],
    scopes_supported: ["openid", "email", "profile"],
    token_endpoint_auth_methods_supported: [
      "client_secret_basic",
      "client_secret_post"
    ],
    code_challenge_methods_supported: ["S256"],
    claims_supported: [
      "sub",
      "iss",
      "aud",
      "exp",
      "iat",
      "nonce",
      "email",
      "email_verified",
      "name",
      "picture"
    ]
  });
}
__name(oidcDiscovery, "oidcDiscovery");
async function loadOidcClient(env, clientId, redirectUri = null) {
  const client = await env.DB.prepare(`
    SELECT
      oc.id,
      oc.display_name,
      oc.secret_hash,
      oc.service_principal_id,
      oc.identity_scope,
      oc.status,
      p.status AS service_principal_status
    FROM oidc_clients oc
    LEFT JOIN principals p ON p.id = oc.service_principal_id
    WHERE oc.id = ?
    LIMIT 1
  `).bind(clientId).first();
  if (!client || client.status !== "active") return null;
  if (redirectUri !== null) {
    const redirect = await env.DB.prepare(`
      SELECT redirect_uri
      FROM oidc_client_redirects
      WHERE client_id = ?
        AND redirect_uri = ?
        AND status = 'active'
      LIMIT 1
    `).bind(clientId, redirectUri).first();
    if (!redirect) return null;
  }
  return client;
}
__name(loadOidcClient, "loadOidcClient");
function oidcGoogleCallbackUri(env) {
  const configured = String(env.GOOGLE_OIDC_REDIRECT_URI || "").trim();
  if (configured) return configured;
  const publicOrigin = String(
    env.AUTH_PUBLIC_ORIGIN || oidcIssuer(env)
  ).replace(/\/$/, "");
  return `${publicOrigin}/v1/oidc/google/callback`;
}
__name(oidcGoogleCallbackUri, "oidcGoogleCallbackUri");
function oidcRedirect(uri, params) {
  const target = new URL(uri);
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== void 0 && value !== null && value !== "") {
      target.searchParams.set(key, String(value));
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: target.toString(),
      "cache-control": "no-store",
      pragma: "no-cache"
    }
  });
}
__name(oidcRedirect, "oidcRedirect");
function oidcAuthorizeError(redirectUri, state, error, description = null) {
  return oidcRedirect(redirectUri, {
    error,
    error_description: description,
    state
  });
}
__name(oidcAuthorizeError, "oidcAuthorizeError");
function oidcScopes(raw) {
  return [...new Set(
    String(raw || "").trim().split(/\s+/).filter(Boolean)
  )];
}
__name(oidcScopes, "oidcScopes");
function constantTimeEqual(a, b) {
  const left = String(a || "");
  const right = String(b || "");
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
function oidcClientCredentials(request, form) {
  const auth = String(request.headers.get("authorization") || "");
  if (/^Basic\s+/i.test(auth)) {
    try {
      const decoded = atob(auth.replace(/^Basic\s+/i, ""));
      const i = decoded.indexOf(":");
      if (i >= 0) {
        return {
          client_id: decoded.slice(0, i),
          client_secret: decoded.slice(i + 1)
        };
      }
    } catch {
    }
  }
  return {
    client_id: String(form.get("client_id") || ""),
    client_secret: String(form.get("client_secret") || "")
  };
}
__name(oidcClientCredentials, "oidcClientCredentials");
async function oidcClientGrantAllowed(env, client) {
  if (!client?.service_principal_id || client.service_principal_status !== "active") return false;
  const rows = await env.DB.prepare(`
    SELECT effect
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND (capability = 'federation.exchange' OR capability = '*')
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(
    client.service_principal_id,
    client.identity_scope
  ).all();
  const grants = rows?.results || [];
  if (grants.some((g) => g.effect === "deny")) return false;
  return grants.some((g) => g.effect === "allow");
}
__name(oidcClientGrantAllowed, "oidcClientGrantAllowed");
async function oidcAuthorize(request, env, requestId) {
  if (!env.GOOGLE_OAUTH_CLIENT_ID) {
    return json({
      error: "google_oauth_not_configured",
      request_id: requestId
    }, 503);
  }
  const url = new URL(request.url);
  const clientId = String(url.searchParams.get("client_id") || "").trim();
  const redirectUri = String(url.searchParams.get("redirect_uri") || "").trim();
  const responseType = String(url.searchParams.get("response_type") || "").trim();
  const rawScope = String(url.searchParams.get("scope") || "").trim();
  const clientState = String(url.searchParams.get("state") || "");
  const nonce = String(url.searchParams.get("nonce") || "").trim();
  const codeChallenge = String(
    url.searchParams.get("code_challenge") || ""
  ).trim();
  const codeChallengeMethod = String(
    url.searchParams.get("code_challenge_method") || ""
  ).trim();
  if (!clientId || !redirectUri) {
    return json({
      error: "invalid_request",
      request_id: requestId
    }, 400);
  }
  const client = await loadOidcClient(env, clientId, redirectUri);
  if (!client) {
    return json({
      error: "invalid_client",
      request_id: requestId
    }, 400);
  }
  if (responseType !== "code") {
    return oidcAuthorizeError(
      redirectUri,
      clientState,
      "unsupported_response_type"
    );
  }
  const scopes = oidcScopes(rawScope);
  if (!scopes.includes("openid")) {
    return oidcAuthorizeError(
      redirectUri,
      clientState,
      "invalid_scope",
      "openid scope required"
    );
  }
  if (!codeChallenge || codeChallengeMethod !== "S256" || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeChallenge)) {
    return oidcAuthorizeError(
      redirectUri,
      clientState,
      "invalid_request",
      "valid S256 PKCE is required"
    );
  }
  const rawState = randomUrlSafe(32);
  const stateHash = await sha256Hex(rawState);
  const googleNonce = randomUrlSafe(32);
  const googleVerifier = randomUrlSafe(48);
  const googleChallenge = await sha256B64url(googleVerifier);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
  await env.DB.prepare(`
    INSERT INTO oidc_requests (
      state_hash,
      client_id,
      redirect_uri,
      client_state,
      scope,
      nonce,
      code_challenge,
      code_challenge_method,
      google_nonce,
      google_pkce_verifier,
      expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    stateHash,
    clientId,
    redirectUri,
    clientState,
    scopes.join(" "),
    nonce,
    codeChallenge,
    codeChallengeMethod,
    googleNonce,
    googleVerifier,
    expiresAt
  ).run();
  const target = new URL(GOOGLE_OAUTH_AUTHORIZE_ENDPOINT);
  target.searchParams.set("client_id", env.GOOGLE_OAUTH_CLIENT_ID);
  target.searchParams.set("redirect_uri", oidcGoogleCallbackUri(env));
  target.searchParams.set("response_type", "code");
  target.searchParams.set("scope", "openid email profile");
  target.searchParams.set("state", rawState);
  target.searchParams.set("nonce", googleNonce);
  target.searchParams.set("code_challenge", googleChallenge);
  target.searchParams.set("code_challenge_method", "S256");
  return new Response(null, {
    status: 302,
    headers: {
      location: target.toString(),
      "cache-control": "no-store",
      pragma: "no-cache"
    }
  });
}
__name(oidcAuthorize, "oidcAuthorize");
async function ensureGooglePrincipalBinding(env, verified, request, requestId) {
  const transport = "google";
  const contextId = GOOGLE_AUTH_CONTEXT;
  const identityScope = GOOGLE_AUTH_IDENTITY_SCOPE;
  const subjectId = String(verified?.sub || "").trim();
  if (!subjectId) {
    throw new Error("missing_google_subject");
  }
  let binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = ?
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.identity_scope = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
    LIMIT 1
  `).bind(
    transport,
    subjectId,
    contextId,
    identityScope
  ).first();
  if (binding) return binding;
  const subjectHash = await sha256Hex(
    `${transport}
${contextId}
${subjectId}`
  );
  const principalId = `openpair-human-${subjectHash.slice(0, 32)}`;
  const bindingId = `binding-${crypto.randomUUID()}`;
  const displayName = String(
    verified?.name || verified?.email || "OpenPair member"
  ).slice(0, 200);
  const existingPrincipal = await env.DB.prepare(`
    SELECT id FROM principals WHERE id = ? LIMIT 1
  `).bind(principalId).first();
  await env.DB.batch([
    env.DB.prepare(`
      INSERT OR IGNORE INTO principals (
        id, display_name, status
      ) VALUES (?, ?, 'active')
    `).bind(
      principalId,
      displayName
    ),
    env.DB.prepare(`
      INSERT OR IGNORE INTO transport_bindings (
        id, transport, subject_id, context_id,
        principal_id, identity_scope, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'active')
    `).bind(
      bindingId,
      transport,
      subjectId,
      contextId,
      principalId,
      identityScope
    )
  ]);
  binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = ?
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.identity_scope = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
    LIMIT 1
  `).bind(
    transport,
    subjectId,
    contextId,
    identityScope
  ).first();
  if (!binding) {
    throw new Error("google_binding_provision_failed");
  }
  await audit(env, request, {
    event_type: "google.provision",
    principal_id: principalId,
    identity_scope: identityScope,
    capability: "google.provision",
    decision: "allow",
    metadata: {
      transport,
      context_id: contextId,
      binding_id: binding.id,
      provisioned_principal_id: principalId,
      created: true,
      principal_created: !existingPrincipal,
      via: "google_signin"
    },
    request_id: requestId
  });
  return binding;
}
__name(ensureGooglePrincipalBinding, "ensureGooglePrincipalBinding");
async function oidcGoogleCallback(request, env, requestId) {
  const url = new URL(request.url);
  const rawState = String(url.searchParams.get("state") || "").trim();
  const code = String(url.searchParams.get("code") || "").trim();
  const googleError = String(url.searchParams.get("error") || "").trim();
  if (!rawState) {
    return json({
      error: "oidc_state_required",
      request_id: requestId
    }, 400);
  }
  const stateHash = await sha256Hex(rawState);
  const state = await env.DB.prepare(`
    SELECT *
    FROM oidc_requests
    WHERE state_hash = ?
    LIMIT 1
  `).bind(stateHash).first();
  if (!state || state.used_at || Date.parse(state.expires_at) <= Date.now()) {
    return json({
      error: "invalid_or_expired_oidc_state",
      request_id: requestId
    }, 400);
  }
  const consumed = await env.DB.prepare(`
    UPDATE oidc_requests
    SET used_at = CURRENT_TIMESTAMP
    WHERE state_hash = ?
      AND used_at IS NULL
  `).bind(stateHash).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    return json({
      error: "oidc_state_already_consumed",
      request_id: requestId
    }, 400);
  }
  if (googleError) {
    return oidcAuthorizeError(
      state.redirect_uri,
      state.client_state,
      "access_denied"
    );
  }
  if (!code) {
    return oidcAuthorizeError(
      state.redirect_uri,
      state.client_state,
      "server_error",
      "google authorization code missing"
    );
  }
  let verified;
  try {
    const token = await exchangeGoogleCode(
      code,
      state.google_pkce_verifier,
      env,
      oidcGoogleCallbackUri(env)
    );
    verified = await verifyGoogleIdToken(
      token.id_token,
      state.google_nonce,
      env
    );
  } catch (err) {
    console.error(JSON.stringify({
      request_id: requestId,
      event: "oidc_google_verification_failed",
      detail: String(err?.message || err).slice(0, 200)
    }));
    return oidcAuthorizeError(
      state.redirect_uri,
      state.client_state,
      "server_error",
      "upstream identity verification failed"
    );
  }
  const subjectId = String(verified.sub || "");
  let binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = 'google'
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
      AND tb.identity_scope = ?
    LIMIT 1
  `).bind(
    subjectId,
    GOOGLE_AUTH_CONTEXT,
    GOOGLE_AUTH_IDENTITY_SCOPE
  ).first();
  if (!binding) {
    try {
      binding = await ensureGooglePrincipalBinding(env, verified, request, requestId);
    } catch (err) {
      console.error(JSON.stringify({
        event: "oidc_google_principal_provision_failed",
        request_id: requestId,
        error: String(err?.message || err)
      }));
      return oidcAuthorizeError(
        state.redirect_uri,
        state.client_state,
        "server_error",
        "GENNY principal provisioning failed"
      );
    }
  }
  const rawCode = randomUrlSafe(48);
  const codeHash = await sha256Hex(rawCode);
  const expiresAt = new Date(Date.now() + 2 * 60 * 1e3).toISOString();
  await env.DB.prepare(`
    INSERT INTO oidc_codes (
      code_hash,
      client_id,
      redirect_uri,
      principal_id,
      scope,
      nonce,
      code_challenge,
      code_challenge_method,
      email,
      email_verified,
      name,
      picture,
      expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    codeHash,
    state.client_id,
    state.redirect_uri,
    binding.principal_id,
    state.scope,
    state.nonce,
    state.code_challenge,
    state.code_challenge_method,
    verified.email || null,
    verified.email_verified === true ? 1 : 0,
    verified.name || null,
    verified.picture || null,
    expiresAt
  ).run();
  return oidcRedirect(state.redirect_uri, {
    code: rawCode,
    state: state.client_state
  });
}
__name(oidcGoogleCallback, "oidcGoogleCallback");
async function oidcToken(request, env, requestId) {
  const contentType = String(
    request.headers.get("content-type") || ""
  ).toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return json({
      error: "invalid_request",
      request_id: requestId
    }, 400);
  }
  const form = await request.formData();
  const grantType = String(form.get("grant_type") || "");
  const code = String(form.get("code") || "");
  const redirectUri = String(form.get("redirect_uri") || "");
  const codeVerifier = String(form.get("code_verifier") || "");
  if (grantType !== "authorization_code" || !code || !redirectUri || !codeVerifier) {
    return json({
      error: "invalid_request",
      request_id: requestId
    }, 400);
  }
  const creds = oidcClientCredentials(request, form);
  if (!creds.client_id || !creds.client_secret) {
    return json({
      error: "invalid_client",
      request_id: requestId
    }, 401);
  }
  const client = await loadOidcClient(
    env,
    creds.client_id,
    redirectUri
  );
  if (!client || !client.secret_hash) {
    return json({
      error: "invalid_client",
      request_id: requestId
    }, 401);
  }
  const presentedSecretHash = await sha256Hex(creds.client_secret);
  if (!constantTimeEqual(presentedSecretHash, client.secret_hash)) {
    return json({
      error: "invalid_client",
      request_id: requestId
    }, 401);
  }
  if (!await oidcClientGrantAllowed(env, client)) {
    return json({
      error: "unauthorized_client",
      request_id: requestId
    }, 403);
  }
  const codeHash = await sha256Hex(code);
  const authCode = await env.DB.prepare(`
    SELECT *
    FROM oidc_codes
    WHERE code_hash = ?
      AND client_id = ?
      AND redirect_uri = ?
    LIMIT 1
  `).bind(
    codeHash,
    client.id,
    redirectUri
  ).first();
  if (!authCode || authCode.used_at || Date.parse(authCode.expires_at) <= Date.now()) {
    return json({
      error: "invalid_grant",
      request_id: requestId
    }, 400);
  }
  if (authCode.code_challenge_method !== "S256" || !constantTimeEqual(
    await sha256B64url(codeVerifier),
    authCode.code_challenge
  )) {
    return json({
      error: "invalid_grant",
      request_id: requestId
    }, 400);
  }
  const consumed = await env.DB.prepare(`
    UPDATE oidc_codes
    SET used_at = CURRENT_TIMESTAMP
    WHERE code_hash = ?
      AND used_at IS NULL
  `).bind(codeHash).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    return json({
      error: "invalid_grant",
      request_id: requestId
    }, 400);
  }
  const now = Math.floor(Date.now() / 1e3);
  const idTokenExp = now + 5 * 60;
  const accessTokenSeconds = 60 * 60;
  const rawAccessToken = randomUrlSafe(48);
  const accessTokenHash = await sha256Hex(rawAccessToken);
  const accessTokenExpiresAt = new Date(
    Date.now() + accessTokenSeconds * 1e3
  ).toISOString();
  const idToken = await signJwt({
    iss: oidcIssuer(env),
    aud: client.id,
    sub: authCode.principal_id,
    typ: "ID",
    nonce: authCode.nonce || void 0,
    email: authCode.email || void 0,
    email_verified: authCode.email_verified === 1,
    name: authCode.name || void 0,
    picture: authCode.picture || void 0,
    auth_time: now,
    iat: now,
    nbf: now - 5,
    exp: idTokenExp
  }, env);
  await env.DB.prepare(`
    INSERT INTO oidc_access_tokens (
      token_hash,
      client_id,
      principal_id,
      scope,
      email,
      email_verified,
      name,
      picture,
      expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    accessTokenHash,
    client.id,
    authCode.principal_id,
    authCode.scope,
    authCode.email || null,
    authCode.email_verified === 1 ? 1 : 0,
    authCode.name || null,
    authCode.picture || null,
    accessTokenExpiresAt
  ).run();
  return json({
    access_token: rawAccessToken,
    token_type: "Bearer",
    expires_in: accessTokenSeconds,
    scope: authCode.scope,
    id_token: idToken
  });
}
__name(oidcToken, "oidcToken");
async function oidcUserInfo(request, env, requestId) {
  const auth = String(request.headers.get("authorization") || "");
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return json({
      error: "invalid_token",
      request_id: requestId
    }, 401);
  }
  const tokenHash = await sha256Hex(match[1].trim());
  const token = await env.DB.prepare(`
    SELECT *
    FROM oidc_access_tokens
    WHERE token_hash = ?
      AND revoked_at IS NULL
      AND datetime(expires_at) > datetime('now')
    LIMIT 1
  `).bind(tokenHash).first();
  if (!token) {
    return json({
      error: "invalid_token",
      request_id: requestId
    }, 401);
  }
  return json({
    sub: token.principal_id,
    email: token.email || void 0,
    email_verified: token.email_verified === 1,
    name: token.name || void 0,
    picture: token.picture || void 0
  });
}
__name(oidcUserInfo, "oidcUserInfo");
async function startGoogleOAuth(request, env, requestId) {
  if (!env.GOOGLE_OAUTH_CLIENT_ID) {
    return json({ error: "google_oauth_not_configured", request_id: requestId }, 503);
  }
  const url = new URL(request.url);
  const clientId = String(url.searchParams.get("client_id") || "").trim();
  const redirectUri = String(url.searchParams.get("redirect_uri") || "").trim();
  const clientState = String(url.searchParams.get("state") || "").trim();
  if (!clientId || !redirectUri) {
    return json({ error: "oauth_client_and_redirect_required", request_id: requestId }, 400);
  }
  if (clientState.length > 512) {
    return json({ error: "oauth_client_state_too_large", request_id: requestId }, 400);
  }
  const client = await loadOAuthClient(env, clientId, redirectUri);
  if (!client) {
    await audit(env, request, {
      event_type: "oauth.google.start",
      decision: "deny",
      metadata: { client_id: clientId, reason: "unregistered_client_or_redirect" },
      request_id: requestId
    });
    return json({ error: "invalid_oauth_client", request_id: requestId }, 400);
  }
  const rawState = randomUrlSafe(32);
  const nonce = randomUrlSafe(32);
  const verifier = randomUrlSafe(48);
  const challenge = await sha256B64url(verifier);
  const stateHash = await sha256Hex(rawState);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1e3).toISOString();
  await env.DB.prepare(`
    INSERT INTO oauth_states (
      state_hash, client_id, redirect_uri, client_state,
      identity_scope, nonce, google_pkce_verifier, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    stateHash,
    client.id,
    redirectUri,
    clientState || null,
    client.default_identity_scope,
    nonce,
    verifier,
    expiresAt
  ).run();
  const callbackUri = googleOAuthCallbackUri(env);
  const google = new URL(GOOGLE_OAUTH_AUTH_ENDPOINT);
  google.searchParams.set("client_id", env.GOOGLE_OAUTH_CLIENT_ID);
  google.searchParams.set("redirect_uri", callbackUri);
  google.searchParams.set("response_type", "code");
  google.searchParams.set("scope", "openid email profile");
  google.searchParams.set("state", rawState);
  google.searchParams.set("nonce", nonce);
  google.searchParams.set("code_challenge", challenge);
  google.searchParams.set("code_challenge_method", "S256");
  await audit(env, request, {
    event_type: "oauth.google.start",
    decision: "allow",
    identity_scope: client.default_identity_scope,
    metadata: {
      client_id: client.id,
      redirect_uri: redirectUri
    },
    request_id: requestId
  });
  return redirectNoStore(google.toString());
}
__name(startGoogleOAuth, "startGoogleOAuth");
async function finishGoogleOAuth(request, env, requestId) {
  const url = new URL(request.url);
  const rawState = String(url.searchParams.get("state") || "").trim();
  const code = String(url.searchParams.get("code") || "").trim();
  const googleError = String(url.searchParams.get("error") || "").trim();
  if (!rawState) {
    return json({ error: "oauth_state_required", request_id: requestId }, 400);
  }
  const stateHash = await sha256Hex(rawState);
  const state = await env.DB.prepare(`
    SELECT
      os.state_hash,
      os.client_id,
      os.redirect_uri,
      os.client_state,
      os.identity_scope,
      os.nonce,
      os.google_pkce_verifier,
      os.expires_at,
      os.used_at,
      oc.status AS client_status
    FROM oauth_states os
    JOIN oauth_clients oc ON oc.id = os.client_id
    WHERE os.state_hash = ?
    LIMIT 1
  `).bind(stateHash).first();
  if (!state || state.used_at || state.client_status !== "active" || Date.parse(state.expires_at) <= Date.now()) {
    return json({ error: "invalid_or_expired_oauth_state", request_id: requestId }, 400);
  }
  const consumed = await env.DB.prepare(`
    UPDATE oauth_states
    SET used_at = CURRENT_TIMESTAMP
    WHERE state_hash = ?
      AND used_at IS NULL
      AND datetime(expires_at) > datetime('now')
  `).bind(stateHash).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    return json({ error: "oauth_state_already_consumed", request_id: requestId }, 400);
  }
  if (googleError) {
    await audit(env, request, {
      event_type: "oauth.google.callback",
      decision: "deny",
      identity_scope: state.identity_scope,
      metadata: {
        client_id: state.client_id,
        reason: "google_error",
        google_error: googleError
      },
      request_id: requestId
    });
    return redirectOAuthResult(
      state.redirect_uri,
      state.client_state,
      { error: "google_oauth_denied" }
    );
  }
  if (!code) {
    return redirectOAuthResult(
      state.redirect_uri,
      state.client_state,
      { error: "google_oauth_code_missing" }
    );
  }
  let tokens;
  let claims;
  try {
    tokens = await exchangeGoogleCode(
      code,
      state.google_pkce_verifier,
      env
    );
    claims = await verifyGoogleIdToken(
      tokens.id_token,
      state.nonce,
      env
    );
  } catch (err) {
    await audit(env, request, {
      event_type: "oauth.google.callback",
      decision: "deny",
      identity_scope: state.identity_scope,
      metadata: {
        client_id: state.client_id,
        reason: "google_token_verification_failed",
        detail: String(err?.message || err).slice(0, 200)
      },
      request_id: requestId
    });
    return redirectOAuthResult(
      state.redirect_uri,
      state.client_state,
      { error: "google_identity_verification_failed" }
    );
  }
  const subjectId = String(claims.sub || "");
  const binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = 'google'
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
      AND tb.identity_scope = ?
    LIMIT 1
  `).bind(
    subjectId,
    GOOGLE_AUTH_CONTEXT,
    GOOGLE_AUTH_IDENTITY_SCOPE
  ).first();
  if (!binding) {
    await audit(env, request, {
      event_type: "oauth.google.callback",
      decision: "deny",
      identity_scope: state.identity_scope,
      metadata: {
        client_id: state.client_id,
        transport: "google",
        context_id: GOOGLE_AUTH_CONTEXT,
        reason: "no_active_binding"
      },
      request_id: requestId
    });
    return redirectOAuthResult(
      state.redirect_uri,
      state.client_state,
      { error: "genny_identity_unbound" }
    );
  }
  const rawCode = randomUrlSafe(32);
  const codeHash = await sha256Hex(rawCode);
  const expiresAt = new Date(Date.now() + 2 * 60 * 1e3).toISOString();
  await env.DB.prepare(`
    INSERT INTO oauth_codes (
      code_hash, client_id, redirect_uri, principal_id,
      transport, subject_id, context_id, identity_scope,
      assurance_level, expires_at
    ) VALUES (?, ?, ?, ?, 'google', ?, ?, ?, 1, ?)
  `).bind(
    codeHash,
    state.client_id,
    state.redirect_uri,
    binding.principal_id,
    subjectId,
    GOOGLE_AUTH_CONTEXT,
    state.identity_scope,
    expiresAt
  ).run();
  await audit(env, request, {
    event_type: "oauth.google.callback",
    principal_id: binding.principal_id,
    identity_scope: state.identity_scope,
    decision: "allow",
    metadata: {
      client_id: state.client_id,
      transport: "google",
      context_id: GOOGLE_AUTH_CONTEXT,
      binding_id: binding.id
    },
    request_id: requestId
  });
  return redirectOAuthResult(
    state.redirect_uri,
    state.client_state,
    { code: rawCode }
  );
}
__name(finishGoogleOAuth, "finishGoogleOAuth");
async function redeemOAuthCode(request, env, requestId) {
  const body = await readJson(request);
  const clientId = String(body?.client_id || "").trim();
  const redirectUri = String(body?.redirect_uri || "").trim();
  const rawCode = String(body?.code || "").trim();
  const clientSessionId = String(body?.client_session_id || "").trim();
  if (!clientId || !redirectUri || !rawCode || !clientSessionId) {
    return json({
      error: "oauth_token_fields_required",
      request_id: requestId
    }, 400);
  }
  const client = await loadOAuthClient(env, clientId, redirectUri);
  if (!client || !client.service_principal_id) {
    return json({
      error: "oauth_client_not_ready",
      request_id: requestId
    }, 503);
  }
  const serviceSession = await env.DB.prepare(`
    SELECT
      s.id,
      s.principal_id,
      s.device_id,
      s.assurance_level,
      s.expires_at,
      p.status AS principal_status,
      d.status AS device_status,
      d.revoked_at AS device_revoked_at
    FROM sessions s
    JOIN principals p ON p.id = s.principal_id
    JOIN devices d ON d.id = s.device_id
      AND d.principal_id = s.principal_id
    WHERE s.id = ?
      AND s.revoked_at IS NULL
      AND datetime(s.expires_at) > datetime('now')
    LIMIT 1
  `).bind(clientSessionId).first();
  if (!serviceSession || serviceSession.principal_id !== client.service_principal_id || serviceSession.principal_status !== "active" || serviceSession.device_status !== "active" || serviceSession.device_revoked_at) {
    return json({ error: "invalid_client_session", request_id: requestId }, 401);
  }
  const requiredAssurance = capabilityAssurance("federation.exchange");
  if (Number(serviceSession.assurance_level) < requiredAssurance) {
    return json({
      error: "step_up_required",
      required_assurance: requiredAssurance,
      request_id: requestId
    }, 403);
  }
  const federationGrants = await env.DB.prepare(`
    SELECT effect
    FROM grants
    WHERE principal_id = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND identity_scope = ?
      AND (capability = 'federation.exchange' OR capability = '*')
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(
    serviceSession.principal_id,
    client.default_identity_scope
  ).all();
  const grantRows = federationGrants.results || [];
  const denied = grantRows.some((g) => g.effect === "deny");
  const allowed = grantRows.some((g) => g.effect === "allow");
  if (denied || !allowed) {
    return json({
      error: denied ? "explicit_deny" : "no_federation_grant",
      request_id: requestId
    }, 403);
  }
  const codeHash = await sha256Hex(rawCode);
  const oauthCode = await env.DB.prepare(`
    SELECT *
    FROM oauth_codes
    WHERE code_hash = ?
      AND client_id = ?
      AND redirect_uri = ?
    LIMIT 1
  `).bind(codeHash, client.id, redirectUri).first();
  if (!oauthCode || oauthCode.used_at || Date.parse(oauthCode.expires_at) <= Date.now()) {
    return json({
      error: "invalid_or_expired_oauth_code",
      request_id: requestId
    }, 400);
  }
  const consumed = await env.DB.prepare(`
    UPDATE oauth_codes
    SET used_at = CURRENT_TIMESTAMP
    WHERE code_hash = ?
      AND used_at IS NULL
      AND datetime(expires_at) > datetime('now')
  `).bind(codeHash).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    return json({
      error: "oauth_code_already_consumed",
      request_id: requestId
    }, 400);
  }
  const binding = await env.DB.prepare(`
    SELECT id
    FROM transport_bindings
    WHERE transport = ?
      AND subject_id = ?
      AND context_id = ?
      AND principal_id = ?
      AND status = 'active'
      AND revoked_at IS NULL
      AND identity_scope = ?
    LIMIT 1
  `).bind(
    oauthCode.transport,
    oauthCode.subject_id,
    oauthCode.context_id,
    oauthCode.principal_id,
    oauthCode.transport === "google" ? GOOGLE_AUTH_IDENTITY_SCOPE : oauthCode.identity_scope
  ).first();
  if (!binding) {
    return json({ error: "binding_revoked", request_id: requestId }, 403);
  }
  const sessionId = crypto.randomUUID();
  const sessionExpiresAt = new Date(
    Math.min(
      Date.parse(serviceSession.expires_at),
      Date.now() + 60 * 60 * 1e3
    )
  ).toISOString();
  await env.DB.prepare(`
    INSERT INTO federated_sessions (
      id, principal_id, client_principal_id, client_session_id,
      transport, subject_id, context_id, binding_id,
      assurance_level, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    sessionId,
    oauthCode.principal_id,
    serviceSession.principal_id,
    serviceSession.id,
    oauthCode.transport,
    oauthCode.subject_id,
    oauthCode.context_id,
    binding.id,
    oauthCode.assurance_level,
    sessionExpiresAt
  ).run();
  const now = Math.floor(Date.now() / 1e3);
  const jwtExpires = Math.min(
    Math.floor(Date.parse(sessionExpiresAt) / 1e3),
    now + 5 * 60
  );
  const assertion = await signJwt({
    iss: env.ISSUER,
    aud: `genny-product:${client.id}`,
    sub: oauthCode.principal_id,
    jti: crypto.randomUUID(),
    typ: "genny.login",
    principal_id: oauthCode.principal_id,
    session_id: sessionId,
    client_id: client.id,
    client_principal_id: serviceSession.principal_id,
    identity_scope: oauthCode.identity_scope,
    assurance_level: Number(oauthCode.assurance_level),
    authn_provider: oauthCode.transport,
    iat: now,
    nbf: now - 5,
    exp: jwtExpires
  }, env);
  await audit(env, request, {
    event_type: "oauth.token",
    principal_id: oauthCode.principal_id,
    device_id: serviceSession.device_id,
    session_id: sessionId,
    identity_scope: oauthCode.identity_scope,
    capability: "federation.exchange",
    decision: "allow",
    metadata: {
      client_id: client.id,
      client_principal_id: serviceSession.principal_id,
      transport: oauthCode.transport,
      context_id: oauthCode.context_id,
      binding_id: binding.id
    },
    request_id: requestId
  });
  return json({
    token_type: "Bearer",
    assertion,
    session_id: sessionId,
    principal_id: oauthCode.principal_id,
    assurance_level: Number(oauthCode.assurance_level),
    expires_at: sessionExpiresAt,
    request_id: requestId
  });
}
__name(redeemOAuthCode, "redeemOAuthCode");
async function loadOAuthClient(env, clientId, redirectUri) {
  return env.DB.prepare(`
    SELECT
      oc.id,
      oc.display_name,
      oc.service_principal_id,
      oc.default_identity_scope,
      oc.status
    FROM oauth_clients oc
    JOIN oauth_client_redirects r
      ON r.client_id = oc.id
    WHERE oc.id = ?
      AND oc.status = 'active'
      AND r.redirect_uri = ?
      AND r.status = 'active'
    LIMIT 1
  `).bind(clientId, redirectUri).first();
}
__name(loadOAuthClient, "loadOAuthClient");
function googleOAuthCallbackUri(env) {
  return String(
    env.GOOGLE_OAUTH_REDIRECT_URI || "https://api.gennyauth.com/v1/oauth/google/callback"
  ).trim();
}
__name(googleOAuthCallbackUri, "googleOAuthCallbackUri");
async function exchangeGoogleCode(code, verifier, env, redirectUri = googleOAuthCallbackUri(env)) {
  if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new Error("google_oauth_not_configured");
  }
  const form = new URLSearchParams();
  form.set("code", code);
  form.set("client_id", env.GOOGLE_OAUTH_CLIENT_ID);
  form.set("client_secret", env.GOOGLE_OAUTH_CLIENT_SECRET);
  form.set("redirect_uri", redirectUri);
  form.set("grant_type", "authorization_code");
  form.set("code_verifier", verifier);
  const res = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "accept": "application/json"
    },
    body: form.toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id_token) {
    throw new Error(`google_token_exchange_failed:${res.status}`);
  }
  return data;
}
__name(exchangeGoogleCode, "exchangeGoogleCode");
async function verifyGoogleIdToken(jwt, expectedNonce, env) {
  if (typeof jwt !== "string") throw new Error("missing_google_id_token");
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("invalid_google_id_token");
  const header = JSON.parse(
    new TextDecoder().decode(fromB64url(parts[0]))
  );
  const payload = JSON.parse(
    new TextDecoder().decode(fromB64url(parts[1]))
  );
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("invalid_google_id_token_header");
  }
  const jwksRes = await fetch(GOOGLE_OAUTH_JWKS_ENDPOINT, {
    headers: { "accept": "application/json" }
  });
  if (!jwksRes.ok) {
    throw new Error(`google_jwks_failed:${jwksRes.status}`);
  }
  const jwks = await jwksRes.json();
  const jwk = (jwks.keys || []).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("google_signing_key_not_found");
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    fromB64url(parts[2]),
    enc.encode(`${parts[0]}.${parts[1]}`)
  );
  if (!ok) throw new Error("bad_google_id_token_signature");
  const now = Math.floor(Date.now() / 1e3);
  const issuerOk = payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com";
  if (!issuerOk) throw new Error("invalid_google_issuer");
  if (payload.aud !== env.GOOGLE_OAUTH_CLIENT_ID) {
    throw new Error("invalid_google_audience");
  }
  if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= now) {
    throw new Error("expired_google_id_token");
  }
  if (!payload.sub) throw new Error("missing_google_subject");
  if (payload.nonce !== expectedNonce) throw new Error("invalid_google_nonce");
  if (payload.email_verified !== true && payload.email_verified !== "true") {
    throw new Error("google_email_not_verified");
  }
  return payload;
}
__name(verifyGoogleIdToken, "verifyGoogleIdToken");
function redirectOAuthResult(redirectUri, clientState, params) {
  const out = new URL(redirectUri);
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== void 0 && value !== null && value !== "") {
      out.searchParams.set(key, String(value));
    }
  }
  if (clientState) {
    out.searchParams.set("state", clientState);
  }
  return redirectNoStore(out.toString());
}
__name(redirectOAuthResult, "redirectOAuthResult");
function redirectNoStore(location) {
  return new Response(null, {
    status: 302,
    headers: {
      "location": location,
      "cache-control": "no-store",
      "pragma": "no-cache",
      "referrer-policy": "no-referrer"
    }
  });
}
__name(redirectNoStore, "redirectNoStore");
function randomUrlSafe(length = 32) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return b64url(bytes);
}
__name(randomUrlSafe, "randomUrlSafe");
async function sha256B64url(value) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    enc.encode(String(value))
  );
  return b64url(new Uint8Array(digest));
}
__name(sha256B64url, "sha256B64url");
async function sha256Hex(value) {
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      enc.encode(String(value))
    )
  );
  return Array.from(digest).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
async function createChallenge(request, env, requestId) {
  const body = await readJson(request);
  if (!body?.principal_id || !body?.device_id) return json({ error: "principal_id_and_device_id_required", request_id: requestId }, 400);
  const device = await env.DB.prepare(`
    SELECT d.id, d.principal_id, d.status, d.assurance_level
    FROM devices d JOIN principals p ON p.id = d.principal_id
    WHERE d.id = ? AND d.principal_id = ? AND d.status = 'active' AND p.status = 'active'
  `).bind(body.device_id, body.principal_id).first();
  if (!device) return json({ error: "unknown_or_revoked_device", request_id: requestId }, 401);
  const id = crypto.randomUUID();
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const ttl = clampInt(env.CHALLENGE_TTL_SECONDS, 30, 300, 120);
  const expiresAt = new Date(Date.now() + ttl * 1e3).toISOString();
  await env.DB.prepare("INSERT INTO challenges (id, principal_id, device_id, nonce, expires_at) VALUES (?, ?, ?, ?, ?)").bind(id, body.principal_id, body.device_id, nonce, expiresAt).run();
  await audit(env, request, { event_type: "challenge.created", principal_id: body.principal_id, device_id: body.device_id, decision: "allow", metadata: { challenge_id: id }, request_id: requestId });
  return json({ challenge_id: id, nonce, expires_at: expiresAt, algorithm: "ECDSA-P256-SHA256" });
}
__name(createChallenge, "createChallenge");
async function createSession(request, env, requestId) {
  const body = await readJson(request);
  const required = ["challenge_id", "principal_id", "device_id", "signature"];
  if (!required.every((k) => body?.[k])) return json({ error: "missing_session_fields", request_id: requestId }, 400);
  const row = await env.DB.prepare(`
    SELECT c.id, c.nonce, c.expires_at, c.used_at, d.public_jwk, d.assurance_level, d.status AS device_status, p.status AS principal_status
    FROM challenges c
    JOIN devices d ON d.id = c.device_id AND d.principal_id = c.principal_id
    JOIN principals p ON p.id = c.principal_id
    WHERE c.id = ? AND c.principal_id = ? AND c.device_id = ?
  `).bind(body.challenge_id, body.principal_id, body.device_id).first();
  if (!row || row.used_at || row.device_status !== "active" || row.principal_status !== "active" || Date.parse(row.expires_at) <= Date.now()) {
    await audit(env, request, { event_type: "session.authentication", principal_id: body.principal_id, device_id: body.device_id, decision: "deny", metadata: { reason: "invalid_challenge" }, request_id: requestId });
    return json({ error: "invalid_or_expired_challenge", request_id: requestId }, 401);
  }
  const publicKey = await crypto.subtle.importKey("jwk", JSON.parse(row.public_jwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const message = enc.encode(`GENNY-AUTH-V1
${body.challenge_id}
${body.principal_id}
${body.device_id}
${row.nonce}`);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, fromB64url(body.signature), message);
  if (!ok) {
    await audit(env, request, { event_type: "session.authentication", principal_id: body.principal_id, device_id: body.device_id, decision: "deny", metadata: { reason: "bad_signature" }, request_id: requestId });
    return json({ error: "authentication_failed", request_id: requestId }, 401);
  }
  const sessionId = crypto.randomUUID();
  const sessionExpires = new Date(Date.now() + 12 * 60 * 60 * 1e3).toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE challenges SET used_at = CURRENT_TIMESTAMP WHERE id = ? AND used_at IS NULL").bind(body.challenge_id),
    env.DB.prepare("INSERT INTO sessions (id, principal_id, device_id, assurance_level, expires_at) VALUES (?, ?, ?, ?, ?)").bind(sessionId, body.principal_id, body.device_id, row.assurance_level, sessionExpires),
    env.DB.prepare("UPDATE devices SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?").bind(body.device_id)
  ]);
  await audit(env, request, { event_type: "session.authentication", principal_id: body.principal_id, device_id: body.device_id, session_id: sessionId, decision: "allow", request_id: requestId });
  return json({ session_id: sessionId, assurance_level: row.assurance_level, expires_at: sessionExpires });
}
__name(createSession, "createSession");
async function sha256Id(value) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", enc.encode(value))
  );
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Id, "sha256Id");
async function requireFederationClient(request, env, requestId, clientSessionId, capability, identityScope) {
  const client = await env.DB.prepare(`
    SELECT
      s.id,
      s.principal_id,
      s.device_id,
      s.assurance_level,
      s.expires_at,
      s.revoked_at,
      p.status AS principal_status,
      d.status AS device_status,
      d.revoked_at AS device_revoked_at
    FROM sessions s
    JOIN principals p ON p.id = s.principal_id
    JOIN devices d ON d.id = s.device_id AND d.principal_id = s.principal_id
    WHERE s.id = ?
  `).bind(clientSessionId).first();
  if (!client || client.revoked_at || client.device_revoked_at || client.principal_status !== "active" || client.device_status !== "active" || Date.parse(client.expires_at) <= Date.now()) {
    return {
      response: json(
        { error: "invalid_client_session", request_id: requestId },
        401
      )
    };
  }
  const requiredAssurance = capabilityAssurance(capability);
  if (Number(client.assurance_level) < requiredAssurance) {
    await audit(env, request, {
      event_type: capability,
      principal_id: client.principal_id,
      device_id: client.device_id,
      session_id: client.id,
      identity_scope: identityScope,
      capability,
      decision: "deny",
      metadata: {
        reason: "step_up_required",
        required_assurance: requiredAssurance,
        actual_assurance: Number(client.assurance_level)
      },
      request_id: requestId
    });
    return {
      response: json({
        error: "step_up_required",
        required_assurance: requiredAssurance,
        request_id: requestId
      }, 403)
    };
  }
  const grants = await env.DB.prepare(`
    SELECT id, effect
    FROM grants
    WHERE principal_id = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND identity_scope = ?
      AND (capability = ? OR capability = '*')
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(client.principal_id, identityScope, capability).all();
  const rows = grants.results || [];
  const denied = rows.some((g) => g.effect === "deny");
  const allowed = rows.some((g) => g.effect === "allow");
  if (denied || !allowed) {
    await audit(env, request, {
      event_type: capability,
      principal_id: client.principal_id,
      device_id: client.device_id,
      session_id: client.id,
      identity_scope: identityScope,
      capability,
      decision: "deny",
      metadata: { reason: denied ? "explicit_deny" : "no_grant" },
      request_id: requestId
    });
    return {
      response: json({
        error: denied ? "explicit_deny" : "no_federation_grant",
        request_id: requestId
      }, 403)
    };
  }
  return { client };
}
__name(requireFederationClient, "requireFederationClient");
async function provisionFederatedPrincipal(request, env, requestId) {
  const body = await readJson(request);
  const transport = String(body?.transport || "").trim().toLowerCase();
  const subjectId = String(body?.subject_id || "").trim();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  const clientSessionId = String(body?.client_session_id || "").trim();
  if (!transport || !subjectId || !contextId || !identityScope || !clientSessionId) {
    return json({
      error: "federated_provision_fields_required",
      request_id: requestId
    }, 400);
  }
  if (transport !== "supabase" || contextId !== "openpair") {
    return json({
      error: "federation_context_denied",
      request_id: requestId
    }, 403);
  }
  const checked = await requireFederationClient(
    request,
    env,
    requestId,
    clientSessionId,
    "federation.provision",
    identityScope
  );
  if (checked.response) return checked.response;
  const client = checked.client;
  let binding = await env.DB.prepare(`
    SELECT id, principal_id, status, revoked_at
    FROM transport_bindings
    WHERE transport = ?
      AND subject_id = ?
      AND context_id = ?
      AND identity_scope = ?
    LIMIT 1
  `).bind(transport, subjectId, contextId, identityScope).first();
  if (binding?.status === "revoked" || binding?.revoked_at) {
    return json({
      error: "binding_revoked",
      request_id: requestId
    }, 403);
  }
  let principalId = binding?.principal_id || null;
  let created = false;
  if (!binding) {
    const subjectHash = await sha256Id(
      `${transport}
${contextId}
${subjectId}`
    );
    principalId = `openpair-human-${subjectHash.slice(0, 32)}`;
    const bindingId = `binding-${crypto.randomUUID()}`;
    await env.DB.batch([
      env.DB.prepare(`
        INSERT OR IGNORE INTO principals (
          id, display_name, status
        ) VALUES (?, ?, 'active')
      `).bind(principalId, "OpenPair member"),
      env.DB.prepare(`
        INSERT OR IGNORE INTO transport_bindings (
          id, transport, subject_id, context_id,
          principal_id, identity_scope, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'active')
      `).bind(
        bindingId,
        transport,
        subjectId,
        contextId,
        principalId,
        identityScope
      )
    ]);
    binding = await env.DB.prepare(`
      SELECT id, principal_id, status, revoked_at
      FROM transport_bindings
      WHERE transport = ?
        AND subject_id = ?
        AND context_id = ?
        AND identity_scope = ?
      LIMIT 1
    `).bind(transport, subjectId, contextId, identityScope).first();
    if (!binding || binding.status !== "active" || binding.revoked_at) {
      return json({
        error: "binding_provision_failed",
        request_id: requestId
      }, 500);
    }
    principalId = binding.principal_id;
    created = true;
  }
  const capabilities = [
    "profile.render",
    "relationship.establish",
    "relationship.read",
    "converse",
    "relationship.end"
  ];
  const grantStatements = capabilities.map(
    (capability) => env.DB.prepare(`
      INSERT INTO grants (
        id, principal_id, identity_scope, capability,
        effect, delegated_by
      )
      SELECT ?, ?, ?, ?, 'allow', ?
      WHERE NOT EXISTS (
        SELECT 1
        FROM grants
        WHERE principal_id = ?
          AND identity_scope = ?
          AND capability = ?
          AND effect = 'allow'
          AND revoked_at IS NULL
      )
    `).bind(
      `grant-${crypto.randomUUID()}`,
      principalId,
      identityScope,
      capability,
      client.principal_id,
      principalId,
      identityScope,
      capability
    )
  );
  await env.DB.batch(grantStatements);
  await audit(env, request, {
    event_type: "federation.provision",
    principal_id: client.principal_id,
    device_id: client.device_id,
    session_id: client.id,
    identity_scope: identityScope,
    capability: "federation.provision",
    decision: "allow",
    metadata: {
      transport,
      context_id: contextId,
      binding_id: binding.id,
      provisioned_principal_id: principalId,
      created
    },
    request_id: requestId
  });
  return json({
    provisioned: true,
    created,
    principal_id: principalId,
    binding_id: binding.id,
    identity_scope: identityScope,
    request_id: requestId
  });
}
__name(provisionFederatedPrincipal, "provisionFederatedPrincipal");
async function createFederatedSession(request, env, requestId) {
  const body = await readJson(request);
  const transport = String(body?.transport || "").trim().toLowerCase();
  const subjectId = String(body?.subject_id || "").trim();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  const clientSessionId = String(body?.client_session_id || "").trim();
  if (!transport || !subjectId || !contextId || !identityScope || !clientSessionId) {
    return json({ error: "federated_session_fields_required", request_id: requestId }, 400);
  }
  const client = await env.DB.prepare(`
    SELECT
      s.id,
      s.principal_id,
      s.device_id,
      s.assurance_level,
      s.expires_at,
      s.revoked_at,
      p.status AS principal_status,
      d.status AS device_status,
      d.revoked_at AS device_revoked_at
    FROM sessions s
    JOIN principals p ON p.id = s.principal_id
    JOIN devices d ON d.id = s.device_id AND d.principal_id = s.principal_id
    WHERE s.id = ?
  `).bind(clientSessionId).first();
  if (!client || client.revoked_at || client.device_revoked_at || client.principal_status !== "active" || client.device_status !== "active" || Date.parse(client.expires_at) <= Date.now()) {
    return json({ error: "invalid_client_session", request_id: requestId }, 401);
  }
  const requiredFederationAssurance = capabilityAssurance("federation.exchange");
  if (Number(client.assurance_level) < requiredFederationAssurance) {
    await audit(env, request, {
      event_type: "federation.exchange",
      principal_id: client.principal_id,
      device_id: client.device_id,
      session_id: client.id,
      identity_scope: identityScope,
      capability: "federation.exchange",
      decision: "deny",
      metadata: {
        transport,
        context_id: contextId,
        reason: "step_up_required",
        required_assurance: requiredFederationAssurance,
        actual_assurance: Number(client.assurance_level)
      },
      request_id: requestId
    });
    return json({
      error: "step_up_required",
      required_assurance: requiredFederationAssurance,
      request_id: requestId
    }, 403);
  }
  const federationGrants = await env.DB.prepare(`
    SELECT id, effect, identity_scope
    FROM grants
    WHERE principal_id = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND identity_scope = ?
      AND (capability = 'federation.exchange' OR capability = '*')
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(client.principal_id, identityScope).all();
  const federationRows = federationGrants.results || [];
  const federationDenied = federationRows.some((g) => g.effect === "deny");
  const federationAllowed = federationRows.some((g) => g.effect === "allow");
  if (federationDenied || !federationAllowed) {
    await audit(env, request, {
      event_type: "federation.exchange",
      principal_id: client.principal_id,
      device_id: client.device_id,
      session_id: client.id,
      identity_scope: identityScope,
      capability: "federation.exchange",
      decision: "deny",
      metadata: { transport, context_id: contextId, reason: federationDenied ? "explicit_deny" : "no_grant" },
      request_id: requestId
    });
    return json({ error: federationDenied ? "explicit_deny" : "no_federation_grant", request_id: requestId }, 403);
  }
  const binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = ?
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
      AND (tb.identity_scope = ? OR tb.identity_scope = '*')
    ORDER BY CASE WHEN tb.identity_scope = ? THEN 0 ELSE 1 END
    LIMIT 1
  `).bind(transport, subjectId, contextId, identityScope, identityScope).first();
  if (!binding) {
    await audit(env, request, {
      event_type: "federation.exchange",
      principal_id: client.principal_id,
      device_id: client.device_id,
      session_id: client.id,
      identity_scope: identityScope,
      capability: "federation.exchange",
      decision: "deny",
      metadata: { transport, context_id: contextId, reason: "no_active_binding" },
      request_id: requestId
    });
    return json({ error: "no_active_binding", request_id: requestId }, 403);
  }
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(
    Math.min(Date.parse(client.expires_at), Date.now() + 60 * 60 * 1e3)
  ).toISOString();
  await env.DB.prepare(`
    INSERT INTO federated_sessions (
      id, principal_id, client_principal_id, client_session_id,
      transport, subject_id, context_id, binding_id,
      assurance_level, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).bind(
    sessionId,
    binding.principal_id,
    client.principal_id,
    client.id,
    transport,
    subjectId,
    contextId,
    binding.id,
    expiresAt
  ).run();
  await audit(env, request, {
    event_type: "federation.exchange",
    principal_id: binding.principal_id,
    device_id: client.device_id,
    session_id: sessionId,
    identity_scope: identityScope,
    capability: "federation.exchange",
    decision: "allow",
    metadata: {
      client_principal_id: client.principal_id,
      client_session_id: client.id,
      binding_id: binding.id,
      transport,
      context_id: contextId
    },
    request_id: requestId
  });
  return json({
    session_id: sessionId,
    principal_id: binding.principal_id,
    assurance_level: 1,
    expires_at: expiresAt,
    client_principal_id: client.principal_id,
    binding_id: binding.id,
    request_id: requestId
  });
}
__name(createFederatedSession, "createFederatedSession");
async function loadAuthorizationSession(env, sessionId) {
  const direct = await env.DB.prepare(`
    SELECT
      s.id,
      s.principal_id,
      s.device_id,
      s.assurance_level,
      s.expires_at,
      s.revoked_at,
      p.status AS principal_status,
      d.status AS device_status,
      d.revoked_at AS device_revoked_at,
      'device' AS session_kind,
      NULL AS client_principal_id,
      NULL AS federation_context_id
    FROM sessions s
    JOIN principals p ON p.id = s.principal_id
    JOIN devices d ON d.id = s.device_id AND d.principal_id = s.principal_id
    WHERE s.id = ?
  `).bind(sessionId).first();
  if (direct) return direct;
  return env.DB.prepare(`
    SELECT
      fs.id,
      fs.principal_id,
      cs.device_id,
      fs.assurance_level,
      fs.expires_at,
      fs.revoked_at,
      hp.status AS principal_status,
      cd.status AS device_status,
      cd.revoked_at AS device_revoked_at,
      'federated' AS session_kind,
      fs.client_principal_id,
      fs.context_id AS federation_context_id
    FROM federated_sessions fs
    JOIN principals hp ON hp.id = fs.principal_id
    JOIN principals cp ON cp.id = fs.client_principal_id
    JOIN sessions cs ON cs.id = fs.client_session_id
    JOIN devices cd ON cd.id = cs.device_id AND cd.principal_id = cs.principal_id
    WHERE fs.id = ?
      AND cp.status = 'active'
      AND cs.revoked_at IS NULL
      AND datetime(cs.expires_at) > datetime('now')
  `).bind(sessionId).first();
}
__name(loadAuthorizationSession, "loadAuthorizationSession");
async function authorize(request, env, requestId) {
  const body = await readJson(request);
  if (!body?.session_id || !body?.identity_scope || !body?.capability) return json({ error: "session_identity_capability_required", request_id: requestId }, 400);
  const session = await loadAuthorizationSession(env, body.session_id);
  if (!session || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    return json({ authorized: false, reason: "invalid_session", request_id: requestId }, 401);
  }
  const grants = await env.DB.prepare(`
    SELECT id, capability, effect, identity_scope FROM grants
    WHERE principal_id = ? AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND (identity_scope = ? OR identity_scope = '*')
      AND (capability = ? OR capability = '*')
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(session.principal_id, body.identity_scope, body.capability).all();
  const rows = grants.results || [];
  const denied = rows.some((g) => g.effect === "deny");
  const allowRows = rows.filter((g) => g.effect === "allow");
  const specificity = /* @__PURE__ */ __name((g) => (g.identity_scope === body.identity_scope ? 2 : 0) + (g.capability === body.capability ? 1 : 0), "specificity");
  allowRows.sort(
    (a, b) => specificity(b) - specificity(a) || String(a.id).localeCompare(String(b.id))
  );
  const allowedGrant = !denied ? allowRows[0] : null;
  const allowed = Boolean(allowedGrant);
  if (!allowed) {
    await audit(env, request, { event_type: "authorization.decision", principal_id: session.principal_id, device_id: session.device_id, session_id: session.id, identity_scope: body.identity_scope, capability: body.capability, decision: "deny", request_id: requestId });
    return json({ authorized: false, reason: denied ? "explicit_deny" : "no_grant", request_id: requestId }, 403);
  }
  const requiredAssurance = capabilityAssurance(body.capability);
  if (session.assurance_level < requiredAssurance) {
    return json({ authorized: false, reason: "step_up_required", current_assurance: session.assurance_level, required_assurance: requiredAssurance, request_id: requestId }, 403);
  }
  const ttl = clampInt(env.ASSERTION_TTL_SECONDS, 60, 900, 300);
  const now = Math.floor(Date.now() / 1e3);
  const payload = {
    iss: env.ISSUER,
    aud: env.AUDIENCE,
    sub: session.principal_id,
    sid: session.id,
    did: session.device_id,
    aal: session.assurance_level,
    identity_scope: body.identity_scope,
    capabilities: [body.capability],
    grant_id: allowedGrant.id,
    iat: now,
    nbf: now - 5,
    exp: now + ttl,
    jti: crypto.randomUUID(),
    provenance: "gennyauth.site",
    ...session.client_principal_id ? { client_principal_id: session.client_principal_id } : {},
    ...session.federation_context_id ? { federation_context_id: session.federation_context_id } : {}
  };
  const assertion = await signJwt(payload, env);
  await audit(env, request, { event_type: "authorization.decision", principal_id: session.principal_id, device_id: session.device_id, session_id: session.id, identity_scope: body.identity_scope, capability: body.capability, decision: "allow", metadata: { jti: payload.jti, exp: payload.exp, grant_id: payload.grant_id }, request_id: requestId });
  return json({ authorized: true, assertion, expires_at: new Date(payload.exp * 1e3).toISOString(), request_id: requestId });
}
__name(authorize, "authorize");
async function delegateAuthority(request, env, requestId) {
  const body = await readJson(request);
  const sessionId = String(body?.session_id || "").trim();
  const targetPrincipalId = String(body?.target_principal_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  const capability = String(body?.capability || "").trim();
  if (!sessionId || !targetPrincipalId || !identityScope || !capability) {
    return json({
      error: "session_target_identity_capability_required",
      request_id: requestId
    }, 400);
  }
  if (identityScope === "*" || capability === "*") {
    return json({
      error: "wildcard_delegation_forbidden",
      request_id: requestId
    }, 400);
  }
  const session = await loadAuthorizationSession(env, sessionId);
  if (!session || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    return json({
      delegated: false,
      reason: "invalid_session",
      request_id: requestId
    }, 401);
  }
  if (session.session_kind !== "device") {
    return json({
      delegated: false,
      reason: "direct_session_required",
      request_id: requestId
    }, 403);
  }
  const requiredAssurance = capabilityAssurance("delegate.authority");
  if (Number(session.assurance_level) < requiredAssurance) {
    await audit(env, request, {
      event_type: "authority.delegation",
      principal_id: session.principal_id,
      device_id: session.device_id,
      session_id: session.id,
      identity_scope: identityScope,
      capability,
      decision: "deny",
      metadata: {
        reason: "step_up_required",
        target_principal_id: targetPrincipalId,
        required_assurance: requiredAssurance,
        actual_assurance: Number(session.assurance_level)
      },
      request_id: requestId
    });
    return json({
      delegated: false,
      reason: "step_up_required",
      current_assurance: Number(session.assurance_level),
      required_assurance: requiredAssurance,
      request_id: requestId
    }, 403);
  }
  const authorityRows = await env.DB.prepare(`
    SELECT id, effect
    FROM grants
    WHERE principal_id = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      AND identity_scope = ?
      AND (capability = 'delegate.authority' OR capability = '*')
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(session.principal_id, identityScope).all();
  const authority = authorityRows.results || [];
  const denied = authority.some((g) => g.effect === "deny");
  const allowed = authority.some((g) => g.effect === "allow");
  if (denied || !allowed) {
    await audit(env, request, {
      event_type: "authority.delegation",
      principal_id: session.principal_id,
      device_id: session.device_id,
      session_id: session.id,
      identity_scope: identityScope,
      capability,
      decision: "deny",
      metadata: {
        reason: denied ? "explicit_deny" : "no_delegate_authority",
        target_principal_id: targetPrincipalId
      },
      request_id: requestId
    });
    return json({
      delegated: false,
      reason: denied ? "explicit_deny" : "no_delegate_authority",
      request_id: requestId
    }, 403);
  }
  const target = await env.DB.prepare(`
    SELECT id, status
    FROM principals
    WHERE id = ?
  `).bind(targetPrincipalId).first();
  if (!target || target.status !== "active") {
    return json({
      delegated: false,
      reason: "target_principal_unavailable",
      request_id: requestId
    }, 404);
  }
  const existing = await env.DB.prepare(`
    SELECT id
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = ?
      AND effect = 'allow'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY created_at
    LIMIT 1
  `).bind(targetPrincipalId, identityScope, capability).first();
  if (existing) {
    return json({
      delegated: true,
      idempotent_replay: true,
      grant_id: existing.id,
      target_principal_id: targetPrincipalId,
      identity_scope: identityScope,
      capability,
      request_id: requestId
    });
  }
  const grantId = `grant-${crypto.randomUUID()}`;
  await env.DB.prepare(`
    INSERT INTO grants (
      id, principal_id, identity_scope, capability,
      effect, delegated_by
    ) VALUES (?, ?, ?, ?, 'allow', ?)
  `).bind(
    grantId,
    targetPrincipalId,
    identityScope,
    capability,
    session.principal_id
  ).run();
  await audit(env, request, {
    event_type: "authority.delegated",
    principal_id: session.principal_id,
    device_id: session.device_id,
    session_id: session.id,
    identity_scope: identityScope,
    capability,
    decision: "allow",
    metadata: {
      target_principal_id: targetPrincipalId,
      grant_id: grantId
    },
    request_id: requestId
  });
  return json({
    delegated: true,
    idempotent_replay: false,
    grant_id: grantId,
    target_principal_id: targetPrincipalId,
    identity_scope: identityScope,
    capability,
    request_id: requestId
  });
}
__name(delegateAuthority, "delegateAuthority");
async function authorizeExecutionRequest(request, env, requestId) {
  const body = await readJson(request);
  const clientSessionId = String(body?.client_session_id || "").trim();
  const transport = String(body?.transport || "").trim().toLowerCase();
  const subjectId = String(body?.subject_id || "").trim();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  const targetPrincipalId = String(body?.target_principal_id || "").trim();
  const capability = String(body?.capability || "").trim();
  const executionRequestId = String(body?.execution_request_id || "").trim();
  const requestSha256 = String(body?.request_sha256 || "").trim().toLowerCase();
  if (!clientSessionId || !transport || !subjectId || !contextId || !identityScope || !targetPrincipalId || !capability || !executionRequestId || !requestSha256) {
    return json({
      authorized: false,
      reason: "execution_request_fields_required",
      request_id: requestId
    }, 400);
  }
  if (identityScope === "*" || capability === "*" || !/^[a-z0-9._-]{1,64}$/.test(transport) || subjectId.length > 256 || contextId.length > 256 || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(identityScope) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(targetPrincipalId) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(capability) || !/^[A-Za-z0-9._:-]{1,128}$/.test(executionRequestId) || !/^[a-f0-9]{64}$/.test(requestSha256)) {
    return json({
      authorized: false,
      reason: "invalid_execution_request",
      request_id: requestId
    }, 400);
  }
  const client = await loadAuthorizationSession(env, clientSessionId);
  if (!client || client.session_kind !== "device" || client.revoked_at || client.device_revoked_at || client.principal_status !== "active" || client.device_status !== "active" || Date.parse(client.expires_at) <= Date.now()) {
    return json({
      authorized: false,
      reason: "invalid_client_session",
      request_id: requestId
    }, 401);
  }
  const requiredClientAssurance = capabilityAssurance("federation.exchange");
  if (Number(client.assurance_level) < requiredClientAssurance) {
    return json({
      authorized: false,
      reason: "client_step_up_required",
      current_assurance: Number(client.assurance_level),
      required_assurance: requiredClientAssurance,
      request_id: requestId
    }, 403);
  }
  const clientGrantRows = await env.DB.prepare(`
    SELECT id, effect
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'federation.exchange'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(client.principal_id, identityScope).all();
  const clientGrants = clientGrantRows.results || [];
  if (clientGrants.some((g) => g.effect === "deny") || !clientGrants.some((g) => g.effect === "allow")) {
    return json({
      authorized: false,
      reason: "client_not_authorized_to_attest_transport",
      request_id: requestId
    }, 403);
  }
  const attestor = await env.DB.prepare(`
    SELECT id
    FROM transport_attestors
    WHERE principal_id = ?
      AND transport = ?
      AND context_id = ?
      AND identity_scope = ?
      AND status = 'active'
      AND revoked_at IS NULL
    LIMIT 1
  `).bind(
    client.principal_id,
    transport,
    contextId,
    identityScope
  ).first();
  if (!attestor) {
    return json({
      authorized: false,
      reason: "untrusted_transport_attestor",
      request_id: requestId
    }, 403);
  }
  const binding = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      tb.transport,
      tb.subject_id,
      tb.context_id,
      tb.identity_scope,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = ?
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.identity_scope = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
    LIMIT 1
  `).bind(
    transport,
    subjectId,
    contextId,
    identityScope
  ).first();
  if (!binding) {
    return json({
      authorized: false,
      reason: "no_active_transport_binding",
      request_id: requestId
    }, 403);
  }
  const target = await env.DB.prepare(`
    SELECT id, status
    FROM principals
    WHERE id = ?
  `).bind(targetPrincipalId).first();
  if (!target || target.status !== "active") {
    return json({
      authorized: false,
      reason: "target_principal_unavailable",
      request_id: requestId
    }, 404);
  }
  const executorGrantRows = await env.DB.prepare(`
    SELECT id, effect, delegated_by
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END, created_at
  `).bind(targetPrincipalId, identityScope, capability).all();
  const executorGrants = executorGrantRows.results || [];
  const executorDenied = executorGrants.some((g) => g.effect === "deny");
  const executorGrant = executorGrants.find(
    (g) => g.effect === "allow" && g.delegated_by === binding.principal_id
  );
  if (executorDenied || !executorGrant) {
    return json({
      authorized: false,
      reason: executorDenied ? "target_explicitly_denied" : "no_initiator_delegated_target_grant",
      request_id: requestId
    }, 403);
  }
  const now = Math.floor(Date.now() / 1e3);
  const ttl = 360;
  const jti = crypto.randomUUID();
  const payload = {
    iss: env.ISSUER,
    aud: env.AUDIENCE,
    assertion_type: "execution_request",
    sub: binding.principal_id,
    client_principal_id: client.principal_id,
    client_device_id: client.device_id,
    client_session_id: client.id,
    transport_attestor_id: attestor.id,
    transport,
    transport_subject_id: subjectId,
    transport_context_id: contextId,
    transport_binding_id: binding.id,
    identity_scope: identityScope,
    target_principal_id: targetPrincipalId,
    capability,
    executor_grant_id: executorGrant.id,
    executor_grant_delegated_by: executorGrant.delegated_by,
    execution_request_id: executionRequestId,
    request_sha256: requestSha256,
    iat: now,
    nbf: now - 5,
    exp: now + ttl,
    jti,
    provenance: "gennyauth.site"
  };
  const assertion = await signJwt(payload, env);
  await audit(env, request, {
    event_type: "execution.request.authorization",
    principal_id: binding.principal_id,
    device_id: client.device_id,
    session_id: client.id,
    identity_scope: identityScope,
    capability,
    decision: "allow",
    metadata: {
      jti,
      target_principal_id: targetPrincipalId,
      executor_grant_id: executorGrant.id,
      executor_grant_delegated_by: executorGrant.delegated_by,
      client_principal_id: client.principal_id,
      transport_attestor_id: attestor.id,
      transport,
      subject_id: subjectId,
      context_id: contextId,
      binding_id: binding.id,
      execution_request_id: executionRequestId,
      request_sha256: requestSha256,
      exp: payload.exp
    },
    request_id: requestId
  });
  return json({
    authorized: true,
    assertion,
    expires_at: new Date(payload.exp * 1e3).toISOString(),
    initiator_principal_id: binding.principal_id,
    target_principal_id: targetPrincipalId,
    identity_scope: identityScope,
    capability,
    executor_grant_id: executorGrant.id,
    transport_binding_id: binding.id,
    transport_attestor_id: attestor.id,
    execution_request_id: executionRequestId,
    request_sha256: requestSha256,
    request_id: requestId
  });
}
__name(authorizeExecutionRequest, "authorizeExecutionRequest");
async function introspectExecutionRequest(request, env, requestId) {
  const body = await readJson(request);
  const assertion = body?.assertion;
  const expectedIdentityScope = String(body?.identity_scope || "").trim();
  const expectedTargetPrincipalId = String(body?.target_principal_id || "").trim();
  const expectedCapability = String(body?.capability || "").trim();
  const expectedExecutionRequestId = String(body?.execution_request_id || "").trim();
  const expectedRequestSha256 = String(body?.request_sha256 || "").trim().toLowerCase();
  if (!assertion || !expectedIdentityScope || !expectedTargetPrincipalId || !expectedCapability || !expectedExecutionRequestId || !expectedRequestSha256) {
    return json({
      active: false,
      reason: "execution_request_introspection_fields_required",
      request_id: requestId
    }, 400);
  }
  let payload;
  try {
    payload = await verifyExecutionRequestJwt(assertion, env);
  } catch (err) {
    return json({
      active: false,
      reason: "invalid_execution_request_assertion",
      request_id: requestId
    }, 401);
  }
  if (payload.assertion_type !== "execution_request" || payload.identity_scope !== expectedIdentityScope || payload.target_principal_id !== expectedTargetPrincipalId || payload.capability !== expectedCapability || payload.execution_request_id !== expectedExecutionRequestId || payload.request_sha256 !== expectedRequestSha256) {
    return json({
      active: false,
      reason: "execution_request_binding_mismatch",
      request_id: requestId
    }, 403);
  }
  const client = await loadAuthorizationSession(
    env,
    String(payload.client_session_id || "")
  );
  let reason = null;
  if (!client || client.session_kind !== "device" || client.principal_id !== payload.client_principal_id || client.device_id !== payload.client_device_id || client.revoked_at || client.device_revoked_at || client.principal_status !== "active" || client.device_status !== "active" || Date.parse(client.expires_at) <= Date.now()) {
    reason = "invalid_client_session";
  }
  if (!reason) {
    const clientGrantRows = await env.DB.prepare(`
      SELECT id, effect
      FROM grants
      WHERE principal_id = ?
        AND identity_scope = ?
        AND capability = 'federation.exchange'
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
    `).bind(payload.client_principal_id, payload.identity_scope).all();
    const rows = clientGrantRows.results || [];
    if (rows.some((g) => g.effect === "deny") || !rows.some((g) => g.effect === "allow")) {
      reason = "client_transport_authority_inactive";
    }
  }
  if (!reason) {
    const attestor = await env.DB.prepare(`
      SELECT id
      FROM transport_attestors
      WHERE id = ?
        AND principal_id = ?
        AND transport = ?
        AND context_id = ?
        AND identity_scope = ?
        AND status = 'active'
        AND revoked_at IS NULL
      LIMIT 1
    `).bind(
      payload.transport_attestor_id,
      payload.client_principal_id,
      payload.transport,
      payload.transport_context_id,
      payload.identity_scope
    ).first();
    if (!attestor) reason = "transport_attestor_inactive";
  }
  if (!reason) {
    const binding = await env.DB.prepare(`
      SELECT tb.id
      FROM transport_bindings tb
      JOIN principals p ON p.id = tb.principal_id
      WHERE tb.id = ?
        AND tb.transport = ?
        AND tb.subject_id = ?
        AND tb.context_id = ?
        AND tb.identity_scope = ?
        AND tb.principal_id = ?
        AND tb.status = 'active'
        AND tb.revoked_at IS NULL
        AND p.status = 'active'
      LIMIT 1
    `).bind(
      payload.transport_binding_id,
      payload.transport,
      payload.transport_subject_id,
      payload.transport_context_id,
      payload.identity_scope,
      payload.sub
    ).first();
    if (!binding) reason = "transport_binding_inactive";
  }
  if (!reason) {
    const grants = await env.DB.prepare(`
      SELECT id, effect, delegated_by
      FROM grants
      WHERE principal_id = ?
        AND identity_scope = ?
        AND capability = ?
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
    `).bind(
      payload.target_principal_id,
      payload.identity_scope,
      payload.capability
    ).all();
    const rows = grants.results || [];
    const denied = rows.some((g) => g.effect === "deny");
    const boundGrant = rows.find(
      (g) => g.id === payload.executor_grant_id && g.effect === "allow" && g.delegated_by === payload.sub
    );
    if (denied) {
      reason = "target_explicitly_denied";
    } else if (!boundGrant) {
      reason = "executor_grant_inactive";
    }
  }
  const active = !reason;
  await audit(env, request, {
    event_type: "execution.request.introspection",
    principal_id: payload.sub || null,
    device_id: payload.client_device_id || null,
    session_id: payload.client_session_id || null,
    identity_scope: payload.identity_scope || null,
    capability: payload.capability || null,
    decision: active ? "allow" : "deny",
    metadata: {
      jti: payload.jti || null,
      target_principal_id: payload.target_principal_id || null,
      executor_grant_id: payload.executor_grant_id || null,
      execution_request_id: payload.execution_request_id || null,
      request_sha256: payload.request_sha256 || null,
      reason
    },
    request_id: requestId
  });
  if (!active) {
    return json({
      active: false,
      reason,
      request_id: requestId
    }, 200);
  }
  return json({
    active: true,
    assertion_type: "execution_request",
    initiator_principal_id: payload.sub,
    client_principal_id: payload.client_principal_id,
    client_device_id: payload.client_device_id,
    client_session_id: payload.client_session_id,
    transport_attestor_id: payload.transport_attestor_id,
    transport: payload.transport,
    transport_subject_id: payload.transport_subject_id,
    transport_context_id: payload.transport_context_id,
    transport_binding_id: payload.transport_binding_id,
    identity_scope: payload.identity_scope,
    target_principal_id: payload.target_principal_id,
    capability: payload.capability,
    executor_grant_id: payload.executor_grant_id,
    executor_grant_delegated_by: payload.executor_grant_delegated_by,
    execution_request_id: payload.execution_request_id,
    request_sha256: payload.request_sha256,
    jti: payload.jti,
    exp: payload.exp,
    request_id: requestId
  });
}
__name(introspectExecutionRequest, "introspectExecutionRequest");
async function authorizeExecutionAction(request, env, requestId) {
  const body = await readJson(request);
  const parentAssertion = body?.parent_assertion;
  const executorAssertion = body?.executor_assertion;
  const identityScope = String(body?.identity_scope || "").trim();
  const targetPrincipalId = String(body?.target_principal_id || "").trim();
  const capability = String(body?.capability || "").trim();
  const executionRequestId = String(body?.execution_request_id || "").trim();
  const requestSha256 = String(body?.request_sha256 || "").trim().toLowerCase();
  const actionId = String(body?.action_id || "").trim();
  const tool = String(body?.tool || "").trim();
  const actionSha256 = String(body?.action_sha256 || "").trim().toLowerCase();
  if (!parentAssertion || !executorAssertion || !identityScope || !targetPrincipalId || !capability || !executionRequestId || !requestSha256 || !actionId || !tool || !actionSha256) {
    return json({
      authorized: false,
      reason: "execution_action_fields_required",
      request_id: requestId
    }, 400);
  }
  if (identityScope === "*" || capability === "*" || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(identityScope) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(targetPrincipalId) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(capability) || !/^[A-Za-z0-9._:-]{1,128}$/.test(executionRequestId) || !/^[A-Za-z0-9._:-]{1,128}$/.test(actionId) || !/^[a-z0-9._-]{1,128}$/.test(tool) || !/^[a-f0-9]{64}$/.test(requestSha256) || !/^[a-f0-9]{64}$/.test(actionSha256)) {
    return json({
      authorized: false,
      reason: "invalid_execution_action",
      request_id: requestId
    }, 400);
  }
  let parent;
  let executor;
  try {
    parent = await verifyExecutionRequestJwt(parentAssertion, env);
    executor = await verifyAssertionJwt(executorAssertion, env);
  } catch {
    return json({
      authorized: false,
      reason: "invalid_execution_action_authority",
      request_id: requestId
    }, 401);
  }
  if (parent.assertion_type !== "execution_request" || parent.identity_scope !== identityScope || parent.target_principal_id !== targetPrincipalId || parent.capability !== "execute.local" || parent.execution_request_id !== executionRequestId || parent.request_sha256 !== requestSha256) {
    return json({
      authorized: false,
      reason: "parent_request_binding_mismatch",
      request_id: requestId
    }, 403);
  }
  const client = await loadAuthorizationSession(
    env,
    String(parent.client_session_id || "")
  );
  if (!client || client.session_kind !== "device" || client.principal_id !== parent.client_principal_id || client.device_id !== parent.client_device_id || client.revoked_at || client.device_revoked_at || client.principal_status !== "active" || client.device_status !== "active" || Date.parse(client.expires_at) <= Date.now()) {
    return json({
      authorized: false,
      reason: "parent_client_session_inactive",
      request_id: requestId
    }, 403);
  }
  const clientGrantRows = await env.DB.prepare(`
    SELECT id, effect
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'federation.exchange'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
  `).bind(parent.client_principal_id, identityScope).all();
  const clientGrants = clientGrantRows.results || [];
  if (clientGrants.some((g) => g.effect === "deny") || !clientGrants.some((g) => g.effect === "allow")) {
    return json({
      authorized: false,
      reason: "parent_client_transport_authority_inactive",
      request_id: requestId
    }, 403);
  }
  const attestor = await env.DB.prepare(`
    SELECT id
    FROM transport_attestors
    WHERE id = ?
      AND principal_id = ?
      AND transport = ?
      AND context_id = ?
      AND identity_scope = ?
      AND status = 'active'
      AND revoked_at IS NULL
    LIMIT 1
  `).bind(
    parent.transport_attestor_id,
    parent.client_principal_id,
    parent.transport,
    parent.transport_context_id,
    identityScope
  ).first();
  if (!attestor) {
    return json({
      authorized: false,
      reason: "parent_transport_attestor_inactive",
      request_id: requestId
    }, 403);
  }
  const binding = await env.DB.prepare(`
    SELECT id
    FROM transport_bindings
    WHERE id = ?
      AND transport = ?
      AND subject_id = ?
      AND context_id = ?
      AND identity_scope = ?
      AND principal_id = ?
      AND status = 'active'
      AND revoked_at IS NULL
    LIMIT 1
  `).bind(
    parent.transport_binding_id,
    parent.transport,
    parent.transport_subject_id,
    parent.transport_context_id,
    identityScope,
    parent.sub
  ).first();
  if (!binding) {
    return json({
      authorized: false,
      reason: "parent_transport_binding_inactive",
      request_id: requestId
    }, 403);
  }
  const parentGrantRows = await env.DB.prepare(`
    SELECT id, effect, delegated_by
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'execute.local'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
  `).bind(targetPrincipalId, identityScope).all();
  const parentGrants = parentGrantRows.results || [];
  const parentGrant = parentGrants.find(
    (g) => g.id === parent.executor_grant_id && g.effect === "allow" && g.delegated_by === parent.sub
  );
  if (parentGrants.some((g) => g.effect === "deny") || !parentGrant) {
    return json({
      authorized: false,
      reason: "parent_executor_grant_inactive",
      request_id: requestId
    }, 403);
  }
  if (executor.sub !== targetPrincipalId || executor.identity_scope !== identityScope || !Array.isArray(executor.capabilities) || executor.capabilities.length !== 1 || executor.capabilities[0] !== capability) {
    return json({
      authorized: false,
      reason: "executor_assertion_binding_mismatch",
      request_id: requestId
    }, 403);
  }
  const executorSession = await loadAuthorizationSession(
    env,
    String(executor.sid || "")
  );
  if (!executorSession || executorSession.session_kind !== "device" || executorSession.principal_id !== executor.sub || executorSession.device_id !== executor.did || executorSession.revoked_at || executorSession.device_revoked_at || executorSession.principal_status !== "active" || executorSession.device_status !== "active" || Date.parse(executorSession.expires_at) <= Date.now() || Number(executorSession.assurance_level) < capabilityAssurance(capability)) {
    return json({
      authorized: false,
      reason: "executor_session_inactive",
      request_id: requestId
    }, 403);
  }
  const actionGrantRows = await env.DB.prepare(`
    SELECT id, effect, delegated_by
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = ?
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
  `).bind(targetPrincipalId, identityScope, capability).all();
  const actionGrants = actionGrantRows.results || [];
  const actionGrant = actionGrants.find(
    (g) => g.id === executor.grant_id && g.effect === "allow" && g.delegated_by === parent.sub
  );
  if (actionGrants.some((g) => g.effect === "deny") || !actionGrant) {
    return json({
      authorized: false,
      reason: "action_executor_grant_inactive",
      request_id: requestId
    }, 403);
  }
  const now = Math.floor(Date.now() / 1e3);
  const payload = {
    iss: env.ISSUER,
    aud: env.AUDIENCE,
    assertion_type: "execution_action",
    sub: parent.sub,
    parent_request_jti: parent.jti,
    client_principal_id: parent.client_principal_id,
    client_device_id: parent.client_device_id,
    client_session_id: parent.client_session_id,
    transport_attestor_id: parent.transport_attestor_id,
    transport: parent.transport,
    transport_subject_id: parent.transport_subject_id,
    transport_context_id: parent.transport_context_id,
    transport_binding_id: parent.transport_binding_id,
    identity_scope: identityScope,
    target_principal_id: targetPrincipalId,
    parent_executor_grant_id: parent.executor_grant_id,
    executor_device_id: executor.did,
    executor_session_id: executor.sid,
    executor_assertion_jti: executor.jti,
    executor_grant_id: actionGrant.id,
    executor_grant_delegated_by: actionGrant.delegated_by,
    capability,
    execution_request_id: executionRequestId,
    request_sha256: requestSha256,
    action_id: actionId,
    tool,
    action_sha256: actionSha256,
    iat: now,
    nbf: now - 5,
    exp: now + 60,
    jti: crypto.randomUUID(),
    provenance: "gennyauth.site"
  };
  const assertion = await signJwt(payload, env);
  await audit(env, request, {
    event_type: "execution.action.authorization",
    principal_id: parent.sub,
    device_id: executor.did,
    session_id: executor.sid,
    identity_scope: identityScope,
    capability,
    decision: "allow",
    metadata: {
      jti: payload.jti,
      parent_request_jti: parent.jti,
      action_id: actionId,
      tool,
      action_sha256: actionSha256,
      execution_request_id: executionRequestId,
      request_sha256: requestSha256,
      executor_grant_id: actionGrant.id,
      executor_grant_delegated_by: actionGrant.delegated_by
    },
    request_id: requestId
  });
  return json({
    authorized: true,
    assertion,
    expires_at: new Date(payload.exp * 1e3).toISOString(),
    initiator_principal_id: parent.sub,
    target_principal_id: targetPrincipalId,
    identity_scope: identityScope,
    capability,
    execution_request_id: executionRequestId,
    request_sha256: requestSha256,
    action_id: actionId,
    tool,
    action_sha256: actionSha256,
    executor_grant_id: actionGrant.id,
    executor_grant_delegated_by: actionGrant.delegated_by,
    parent_request_jti: parent.jti,
    request_id: requestId
  });
}
__name(authorizeExecutionAction, "authorizeExecutionAction");
async function introspectExecutionAction(request, env, requestId) {
  const body = await readJson(request);
  const expected = {
    identity_scope: String(body?.identity_scope || "").trim(),
    target_principal_id: String(body?.target_principal_id || "").trim(),
    capability: String(body?.capability || "").trim(),
    execution_request_id: String(body?.execution_request_id || "").trim(),
    request_sha256: String(body?.request_sha256 || "").trim().toLowerCase(),
    action_id: String(body?.action_id || "").trim(),
    tool: String(body?.tool || "").trim(),
    action_sha256: String(body?.action_sha256 || "").trim().toLowerCase()
  };
  if (!body?.assertion || Object.values(expected).some((v) => !v)) {
    return json({
      active: false,
      reason: "execution_action_introspection_fields_required",
      request_id: requestId
    }, 400);
  }
  let payload;
  try {
    payload = await verifyExecutionActionJwt(body.assertion, env);
  } catch {
    return json({
      active: false,
      reason: "invalid_execution_action_assertion",
      request_id: requestId
    }, 401);
  }
  for (const [key, value] of Object.entries(expected)) {
    if (payload[key] !== value) {
      return json({
        active: false,
        reason: "execution_action_binding_mismatch",
        request_id: requestId
      }, 403);
    }
  }
  let reason = null;
  const clientSession = await loadAuthorizationSession(
    env,
    payload.client_session_id
  );
  if (!clientSession || clientSession.session_kind !== "device" || clientSession.principal_id !== payload.client_principal_id || clientSession.device_id !== payload.client_device_id || clientSession.revoked_at || clientSession.device_revoked_at || clientSession.principal_status !== "active" || clientSession.device_status !== "active" || Date.parse(clientSession.expires_at) <= Date.now()) {
    reason = "parent_client_session_inactive";
  }
  if (!reason) {
    const clientGrantRows = await env.DB.prepare(`
      SELECT id, effect
      FROM grants
      WHERE principal_id = ?
        AND identity_scope = ?
        AND capability = 'federation.exchange'
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    `).bind(
      payload.client_principal_id,
      payload.identity_scope
    ).all();
    const rows = clientGrantRows.results || [];
    if (rows.some((g) => g.effect === "deny") || !rows.some((g) => g.effect === "allow")) {
      reason = "parent_client_transport_authority_inactive";
    }
  }
  const executorSession = await loadAuthorizationSession(
    env,
    payload.executor_session_id
  );
  if (!executorSession || executorSession.session_kind !== "device" || executorSession.principal_id !== payload.target_principal_id || executorSession.device_id !== payload.executor_device_id || executorSession.revoked_at || executorSession.device_revoked_at || executorSession.principal_status !== "active" || executorSession.device_status !== "active" || Date.parse(executorSession.expires_at) <= Date.now() || Number(executorSession.assurance_level) < capabilityAssurance(payload.capability)) {
    reason = "executor_session_inactive";
  }
  if (!reason) {
    const grants = await env.DB.prepare(`
      SELECT id, effect, delegated_by
      FROM grants
      WHERE principal_id = ?
        AND identity_scope = ?
        AND capability = ?
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    `).bind(
      payload.target_principal_id,
      payload.identity_scope,
      payload.capability
    ).all();
    const rows = grants.results || [];
    const grant = rows.find(
      (g) => g.id === payload.executor_grant_id && g.effect === "allow" && g.delegated_by === payload.sub
    );
    if (rows.some((g) => g.effect === "deny")) {
      reason = "target_explicitly_denied";
    } else if (!grant) {
      reason = "action_executor_grant_inactive";
    }
  }
  if (!reason) {
    const parentGrant = await env.DB.prepare(`
      SELECT id
      FROM grants
      WHERE id = ?
        AND principal_id = ?
        AND identity_scope = ?
        AND capability = 'execute.local'
        AND effect = 'allow'
        AND delegated_by = ?
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
      LIMIT 1
    `).bind(
      payload.parent_executor_grant_id,
      payload.target_principal_id,
      payload.identity_scope,
      payload.sub
    ).first();
    if (!parentGrant) reason = "parent_executor_grant_inactive";
  }
  if (!reason) {
    const binding = await env.DB.prepare(`
      SELECT id
      FROM transport_bindings
      WHERE id = ?
        AND principal_id = ?
        AND identity_scope = ?
        AND transport = ?
        AND subject_id = ?
        AND context_id = ?
        AND status = 'active'
        AND revoked_at IS NULL
      LIMIT 1
    `).bind(
      payload.transport_binding_id,
      payload.sub,
      payload.identity_scope,
      payload.transport,
      payload.transport_subject_id,
      payload.transport_context_id
    ).first();
    if (!binding) reason = "transport_binding_inactive";
  }
  if (!reason) {
    const attestor = await env.DB.prepare(`
      SELECT id
      FROM transport_attestors
      WHERE id = ?
        AND principal_id = ?
        AND transport = ?
        AND context_id = ?
        AND identity_scope = ?
        AND status = 'active'
        AND revoked_at IS NULL
      LIMIT 1
    `).bind(
      payload.transport_attestor_id,
      payload.client_principal_id,
      payload.transport,
      payload.transport_context_id,
      payload.identity_scope
    ).first();
    if (!attestor) reason = "transport_attestor_inactive";
  }
  const active = !reason;
  await audit(env, request, {
    event_type: "execution.action.introspection",
    principal_id: payload.sub || null,
    device_id: payload.executor_device_id || null,
    session_id: payload.executor_session_id || null,
    identity_scope: payload.identity_scope || null,
    capability: payload.capability || null,
    decision: active ? "allow" : "deny",
    metadata: {
      jti: payload.jti || null,
      parent_request_jti: payload.parent_request_jti || null,
      action_id: payload.action_id || null,
      tool: payload.tool || null,
      action_sha256: payload.action_sha256 || null,
      reason
    },
    request_id: requestId
  });
  if (!active) {
    return json({
      active: false,
      reason,
      request_id: requestId
    }, 200);
  }
  return json({
    active: true,
    assertion_type: "execution_action",
    initiator_principal_id: payload.sub,
    parent_request_jti: payload.parent_request_jti,
    identity_scope: payload.identity_scope,
    target_principal_id: payload.target_principal_id,
    capability: payload.capability,
    execution_request_id: payload.execution_request_id,
    request_sha256: payload.request_sha256,
    action_id: payload.action_id,
    tool: payload.tool,
    action_sha256: payload.action_sha256,
    executor_grant_id: payload.executor_grant_id,
    executor_grant_delegated_by: payload.executor_grant_delegated_by,
    jti: payload.jti,
    exp: payload.exp,
    request_id: requestId
  });
}
__name(introspectExecutionAction, "introspectExecutionAction");
async function verifyExecutionActionJwt(assertion, env) {
  if (typeof assertion !== "string") {
    throw new Error("invalid_execution_action_assertion");
  }
  const parts = assertion.split(".");
  if (parts.length !== 3) throw new Error("invalid_execution_action_jwt");
  const [h, p, sig] = parts;
  const header = JSON.parse(
    new TextDecoder().decode(fromB64url(h))
  );
  const payload = JSON.parse(
    new TextDecoder().decode(fromB64url(p))
  );
  if (header.alg !== "ES256" || header.typ !== "JWT" || header.kid !== env.AUTH_SIGNING_KID) {
    throw new Error("invalid_execution_action_header");
  }
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.AUTH_SIGNING_PUBLIC_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    fromB64url(sig),
    enc.encode(`${h}.${p}`)
  );
  if (!ok) throw new Error("bad_execution_action_signature");
  const now = Math.floor(Date.now() / 1e3);
  if (payload.iss !== env.ISSUER || payload.aud !== env.AUDIENCE || payload.assertion_type !== "execution_action" || payload.provenance !== "gennyauth.site") {
    throw new Error("invalid_execution_action_identity");
  }
  const claims = [
    "sub",
    "parent_request_jti",
    "client_principal_id",
    "client_device_id",
    "client_session_id",
    "transport_attestor_id",
    "transport",
    "transport_subject_id",
    "transport_context_id",
    "transport_binding_id",
    "identity_scope",
    "target_principal_id",
    "parent_executor_grant_id",
    "executor_device_id",
    "executor_session_id",
    "executor_assertion_jti",
    "executor_grant_id",
    "executor_grant_delegated_by",
    "capability",
    "execution_request_id",
    "request_sha256",
    "action_id",
    "tool",
    "action_sha256",
    "jti"
  ];
  for (const claim of claims) {
    if (typeof payload[claim] !== "string" || payload[claim].trim().length < 1) {
      throw new Error(`missing_execution_action_claim:${claim}`);
    }
  }
  if (!/^[a-f0-9]{64}$/.test(payload.request_sha256) || !/^[a-f0-9]{64}$/.test(payload.action_sha256)) {
    throw new Error("invalid_execution_action_digest");
  }
  if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.nbf) || !Number.isInteger(payload.exp) || payload.exp <= now || payload.nbf > now + 5 || payload.iat > now + 5 || payload.nbf > payload.iat || payload.iat - payload.nbf > 10 || payload.exp <= payload.iat || payload.exp - payload.iat > 60) {
    throw new Error("invalid_execution_action_time_window");
  }
  return payload;
}
__name(verifyExecutionActionJwt, "verifyExecutionActionJwt");
async function introspect(request, env, requestId) {
  const body = await readJson(request);
  if (!body?.assertion) {
    return json({ active: false, reason: "assertion_required", request_id: requestId }, 400);
  }
  let payload;
  try {
    payload = await verifyAssertionJwt(body.assertion, env);
  } catch (err) {
    await audit(env, request, {
      event_type: "assertion.introspection",
      decision: "deny",
      metadata: { reason: "invalid_assertion" },
      request_id: requestId
    });
    return json({ active: false, reason: "invalid_assertion", request_id: requestId }, 401);
  }
  const capability = body.capability || (Array.isArray(payload.capabilities) && payload.capabilities.length === 1 ? payload.capabilities[0] : null);
  const identityScope = body.identity_scope || payload.identity_scope;
  if (!capability || !identityScope || payload.identity_scope !== identityScope || !Array.isArray(payload.capabilities) || !payload.capabilities.includes(capability)) {
    await audit(env, request, {
      event_type: "assertion.introspection",
      principal_id: payload.sub,
      device_id: payload.did,
      session_id: payload.sid,
      identity_scope: identityScope || payload.identity_scope || null,
      capability: capability || null,
      decision: "deny",
      metadata: { jti: payload.jti, reason: "assertion_scope_mismatch" },
      request_id: requestId
    });
    return json({ active: false, reason: "assertion_scope_mismatch", request_id: requestId }, 403);
  }
  const session = await loadAuthorizationSession(env, payload.sid);
  let reason = null;
  let boundGrant = null;
  if (!session || session.principal_id !== payload.sub || session.device_id !== payload.did || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    reason = "invalid_session";
  }
  if (!reason && Number(payload.aal) !== Number(session.assurance_level)) {
    reason = "assurance_changed";
  }
  if (!reason && Number(session.assurance_level) < capabilityAssurance(capability)) {
    reason = "step_up_required";
  }
  if (!reason) {
    const grants = await env.DB.prepare(`
      SELECT id, capability, effect, identity_scope, delegated_by
      FROM grants
      WHERE principal_id = ? AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
        AND (identity_scope = ? OR identity_scope = '*')
        AND (capability = ? OR capability = '*')
      ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
    `).bind(payload.sub, identityScope, capability).all();
    const rows = grants.results || [];
    const denied = rows.some((g) => g.effect === "deny");
    boundGrant = rows.find(
      (g) => g.id === payload.grant_id && g.effect === "allow"
    );
    if (denied) {
      reason = "explicit_deny";
    } else if (!boundGrant) {
      reason = "bound_grant_inactive";
    }
  }
  const active = !reason;
  await audit(env, request, {
    event_type: "assertion.introspection",
    principal_id: payload.sub,
    device_id: payload.did,
    session_id: payload.sid,
    identity_scope: identityScope,
    capability,
    decision: active ? "allow" : "deny",
    metadata: { jti: payload.jti, grant_id: payload.grant_id, reason: reason || null },
    request_id: requestId
  });
  if (!active) {
    return json({ active: false, reason, request_id: requestId }, 200);
  }
  return json({
    active: true,
    principal_id: payload.sub,
    device_id: payload.did,
    session_id: payload.sid,
    assurance_level: Number(payload.aal),
    identity_scope: identityScope,
    capability,
    grant_id: payload.grant_id,
    delegated_by: boundGrant?.delegated_by || null,
    jti: payload.jti,
    exp: payload.exp,
    client_principal_id: typeof payload.client_principal_id === "string" ? payload.client_principal_id : null,
    federation_context_id: typeof payload.federation_context_id === "string" ? payload.federation_context_id : null,
    request_id: requestId
  });
}
__name(introspect, "introspect");
async function validateAuditAnchorAuthority(body, env) {
  if (!body?.assertion || !body?.identity_scope) {
    return { active: false, reason: "assertion_identity_required" };
  }
  let payload;
  try {
    payload = await verifyAssertionJwt(body.assertion, env);
  } catch (err) {
    return { active: false, reason: "invalid_assertion" };
  }
  const capability = "audit.anchor";
  const identityScope = String(body.identity_scope);
  if (payload.identity_scope !== identityScope || !Array.isArray(payload.capabilities) || payload.capabilities.length !== 1 || payload.capabilities[0] !== capability) {
    return {
      active: false,
      reason: "assertion_scope_mismatch",
      payload
    };
  }
  const session = await env.DB.prepare(`
    SELECT
      s.id,
      s.principal_id,
      s.device_id,
      s.assurance_level,
      s.expires_at,
      s.revoked_at,
      p.status AS principal_status,
      d.status AS device_status,
      d.revoked_at AS device_revoked_at
    FROM sessions s
    JOIN principals p
      ON p.id = s.principal_id
    JOIN devices d
      ON d.id = s.device_id
     AND d.principal_id = s.principal_id
    WHERE s.id = ?
  `).bind(payload.sid).first();
  let reason = null;
  if (!session || session.principal_id !== payload.sub || session.device_id !== payload.did || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    reason = "invalid_session";
  }
  if (!reason && Number(payload.aal) !== Number(session.assurance_level)) {
    reason = "assurance_changed";
  }
  if (!reason && Number(session.assurance_level) < capabilityAssurance(capability)) {
    reason = "step_up_required";
  }
  if (!reason) {
    const grants = await env.DB.prepare(`
      SELECT id, capability, effect, identity_scope
      FROM grants
      WHERE principal_id = ?
        AND revoked_at IS NULL
        AND (
          not_before IS NULL OR
          datetime(not_before) <= datetime('now')
        )
        AND (
          expires_at IS NULL OR
          datetime(expires_at) > datetime('now')
        )
        AND (
          identity_scope = ? OR
          identity_scope = '*'
        )
        AND (
          capability = ? OR
          capability = '*'
        )
      ORDER BY
        CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
    `).bind(
      payload.sub,
      identityScope,
      capability
    ).all();
    const rows = grants.results || [];
    const denied = rows.some(
      (g) => g.effect === "deny"
    );
    const boundGrant = rows.find(
      (g) => g.id === payload.grant_id && g.effect === "allow"
    );
    if (denied) {
      reason = "explicit_deny";
    } else if (!boundGrant) {
      reason = "bound_grant_inactive";
    }
  }
  return {
    active: !reason,
    reason,
    payload,
    session,
    capability,
    identityScope
  };
}
__name(validateAuditAnchorAuthority, "validateAuditAnchorAuthority");
async function latestAuditAnchor(request, env, requestId) {
  const body = await readJson(request);
  const authority = await validateAuditAnchorAuthority(
    body,
    env
  );
  if (!authority.active) {
    await audit(env, request, {
      event_type: "audit.chain.anchor.read",
      principal_id: authority.payload?.sub || null,
      device_id: authority.payload?.did || null,
      session_id: authority.payload?.sid || null,
      identity_scope: body?.identity_scope || null,
      capability: "audit.anchor",
      decision: "deny",
      metadata: {
        reason: authority.reason || "authority_denied"
      },
      request_id: requestId
    });
    return json({
      found: false,
      reason: authority.reason || "authority_denied",
      request_id: requestId
    }, 403);
  }
  const chainVersion = String(
    body?.chain_version || ""
  );
  if (chainVersion !== "genny-audit-sha256-v1") {
    return json({
      found: false,
      reason: "invalid_chain_version",
      request_id: requestId
    }, 400);
  }
  const row = await env.DB.prepare(`
    SELECT
      anchor_id,
      principal_id,
      device_id,
      session_id,
      identity_scope,
      capability,
      grant_id,
      assertion_jti,
      chain_version,
      chain_sequence,
      event_hash,
      audit_prefix_sha256,
      created_at
    FROM audit_chain_anchors
    WHERE principal_id = ?
      AND identity_scope = ?
      AND chain_version = ?
    ORDER BY chain_sequence DESC
    LIMIT 1
  `).bind(
    authority.payload.sub,
    authority.identityScope,
    chainVersion
  ).first();
  await audit(env, request, {
    event_type: "audit.chain.anchor.read",
    principal_id: authority.payload.sub,
    device_id: authority.payload.did,
    session_id: authority.payload.sid,
    identity_scope: authority.identityScope,
    capability: authority.capability,
    decision: "allow",
    metadata: {
      found: Boolean(row),
      chain_version: chainVersion,
      chain_sequence: row?.chain_sequence || null
    },
    request_id: requestId
  });
  if (!row) {
    return json({
      found: false,
      chain_version: chainVersion,
      request_id: requestId
    });
  }
  return json({
    found: true,
    anchor_id: row.anchor_id,
    principal_id: row.principal_id,
    identity_scope: row.identity_scope,
    chain_version: row.chain_version,
    chain_sequence: Number(row.chain_sequence),
    event_hash: row.event_hash,
    audit_prefix_sha256: row.audit_prefix_sha256,
    created_at: row.created_at,
    request_id: requestId
  });
}
__name(latestAuditAnchor, "latestAuditAnchor");
async function anchorAuditChain(request, env, requestId) {
  const body = await readJson(request);
  const authority = await validateAuditAnchorAuthority(
    body,
    env
  );
  if (!authority.active) {
    await audit(env, request, {
      event_type: "audit.chain.anchor",
      principal_id: authority.payload?.sub || null,
      device_id: authority.payload?.did || null,
      session_id: authority.payload?.sid || null,
      identity_scope: body?.identity_scope || null,
      capability: "audit.anchor",
      decision: "deny",
      metadata: {
        reason: authority.reason || "authority_denied"
      },
      request_id: requestId
    });
    return json({
      anchored: false,
      reason: authority.reason || "authority_denied",
      request_id: requestId
    }, 403);
  }
  const chainVersion = String(
    body?.chain_version || ""
  );
  const chainSequence = Number(
    body?.chain_sequence
  );
  const eventHash = String(
    body?.event_hash || ""
  ).toLowerCase();
  const auditPrefixSha256 = String(
    body?.audit_prefix_sha256 || ""
  ).toLowerCase();
  if (chainVersion !== "genny-audit-sha256-v1" || !Number.isSafeInteger(chainSequence) || chainSequence < 1 || !/^[a-f0-9]{64}$/.test(eventHash) || !/^[a-f0-9]{64}$/.test(auditPrefixSha256)) {
    return json({
      anchored: false,
      reason: "invalid_anchor",
      request_id: requestId
    }, 400);
  }
  const latest = await env.DB.prepare(`
    SELECT
      anchor_id,
      chain_sequence,
      event_hash,
      audit_prefix_sha256
    FROM audit_chain_anchors
    WHERE principal_id = ?
      AND identity_scope = ?
      AND chain_version = ?
    ORDER BY chain_sequence DESC
    LIMIT 1
  `).bind(
    authority.payload.sub,
    authority.identityScope,
    chainVersion
  ).first();
  if (latest) {
    const latestSequence = Number(
      latest.chain_sequence
    );
    if (chainSequence === latestSequence) {
      if (eventHash === latest.event_hash && auditPrefixSha256 === latest.audit_prefix_sha256) {
        return json({
          anchored: true,
          idempotent: true,
          anchor_id: latest.anchor_id,
          principal_id: authority.payload.sub,
          identity_scope: authority.identityScope,
          chain_version: chainVersion,
          chain_sequence: chainSequence,
          event_hash: eventHash,
          audit_prefix_sha256: auditPrefixSha256,
          request_id: requestId
        });
      }
      await audit(env, request, {
        event_type: "audit.chain.anchor",
        principal_id: authority.payload.sub,
        device_id: authority.payload.did,
        session_id: authority.payload.sid,
        identity_scope: authority.identityScope,
        capability: authority.capability,
        decision: "deny",
        metadata: {
          reason: "anchor_conflict",
          chain_version: chainVersion,
          chain_sequence: chainSequence,
          expected_event_hash: latest.event_hash,
          supplied_event_hash: eventHash
        },
        request_id: requestId
      });
      return json({
        anchored: false,
        reason: "anchor_conflict",
        request_id: requestId
      }, 409);
    }
    if (chainSequence < latestSequence) {
      return json({
        anchored: false,
        reason: "stale_anchor",
        latest_sequence: latestSequence,
        request_id: requestId
      }, 409);
    }
    if (chainSequence !== latestSequence + 1) {
      return json({
        anchored: false,
        reason: "sequence_gap",
        latest_sequence: latestSequence,
        request_id: requestId
      }, 409);
    }
  }
  const anchorId = crypto.randomUUID();
  await env.DB.prepare(`
    INSERT INTO audit_chain_anchors (
      anchor_id,
      principal_id,
      device_id,
      session_id,
      identity_scope,
      capability,
      grant_id,
      assertion_jti,
      chain_version,
      chain_sequence,
      event_hash,
      audit_prefix_sha256
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    anchorId,
    authority.payload.sub,
    authority.payload.did,
    authority.payload.sid,
    authority.identityScope,
    authority.capability,
    authority.payload.grant_id,
    authority.payload.jti,
    chainVersion,
    chainSequence,
    eventHash,
    auditPrefixSha256
  ).run();
  await audit(env, request, {
    event_type: "audit.chain.anchor",
    principal_id: authority.payload.sub,
    device_id: authority.payload.did,
    session_id: authority.payload.sid,
    identity_scope: authority.identityScope,
    capability: authority.capability,
    decision: "allow",
    metadata: {
      anchor_id: anchorId,
      grant_id: authority.payload.grant_id,
      jti: authority.payload.jti,
      chain_version: chainVersion,
      chain_sequence: chainSequence,
      event_hash: eventHash,
      audit_prefix_sha256: auditPrefixSha256,
      bootstrap: !latest
    },
    request_id: requestId
  });
  return json({
    anchored: true,
    idempotent: false,
    anchor_id: anchorId,
    principal_id: authority.payload.sub,
    device_id: authority.payload.did,
    session_id: authority.payload.sid,
    identity_scope: authority.identityScope,
    capability: authority.capability,
    grant_id: authority.payload.grant_id,
    jti: authority.payload.jti,
    chain_version: chainVersion,
    chain_sequence: chainSequence,
    event_hash: eventHash,
    audit_prefix_sha256: auditPrefixSha256,
    request_id: requestId
  });
}
__name(anchorAuditChain, "anchorAuditChain");
async function bindSelfTransport(request, env, requestId) {
  const body = await readJson(request);
  const sessionId = String(body?.session_id || "").trim();
  const transport = String(body?.transport || "").trim().toLowerCase();
  const subjectId = String(body?.subject_id || "").trim();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  if (!sessionId || !transport || !subjectId || !contextId || !identityScope || !/^[a-z0-9._-]{1,64}$/.test(transport) || subjectId.length > 256 || contextId.length > 256 || identityScope.length > 256) {
    return json({ error: "invalid_transport_binding_request", request_id: requestId }, 400);
  }
  if (identityScope === "*") {
    return json({ error: "wildcard_transport_binding_forbidden", request_id: requestId }, 400);
  }
  const session = await loadAuthorizationSession(env, sessionId);
  if (!session || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    return json({ bound: false, reason: "invalid_session", request_id: requestId }, 401);
  }
  if (session.session_kind !== "device") {
    return json({ bound: false, reason: "direct_session_required", request_id: requestId }, 403);
  }
  const requiredAssurance = capabilityAssurance("identity.admin");
  if (Number(session.assurance_level) < requiredAssurance) {
    return json({
      bound: false,
      reason: "step_up_required",
      current_assurance: Number(session.assurance_level),
      required_assurance: requiredAssurance,
      request_id: requestId
    }, 403);
  }
  const authority = await env.DB.prepare(`
    SELECT id
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'identity.admin'
      AND effect = 'allow'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    LIMIT 1
  `).bind(session.principal_id, identityScope).first();
  if (!authority) {
    return json({ bound: false, reason: "no_identity_admin_authority", request_id: requestId }, 403);
  }
  const existing = await env.DB.prepare(`
    SELECT id, principal_id, status, revoked_at
    FROM transport_bindings
    WHERE transport = ?
      AND subject_id = ?
      AND context_id = ?
      AND identity_scope = ?
    LIMIT 1
  `).bind(transport, subjectId, contextId, identityScope).first();
  if (existing?.status === "revoked" || existing?.revoked_at) {
    return json({ bound: false, reason: "binding_revoked", request_id: requestId }, 409);
  }
  let bindingId = existing?.id || `binding-${crypto.randomUUID()}`;
  const previousPrincipalId = existing?.principal_id || null;
  if (existing) {
    await env.DB.prepare(`
      UPDATE transport_bindings
      SET principal_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(session.principal_id, bindingId).run();
  } else {
    await env.DB.prepare(`
      INSERT INTO transport_bindings (
        id, transport, subject_id, context_id,
        principal_id, identity_scope, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'active')
    `).bind(
      bindingId,
      transport,
      subjectId,
      contextId,
      session.principal_id,
      identityScope
    ).run();
  }
  await audit(env, request, {
    event_type: "transport.binding.self",
    principal_id: session.principal_id,
    device_id: session.device_id,
    session_id: session.id,
    identity_scope: identityScope,
    decision: "allow",
    metadata: {
      binding_id: bindingId,
      transport,
      subject_id: subjectId,
      context_id: contextId,
      previous_principal_id: previousPrincipalId
    },
    request_id: requestId
  });
  return json({
    bound: true,
    binding_id: bindingId,
    principal_id: session.principal_id,
    previous_principal_id: previousPrincipalId,
    identity_scope: identityScope,
    request_id: requestId
  });
}
__name(bindSelfTransport, "bindSelfTransport");
async function registerTransportAttestor(request, env, requestId) {
  const body = await readJson(request);
  const sessionId = String(body?.session_id || "").trim();
  const principalId = String(body?.principal_id || "").trim();
  const displayName = String(body?.display_name || "").trim();
  const deviceId = String(body?.device_id || "").trim();
  const deviceName = String(body?.device_name || "").trim();
  const transport = String(body?.transport || "").trim().toLowerCase();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  const publicJwk = body?.public_jwk;
  if (!sessionId || !principalId || !displayName || !deviceId || !deviceName || !transport || !contextId || !identityScope || !publicJwk) {
    return json({
      registered: false,
      reason: "transport_attestor_fields_required",
      request_id: requestId
    }, 400);
  }
  if (identityScope === "*" || !/^[a-z0-9._-]{1,64}$/.test(transport) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(principalId) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(deviceId) || !/^[a-z0-9][a-z0-9._-]{0,127}$/.test(identityScope) || contextId.length > 256 || displayName.length > 128 || deviceName.length > 128) {
    return json({
      registered: false,
      reason: "invalid_transport_attestor",
      request_id: requestId
    }, 400);
  }
  let jwk;
  try {
    jwk = typeof publicJwk === "string" ? JSON.parse(publicJwk) : publicJwk;
  } catch {
    return json({
      registered: false,
      reason: "invalid_public_jwk",
      request_id: requestId
    }, 400);
  }
  if (!jwk || typeof jwk !== "object" || jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string" || !jwk.x || !jwk.y || Object.prototype.hasOwnProperty.call(jwk, "d")) {
    return json({
      registered: false,
      reason: "invalid_public_jwk",
      request_id: requestId
    }, 400);
  }
  const session = await loadAuthorizationSession(env, sessionId);
  if (!session || session.session_kind !== "device" || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    return json({
      registered: false,
      reason: "invalid_session",
      request_id: requestId
    }, 401);
  }
  const requiredAssurance = capabilityAssurance("identity.admin");
  if (Number(session.assurance_level) < requiredAssurance) {
    return json({
      registered: false,
      reason: "step_up_required",
      current_assurance: Number(session.assurance_level),
      required_assurance: requiredAssurance,
      request_id: requestId
    }, 403);
  }
  const authorityRows = await env.DB.prepare(`
    SELECT capability, effect
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability IN ('identity.admin', 'delegate.authority')
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
  `).bind(session.principal_id, identityScope).all();
  const authority = authorityRows.results || [];
  const denied = authority.some((g) => g.effect === "deny");
  const hasIdentityAdmin = authority.some(
    (g) => g.effect === "allow" && g.capability === "identity.admin"
  );
  const hasDelegateAuthority = authority.some(
    (g) => g.effect === "allow" && g.capability === "delegate.authority"
  );
  if (denied || !hasIdentityAdmin || !hasDelegateAuthority) {
    return json({
      registered: false,
      reason: denied ? "explicit_deny" : "identity_admin_and_delegate_authority_required",
      request_id: requestId
    }, 403);
  }
  const existingPrincipal = await env.DB.prepare(`
    SELECT id, status
    FROM principals
    WHERE id = ?
  `).bind(principalId).first();
  if (existingPrincipal && existingPrincipal.status !== "active") {
    return json({
      registered: false,
      reason: "principal_unavailable",
      request_id: requestId
    }, 409);
  }
  const existingDevice = await env.DB.prepare(`
    SELECT id, principal_id, public_jwk, assurance_level, status, revoked_at
    FROM devices
    WHERE id = ?
  `).bind(deviceId).first();
  const canonicalPublicJwk = JSON.stringify({
    kty: "EC",
    crv: "P-256",
    x: jwk.x,
    y: jwk.y
  });
  if (existingDevice) {
    let existingJwk = null;
    try {
      const parsed = JSON.parse(existingDevice.public_jwk);
      existingJwk = JSON.stringify({
        kty: parsed.kty,
        crv: parsed.crv,
        x: parsed.x,
        y: parsed.y
      });
    } catch {
    }
    if (existingDevice.principal_id !== principalId || existingDevice.status !== "active" || existingDevice.revoked_at || Number(existingDevice.assurance_level) !== 2 || existingJwk !== canonicalPublicJwk) {
      return json({
        registered: false,
        reason: "device_conflict",
        request_id: requestId
      }, 409);
    }
  }
  const existingAttestor = await env.DB.prepare(`
    SELECT id, status, revoked_at
    FROM transport_attestors
    WHERE principal_id = ?
      AND transport = ?
      AND context_id = ?
      AND identity_scope = ?
    LIMIT 1
  `).bind(
    principalId,
    transport,
    contextId,
    identityScope
  ).first();
  if (existingAttestor && (existingAttestor.status !== "active" || existingAttestor.revoked_at)) {
    return json({
      registered: false,
      reason: "attestor_binding_revoked",
      request_id: requestId
    }, 409);
  }
  const denyGrant = await env.DB.prepare(`
    SELECT id
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'federation.exchange'
      AND effect = 'deny'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    LIMIT 1
  `).bind(principalId, identityScope).first();
  if (denyGrant) {
    return json({
      registered: false,
      reason: "target_explicitly_denied",
      request_id: requestId
    }, 409);
  }
  if (!existingPrincipal) {
    await env.DB.prepare(`
      INSERT INTO principals (
        id, display_name, status
      ) VALUES (?, ?, 'active')
    `).bind(principalId, displayName).run();
  }
  if (!existingDevice) {
    await env.DB.prepare(`
      INSERT INTO devices (
        id, principal_id, name, public_jwk,
        assurance_level, status
      ) VALUES (?, ?, ?, ?, 2, 'active')
    `).bind(
      deviceId,
      principalId,
      deviceName,
      canonicalPublicJwk
    ).run();
  }
  let federationGrant = await env.DB.prepare(`
    SELECT id, delegated_by
    FROM grants
    WHERE principal_id = ?
      AND identity_scope = ?
      AND capability = 'federation.exchange'
      AND effect = 'allow'
      AND revoked_at IS NULL
      AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
      AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
    ORDER BY created_at
    LIMIT 1
  `).bind(principalId, identityScope).first();
  if (!federationGrant) {
    const grantId = `grant-${crypto.randomUUID()}`;
    await env.DB.prepare(`
      INSERT INTO grants (
        id, principal_id, identity_scope, capability,
        effect, delegated_by
      ) VALUES (?, ?, ?, 'federation.exchange', 'allow', ?)
    `).bind(
      grantId,
      principalId,
      identityScope,
      session.principal_id
    ).run();
    federationGrant = {
      id: grantId,
      delegated_by: session.principal_id
    };
  }
  let attestorId = existingAttestor?.id || null;
  if (!attestorId) {
    attestorId = `attestor-${crypto.randomUUID()}`;
    await env.DB.prepare(`
      INSERT INTO transport_attestors (
        id, principal_id, transport, context_id,
        identity_scope, status, created_by
      ) VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).bind(
      attestorId,
      principalId,
      transport,
      contextId,
      identityScope,
      session.principal_id
    ).run();
  }
  await audit(env, request, {
    event_type: "transport.attestor.register",
    principal_id: session.principal_id,
    device_id: session.device_id,
    session_id: session.id,
    identity_scope: identityScope,
    capability: "identity.admin",
    decision: "allow",
    metadata: {
      attestor_id: attestorId,
      attestor_principal_id: principalId,
      attestor_device_id: deviceId,
      transport,
      context_id: contextId,
      federation_grant_id: federationGrant.id,
      federation_grant_delegated_by: federationGrant.delegated_by
    },
    request_id: requestId
  });
  return json({
    registered: true,
    attestor_id: attestorId,
    principal_id: principalId,
    device_id: deviceId,
    assurance_level: 2,
    transport,
    context_id: contextId,
    identity_scope: identityScope,
    federation_grant_id: federationGrant.id,
    federation_grant_delegated_by: federationGrant.delegated_by,
    request_id: requestId
  });
}
__name(registerTransportAttestor, "registerTransportAttestor");
async function validateTransportBindingsReadAuthority(body, env) {
  if (!body?.assertion || !body?.identity_scope) {
    return { active: false, reason: "assertion_identity_required" };
  }
  let payload;
  try {
    payload = await verifyAssertionJwt(body.assertion, env);
  } catch (err) {
    return { active: false, reason: "invalid_assertion" };
  }
  const capability = "transport.bindings.read";
  const identityScope = String(body.identity_scope).trim();
  if (!identityScope || identityScope === "*" || payload.identity_scope !== identityScope || !Array.isArray(payload.capabilities) || payload.capabilities.length !== 1 || payload.capabilities[0] !== capability) {
    return {
      active: false,
      reason: "assertion_scope_mismatch",
      payload
    };
  }
  const session = await loadAuthorizationSession(env, payload.sid);
  let reason = null;
  let boundGrant = null;
  if (!session || session.principal_id !== payload.sub || session.device_id !== payload.did || session.revoked_at || session.device_revoked_at || session.principal_status !== "active" || session.device_status !== "active" || Date.parse(session.expires_at) <= Date.now()) {
    reason = "invalid_session";
  }
  if (!reason && Number(payload.aal) !== Number(session.assurance_level)) {
    reason = "assurance_changed";
  }
  if (!reason && Number(session.assurance_level) < capabilityAssurance(capability)) {
    reason = "step_up_required";
  }
  if (!reason) {
    const grants = await env.DB.prepare(`
      SELECT id, capability, effect, identity_scope, delegated_by
      FROM grants
      WHERE principal_id = ?
        AND revoked_at IS NULL
        AND (not_before IS NULL OR datetime(not_before) <= datetime('now'))
        AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))
        AND (identity_scope = ? OR identity_scope = '*')
        AND (capability = ? OR capability = '*')
      ORDER BY CASE WHEN effect = 'deny' THEN 0 ELSE 1 END
    `).bind(
      payload.sub,
      identityScope,
      capability
    ).all();
    const rows = grants.results || [];
    const denied = rows.some((g) => g.effect === "deny");
    boundGrant = rows.find(
      (g) => g.id === payload.grant_id && g.effect === "allow"
    );
    if (denied) {
      reason = "explicit_deny";
    } else if (!boundGrant) {
      reason = "bound_grant_inactive";
    }
  }
  return {
    active: !reason,
    reason,
    payload,
    session,
    capability,
    identityScope,
    boundGrant
  };
}
__name(validateTransportBindingsReadAuthority, "validateTransportBindingsReadAuthority");
async function listTransportBindings(request, env, requestId) {
  const body = await readJson(request);
  const authority = await validateTransportBindingsReadAuthority(body, env);
  if (!authority.active) {
    await audit(env, request, {
      event_type: "transport.bindings.read",
      principal_id: authority.payload?.sub || null,
      device_id: authority.payload?.did || null,
      session_id: authority.payload?.sid || null,
      identity_scope: body?.identity_scope || null,
      capability: "transport.bindings.read",
      decision: "deny",
      metadata: { reason: authority.reason || "unauthorized" },
      request_id: requestId
    });
    return json({
      authorized: false,
      reason: authority.reason || "unauthorized",
      request_id: requestId
    }, authority.reason === "invalid_assertion" ? 401 : 403);
  }
  const rows = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.transport,
      tb.subject_id,
      tb.context_id,
      tb.principal_id,
      tb.identity_scope,
      tb.status,
      tb.created_at,
      tb.updated_at
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.identity_scope = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
    ORDER BY tb.transport, tb.context_id, tb.subject_id
  `).bind(authority.identityScope).all();
  const bindings = rows.results || [];
  await audit(env, request, {
    event_type: "transport.bindings.read",
    principal_id: authority.payload.sub,
    device_id: authority.payload.did,
    session_id: authority.payload.sid,
    identity_scope: authority.identityScope,
    capability: authority.capability,
    decision: "allow",
    metadata: {
      grant_id: authority.payload.grant_id,
      count: bindings.length
    },
    request_id: requestId
  });
  return json({
    authorized: true,
    identity_scope: authority.identityScope,
    bindings,
    request_id: requestId
  });
}
__name(listTransportBindings, "listTransportBindings");
async function resolveTransportBinding(request, env, requestId) {
  const body = await readJson(request);
  const transport = String(body?.transport || "").trim().toLowerCase();
  const subjectId = String(body?.subject_id || "").trim();
  const contextId = String(body?.context_id || "").trim();
  const identityScope = String(body?.identity_scope || "").trim();
  if (!transport || !subjectId || !contextId || !identityScope || !/^[a-z0-9._-]{1,64}$/.test(transport) || subjectId.length > 256 || contextId.length > 256 || identityScope.length > 256) {
    return json({
      bound: false,
      reason: "invalid_transport_binding_request",
      request_id: requestId
    }, 400);
  }
  const row = await env.DB.prepare(`
    SELECT
      tb.id,
      tb.principal_id,
      tb.identity_scope,
      tb.status,
      tb.revoked_at,
      p.status AS principal_status
    FROM transport_bindings tb
    JOIN principals p ON p.id = tb.principal_id
    WHERE tb.transport = ?
      AND tb.subject_id = ?
      AND tb.context_id = ?
      AND tb.status = 'active'
      AND tb.revoked_at IS NULL
      AND p.status = 'active'
      AND (tb.identity_scope = ? OR tb.identity_scope = '*')
    ORDER BY CASE WHEN tb.identity_scope = ? THEN 0 ELSE 1 END
    LIMIT 1
  `).bind(
    transport,
    subjectId,
    contextId,
    identityScope,
    identityScope
  ).first();
  const bound = Boolean(row);
  await audit(env, request, {
    event_type: "transport.binding.resolve",
    principal_id: row?.principal_id || null,
    identity_scope: identityScope,
    decision: bound ? "allow" : "deny",
    metadata: {
      transport,
      subject_id: subjectId,
      context_id: contextId,
      binding_id: row?.id || null,
      reason: bound ? null : "no_active_binding"
    },
    request_id: requestId
  });
  if (!bound) {
    return json({
      bound: false,
      reason: "no_active_binding",
      request_id: requestId
    }, 200);
  }
  return json({
    bound: true,
    binding_id: row.id,
    principal_id: row.principal_id,
    identity_scope: identityScope,
    transport,
    request_id: requestId
  });
}
__name(resolveTransportBinding, "resolveTransportBinding");
async function verifyExecutionRequestJwt(assertion, env) {
  if (typeof assertion !== "string") {
    throw new Error("invalid_execution_request_assertion");
  }
  const parts = assertion.split(".");
  if (parts.length !== 3) {
    throw new Error("invalid_execution_request_jwt");
  }
  const [h, p, sig] = parts;
  const header = JSON.parse(
    new TextDecoder().decode(fromB64url(h))
  );
  const payload = JSON.parse(
    new TextDecoder().decode(fromB64url(p))
  );
  if (header.alg !== "ES256" || header.typ !== "JWT" || header.kid !== env.AUTH_SIGNING_KID) {
    throw new Error("invalid_execution_request_header");
  }
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.AUTH_SIGNING_PUBLIC_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    fromB64url(sig),
    enc.encode(`${h}.${p}`)
  );
  if (!ok) throw new Error("bad_execution_request_signature");
  const now = Math.floor(Date.now() / 1e3);
  if (payload.iss !== env.ISSUER || payload.aud !== env.AUDIENCE) {
    throw new Error("execution_request_issuer_or_audience");
  }
  const stringClaims = [
    "assertion_type",
    "sub",
    "client_principal_id",
    "client_device_id",
    "client_session_id",
    "transport_attestor_id",
    "transport",
    "transport_subject_id",
    "transport_context_id",
    "transport_binding_id",
    "identity_scope",
    "target_principal_id",
    "capability",
    "executor_grant_id",
    "executor_grant_delegated_by",
    "execution_request_id",
    "request_sha256",
    "jti",
    "provenance"
  ];
  for (const claim of stringClaims) {
    if (typeof payload[claim] !== "string" || payload[claim].trim().length < 1) {
      throw new Error(
        `missing_execution_request_claim:${claim}`
      );
    }
  }
  if (payload.assertion_type !== "execution_request") {
    throw new Error("invalid_execution_request_type");
  }
  if (payload.provenance !== "gennyauth.site") {
    throw new Error("invalid_execution_request_provenance");
  }
  if (!/^[a-f0-9]{64}$/.test(payload.request_sha256)) {
    throw new Error("invalid_execution_request_digest");
  }
  if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.nbf) || !Number.isInteger(payload.exp)) {
    throw new Error("invalid_execution_request_timestamps");
  }
  if (payload.exp <= now) {
    throw new Error("execution_request_expired");
  }
  if (payload.nbf > now + 5) {
    throw new Error("execution_request_not_yet_valid");
  }
  if (payload.iat > now + 5 || payload.nbf > payload.iat || payload.iat - payload.nbf > 10 || payload.exp <= payload.iat || payload.exp - payload.iat > 360) {
    throw new Error("invalid_execution_request_time_window");
  }
  return payload;
}
__name(verifyExecutionRequestJwt, "verifyExecutionRequestJwt");
async function verifyAssertionJwt(assertion, env) {
  if (typeof assertion !== "string") throw new Error("invalid_assertion");
  const parts = assertion.split(".");
  if (parts.length !== 3) throw new Error("invalid_jwt");
  const [h, p, sig] = parts;
  const header = JSON.parse(new TextDecoder().decode(fromB64url(h)));
  const payload = JSON.parse(new TextDecoder().decode(fromB64url(p)));
  if (header.alg !== "ES256" || header.typ !== "JWT" || header.kid !== env.AUTH_SIGNING_KID) throw new Error("invalid_header");
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.AUTH_SIGNING_PUBLIC_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    fromB64url(sig),
    enc.encode(`${h}.${p}`)
  );
  if (!ok) throw new Error("bad_signature");
  const now = Math.floor(Date.now() / 1e3);
  if (payload.iss !== env.ISSUER || payload.aud !== env.AUDIENCE) throw new Error("issuer_or_audience");
  const stringClaims = [
    "sub",
    "sid",
    "did",
    "jti",
    "identity_scope",
    "grant_id",
    "provenance"
  ];
  for (const claim of stringClaims) {
    if (typeof payload[claim] !== "string" || payload[claim].trim().length < 1) throw new Error("missing_claims");
  }
  if (payload.provenance !== "gennyauth.site") {
    throw new Error("invalid_provenance");
  }
  if (!Number.isInteger(payload.aal) || payload.aal < 1 || payload.aal > 3) throw new Error("invalid_assurance");
  if (!Array.isArray(payload.capabilities) || payload.capabilities.length !== 1 || typeof payload.capabilities[0] !== "string" || payload.capabilities[0].trim().length < 1) throw new Error("invalid_capabilities");
  if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.nbf) || !Number.isInteger(payload.exp)) throw new Error("invalid_timestamps");
  if (payload.exp <= now) throw new Error("expired");
  if (payload.nbf > now + 5) throw new Error("not_yet_valid");
  if (payload.iat > now + 5 || payload.nbf > payload.iat || payload.iat - payload.nbf > 10 || payload.exp <= payload.iat || payload.exp - payload.iat > 900) throw new Error("invalid_time_window");
  return payload;
}
__name(verifyAssertionJwt, "verifyAssertionJwt");
async function registerCoreIdentity(request, env, requestId) {
  const coreSecret = request.headers.get("x-genny-core-registration");
  if (!env.CORE_REGISTRATION_SECRET || coreSecret !== env.CORE_REGISTRATION_SECRET) {
    return json({ error: "forbidden", request_id: requestId }, 403);
  }
  const body = await readJson(request);
  const identityScope = String(body?.identity_scope || "").trim();
  const rootPrincipalId = String(
    env.IDENTITY_ROOT_PRINCIPAL_ID || ""
  ).trim();
  if (!identityScope) {
    return json({
      error: "identity_scope_required",
      request_id: requestId
    }, 400);
  }
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(identityScope)) {
    return json({
      error: "invalid_identity_scope",
      request_id: requestId
    }, 400);
  }
  if (!rootPrincipalId) {
    return json({
      registered: false,
      reason: "identity_root_principal_not_configured",
      request_id: requestId
    }, 503);
  }
  if (identityScope === "*") {
    return json({
      error: "wildcard_identity_root_forbidden",
      request_id: requestId
    }, 400);
  }
  const principal = await env.DB.prepare(`
    SELECT id, status
    FROM principals
    WHERE id = ?
  `).bind(rootPrincipalId).first();
  if (!principal || principal.status !== "active") {
    return json({
      registered: false,
      reason: "root_principal_unavailable",
      request_id: requestId
    }, 503);
  }
  const existingRoot = await env.DB.prepare(`
    SELECT identity_scope, root_principal_id, initialized_via
    FROM identity_authority_roots
    WHERE identity_scope = ?
  `).bind(identityScope).first();
  if (existingRoot) {
    if (existingRoot.root_principal_id !== rootPrincipalId) {
      return json({
        registered: false,
        reason: "identity_root_conflict",
        identity_scope: identityScope,
        request_id: requestId
      }, 409);
    }
    return json({
      registered: true,
      idempotent_replay: true,
      identity_scope: identityScope,
      root_principal_id: rootPrincipalId,
      request_id: requestId
    });
  }
  const existingAuthority = await env.DB.prepare(`
    SELECT id
    FROM grants
    WHERE identity_scope = ?
      AND effect = 'allow'
      AND revoked_at IS NULL
      AND capability IN (
        'identity.admin',
        'delegate.authority',
        'revoke.authority'
      )
    LIMIT 1
  `).bind(identityScope).first();
  if (existingAuthority) {
    return json({
      registered: false,
      reason: "identity_authority_already_present",
      identity_scope: identityScope,
      request_id: requestId
    }, 409);
  }
  const capabilities = [
    "identity.admin",
    "delegate.authority",
    "revoke.authority"
  ];
  const grantIds = capabilities.map(
    () => `grant-${crypto.randomUUID()}`
  );
  const statements = [
    env.DB.prepare(`
      INSERT INTO identity_authority_roots (
        identity_scope,
        root_principal_id,
        source_ref,
        initialized_via
      ) VALUES (?, ?, ?, 'core_registration')
    `).bind(
      identityScope,
      rootPrincipalId,
      `genny://core/identity/${identityScope}`
    )
  ];
  for (let i = 0; i < capabilities.length; i++) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO grants (
          id,
          principal_id,
          identity_scope,
          capability,
          effect,
          delegated_by
        ) VALUES (?, ?, ?, ?, 'allow', NULL)
      `).bind(
        grantIds[i],
        rootPrincipalId,
        identityScope,
        capabilities[i]
      )
    );
  }
  await env.DB.batch(statements);
  await audit(env, request, {
    event_type: "authority.root.initialized",
    principal_id: rootPrincipalId,
    identity_scope: identityScope,
    decision: "allow",
    metadata: {
      initialized_via: "core_registration",
      source_ref: `genny://core/identity/${identityScope}`,
      capabilities,
      grant_ids: grantIds
    },
    request_id: requestId
  });
  return json({
    registered: true,
    idempotent_replay: false,
    identity_scope: identityScope,
    root_principal_id: rootPrincipalId,
    capabilities,
    grant_ids: grantIds,
    request_id: requestId
  });
}
__name(registerCoreIdentity, "registerCoreIdentity");
async function initializeIdentityAuthorityRoot(request, env, requestId) {
  const adminSecret = request.headers.get("x-genny-bootstrap-admin");
  if (!env.BOOTSTRAP_ADMIN_SECRET || adminSecret !== env.BOOTSTRAP_ADMIN_SECRET) {
    return json({ error: "forbidden", request_id: requestId }, 403);
  }
  const body = await readJson(request);
  const identityScope = String(body?.identity_scope || "").trim();
  const rootPrincipalId = String(body?.root_principal_id || "").trim();
  const sourceRef = typeof body?.source_ref === "string" && body.source_ref.trim().length <= 256 ? body.source_ref.trim() : null;
  if (!identityScope || !rootPrincipalId) {
    return json({
      error: "identity_scope_and_root_principal_required",
      request_id: requestId
    }, 400);
  }
  if (identityScope === "*") {
    return json({
      error: "wildcard_identity_root_forbidden",
      request_id: requestId
    }, 400);
  }
  const principal = await env.DB.prepare(`
    SELECT id, status
    FROM principals
    WHERE id = ?
  `).bind(rootPrincipalId).first();
  if (!principal || principal.status !== "active") {
    return json({
      initialized: false,
      reason: "root_principal_unavailable",
      request_id: requestId
    }, 404);
  }
  const existingRoot = await env.DB.prepare(`
    SELECT identity_scope, root_principal_id, source_ref, created_at
    FROM identity_authority_roots
    WHERE identity_scope = ?
  `).bind(identityScope).first();
  if (existingRoot) {
    return json({
      initialized: false,
      reason: "identity_root_already_initialized",
      identity_scope: identityScope,
      root_principal_id: existingRoot.root_principal_id,
      request_id: requestId
    }, 409);
  }
  const existingAuthority = await env.DB.prepare(`
    SELECT id, principal_id, capability
    FROM grants
    WHERE identity_scope = ?
      AND effect = 'allow'
      AND revoked_at IS NULL
      AND capability IN (
        'identity.admin',
        'delegate.authority',
        'revoke.authority'
      )
    LIMIT 1
  `).bind(identityScope).first();
  if (existingAuthority) {
    return json({
      initialized: false,
      reason: "identity_authority_already_present",
      identity_scope: identityScope,
      request_id: requestId
    }, 409);
  }
  const capabilities = [
    "identity.admin",
    "delegate.authority",
    "revoke.authority"
  ];
  const grantIds = capabilities.map(
    () => `grant-${crypto.randomUUID()}`
  );
  const statements = [
    env.DB.prepare(`
      INSERT INTO identity_authority_roots (
        identity_scope,
        root_principal_id,
        source_ref,
        initialized_via
      ) VALUES (?, ?, ?, 'bootstrap_admin')
    `).bind(identityScope, rootPrincipalId, sourceRef)
  ];
  for (let i = 0; i < capabilities.length; i++) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO grants (
          id,
          principal_id,
          identity_scope,
          capability,
          effect,
          delegated_by
        ) VALUES (?, ?, ?, ?, 'allow', NULL)
      `).bind(
        grantIds[i],
        rootPrincipalId,
        identityScope,
        capabilities[i]
      )
    );
  }
  await env.DB.batch(statements);
  await audit(env, request, {
    event_type: "authority.root.initialized",
    principal_id: rootPrincipalId,
    identity_scope: identityScope,
    decision: "allow",
    metadata: {
      initialized_via: "bootstrap_admin",
      source_ref: sourceRef,
      capabilities,
      grant_ids: grantIds
    },
    request_id: requestId
  });
  return json({
    initialized: true,
    identity_scope: identityScope,
    root_principal_id: rootPrincipalId,
    capabilities,
    grant_ids: grantIds,
    request_id: requestId
  });
}
__name(initializeIdentityAuthorityRoot, "initializeIdentityAuthorityRoot");
async function revoke(request, env, requestId) {
  const adminSecret = request.headers.get("x-genny-bootstrap-admin");
  if (!env.BOOTSTRAP_ADMIN_SECRET || adminSecret !== env.BOOTSTRAP_ADMIN_SECRET) return json({ error: "forbidden", request_id: requestId }, 403);
  const body = await readJson(request);
  if (!body?.kind || !body?.target_id || !["session", "federated_session", "device", "grant", "principal"].includes(body.kind)) return json({ error: "invalid_revocation", request_id: requestId }, 400);
  const id = crypto.randomUUID();
  const tableMap = {
    session: "sessions",
    federated_session: "federated_sessions",
    device: "devices",
    grant: "grants"
  };
  if (body.kind === "principal") {
    await env.DB.prepare("UPDATE principals SET status = 'revoked', updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(body.target_id).run();
  } else {
    const table = tableMap[body.kind];
    await env.DB.prepare(`UPDATE ${table} SET revoked_at = CURRENT_TIMESTAMP${body.kind === "device" ? ", status = 'revoked'" : ""} WHERE id = ?`).bind(body.target_id).run();
  }
  await env.DB.prepare("INSERT INTO revocations (id, kind, target_id, reason) VALUES (?, ?, ?, ?)").bind(id, body.kind, body.target_id, body.reason || null).run();
  await audit(env, request, { event_type: "authority.revoked", decision: "allow", metadata: { kind: body.kind, target_id: body.target_id, reason: body.reason || null }, request_id: requestId });
  return json({ revoked: true, revocation_id: id, request_id: requestId });
}
__name(revoke, "revoke");
function capabilityAssurance(cap) {
  if (["identity.shutdown", "identity.migration", "identity.admin", "credential.access", "delegate.authority", "revoke.authority", "canon.promotion", "financial.action"].includes(cap)) return 3;
  if (["execute.local", "execute.remote", "external_api.action", "memory.restricted.read", "memory.private.read", "memory.append", "software.modify", "software.deploy", "audit.anchor", "federation.exchange", "federation.provision", "transport.bindings.read"].includes(cap)) return 2;
  return 1;
}
__name(capabilityAssurance, "capabilityAssurance");
async function signJwt(payload, env) {
  const header = { alg: "ES256", typ: "JWT", kid: env.AUTH_SIGNING_KID };
  const h = b64url(enc.encode(JSON.stringify(header)));
  const p = b64url(enc.encode(JSON.stringify(payload)));
  const data = enc.encode(`${h}.${p}`);
  const privateKey = await crypto.subtle.importKey("jwk", JSON.parse(env.AUTH_SIGNING_PRIVATE_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, data);
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}
__name(signJwt, "signJwt");
async function audit(env, request, e) {
  const cfIp = request.headers.get("cf-connecting-ip");
  const ua = request.headers.get("user-agent");
  await env.DB.prepare(`
    INSERT INTO audit_events (event_id, event_type, principal_id, device_id, session_id, identity_scope, capability, decision, source_ip, user_agent, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), e.event_type, e.principal_id || null, e.device_id || null, e.session_id || null, e.identity_scope || null, e.capability || null, e.decision || null, cfIp, ua, JSON.stringify({ ...e.metadata || {}, request_id: e.request_id })).run();
}
__name(audit, "audit");
async function readJson(request) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) return null;
  return request.json();
}
__name(readJson, "readJson");
function clampInt(v, min, max, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.trunc(n))) : fallback;
}
__name(clampInt, "clampInt");
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    }
  });
}
__name(json, "json");
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
__name(b64url, "b64url");
function fromB64url(s) {
  const pad = "=".repeat((4 - s.length % 4) % 4);
  const raw = atob(s.replaceAll("-", "+").replaceAll("_", "/") + pad);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
__name(fromB64url, "fromB64url");
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
