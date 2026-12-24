var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
import { DurableObject } from "cloudflare:workers";
import SEAL_MASTER_PNG from "./12dc35b28ed616a2820b53a2f0217320fac8d7aa-seal-master.png";
var NETWORK_VERSION = "0.1.0";
var MAX_BATCH_EVENTS = 100;
var DEFAULT_PULL_LIMIT = 100;
var MAX_PULL_LIMIT = 200;
var MAX_EVENT_BYTES = 512 * 1024;
var DEFAULT_SCOPES = [
  "identity:read",
  "memory:read",
  "memory:append",
  "context:read"
];
var SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-GENNY-Network-Version": NETWORK_VERSION
};
var HttpError = class extends Error {
  static {
    __name(this, "HttpError");
  }
  constructor(status, message, code = "request_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
};
function jsonResponse(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
      ...extraHeaders
    }
  });
}
__name(jsonResponse, "jsonResponse");
function withSecurityHeaders(response, request) {
  const headers = new Headers(response.headers);
  const isHtml = (headers.get("Content-Type") || "").includes("text/html");
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (key === "Content-Security-Policy" && isHtml && headers.has("Content-Security-Policy")) {
      continue;
    }
    headers.set(key, value);
  }
  const origin = request.headers.get("Origin");
  if (origin === "https://genny.site" || origin === "https://www.genny.site" || origin === "http://127.0.0.1:18888") {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
__name(withSecurityHeaders, "withSecurityHeaders");
function preflightResponse(request) {
  const origin = request.headers.get("Origin");
  const headers = new Headers(SECURITY_HEADERS);
  if (origin === "https://genny.site" || origin === "https://www.genny.site" || origin === "http://127.0.0.1:18888") {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-GENNY-Device-ID");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }
  return new Response(null, { status: 204, headers });
}
__name(preflightResponse, "preflightResponse");
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
__name(nowIso, "nowIso");
function clampInteger(value, minimum, maximum, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}
__name(clampInteger, "clampInteger");
function validateIdentityId(identityId) {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(identityId)) {
    throw new HttpError(400, "Invalid identity identifier.", "invalid_identity_id");
  }
  return identityId;
}
__name(validateIdentityId, "validateIdentityId");
function validateDeviceId(deviceId) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(deviceId || "")) {
    throw new HttpError(400, "Invalid device identifier.", "invalid_device_id");
  }
  return deviceId;
}
__name(validateDeviceId, "validateDeviceId");
function validateEventId(eventId) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:@/+-]{0,239}$/.test(eventId || "")) {
    throw new HttpError(400, "Invalid event identifier.", "invalid_event_id");
  }
  return eventId;
}
__name(validateEventId, "validateEventId");
function validateOperationId(operationId) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:@/+-]{0,159}$/.test(operationId || "")) {
    throw new HttpError(400, "Invalid operation identifier.", "invalid_operation_id");
  }
  return operationId;
}
__name(validateOperationId, "validateOperationId");
function validateRelationshipId(relationshipId) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(relationshipId || "")) {
    throw new HttpError(400, "Invalid relationship identifier.", "invalid_relationship_id");
  }
  return relationshipId;
}
__name(validateRelationshipId, "validateRelationshipId");
function bearerToken(request) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}
__name(bearerToken, "bearerToken");
function stableNormalize(value) {
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value && typeof value === "object") {
    const output = {};
    for (const key of Object.keys(value).sort()) {
      output[key] = stableNormalize(value[key]);
    }
    return output;
  }
  if (value === void 0) return null;
  return value;
}
__name(stableNormalize, "stableNormalize");
function stableStringify(value) {
  return JSON.stringify(stableNormalize(value));
}
__name(stableStringify, "stableStringify");
function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
__name(bytesToHex, "bytesToHex");
async function sha256Bytes(value) {
  const input = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", input));
}
__name(sha256Bytes, "sha256Bytes");
async function sha256Hex(value) {
  return bytesToHex(await sha256Bytes(value));
}
__name(sha256Hex, "sha256Hex");
var ANCHOR_ALGS = { sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" };
async function anchorDigestHex(alg, value) {
  const name = ANCHOR_ALGS[alg] || "SHA-256";
  const input = new TextEncoder().encode(value);
  return bytesToHex(new Uint8Array(await crypto.subtle.digest(name, input)));
}
__name(anchorDigestHex, "anchorDigestHex");
async function constantTimeEqual(a, b) {
  const [left, right] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
function base64UrlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
__name(base64UrlToBytes, "base64UrlToBytes");
function bytesToBase64Url(bytes) {
  let binary = "";
  const chunk = 32768;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
__name(bytesToBase64Url, "bytesToBase64Url");
async function parseJsonRequest(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (_error) {
    throw new HttpError(400, "Request body must be valid JSON.", "invalid_json");
  }
}
__name(parseJsonRequest, "parseJsonRequest");
async function requireRoot(request, env) {
  const token = bearerToken(request);
  if (!token || !env.GENNY_ROOT_TOKEN) {
    throw new HttpError(401, "Root authorization required.", "root_authorization_required");
  }
  if (!await constantTimeEqual(token, env.GENNY_ROOT_TOKEN)) {
    throw new HttpError(403, "Root authorization denied.", "root_authorization_denied");
  }
}
__name(requireRoot, "requireRoot");
function scopeSet(row) {
  try {
    return new Set(JSON.parse(row.scopes_json || "[]"));
  } catch (_error) {
    return /* @__PURE__ */ new Set();
  }
}
__name(scopeSet, "scopeSet");
var IdentityRegistryObject = class extends DurableObject {
  static {
    __name(this, "IdentityRegistryObject");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS identities (
        identity_id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS identity_reservations (
        reservation_id TEXT PRIMARY KEY,
        identity_id TEXT NOT NULL,
        application_principal_id TEXT NOT NULL,
        federation_context TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        released_at TEXT,
        FOREIGN KEY(identity_id) REFERENCES identities(identity_id)
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_identity_reservations_active
        ON identity_reservations(
          identity_id,
          application_principal_id,
          federation_context
        )
        WHERE released_at IS NULL;
    `);
  }
  register(body) {
    const identityId = validateIdentityId(body?.identity_id);
    const createdAt = String(body?.created_at || "").trim();
    if (!createdAt || Number.isNaN(Date.parse(createdAt))) {
      throw new HttpError(
        400,
        "Canonical identity creation time is required.",
        "invalid_identity_created_at"
      );
    }
    const existing = this.sql.exec(
      `SELECT identity_id, created_at
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId
    ).toArray()[0];
    if (existing && existing.created_at !== createdAt) {
      throw new HttpError(
        409,
        "Identity registry creation time conflicts with canonical identity metadata.",
        "identity_registry_created_at_conflict"
      );
    }
    const timestamp = nowIso();
    if (existing) {
      this.sql.exec(
        `UPDATE identities
         SET updated_at = ?
         WHERE identity_id = ?`,
        timestamp,
        identityId
      );
    } else {
      this.sql.exec(
        `INSERT INTO identities(identity_id, created_at, updated_at)
         VALUES (?, ?, ?)`,
        identityId,
        createdAt,
        timestamp
      );
    }
    return {
      registered: true,
      idempotent_replay: Boolean(existing),
      identity_id: identityId,
      created_at: createdAt
    };
  }
  reserve(body) {
    const identityId = validateIdentityId(body?.identity_id);
    const applicationPrincipalId = String(body?.application_principal_id || "").trim();
    const federationContext = String(body?.federation_context || "").trim();
    if (!applicationPrincipalId || applicationPrincipalId === "*" || applicationPrincipalId.length > 160) {
      throw new HttpError(
        400,
        "Explicit application principal is required.",
        "invalid_application_principal"
      );
    }
    if (!federationContext || federationContext === "*" || federationContext.length > 120) {
      throw new HttpError(
        400,
        "Explicit federation context is required.",
        "invalid_federation_context"
      );
    }
    const identity = this.sql.exec(
      `SELECT identity_id
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId
    ).toArray()[0];
    if (!identity) {
      throw new HttpError(
        404,
        "Identity is not present in the canonical registry.",
        "identity_not_registered"
      );
    }
    const existing = this.sql.exec(
      `SELECT reservation_id, identity_id, application_principal_id,
              federation_context, created_at, updated_at
       FROM identity_reservations
       WHERE identity_id = ?
         AND application_principal_id = ?
         AND federation_context = ?
         AND released_at IS NULL
       LIMIT 1`,
      identityId,
      applicationPrincipalId,
      federationContext
    ).toArray()[0];
    if (existing) {
      return {
        reserved: true,
        idempotent_replay: true,
        ...existing
      };
    }
    const timestamp = nowIso();
    const reservationId = crypto.randomUUID();
    this.sql.exec(
      `INSERT INTO identity_reservations(
         reservation_id,
         identity_id,
         application_principal_id,
         federation_context,
         created_at,
         updated_at,
         released_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
      reservationId,
      identityId,
      applicationPrincipalId,
      federationContext,
      timestamp,
      timestamp
    );
    return {
      reserved: true,
      idempotent_replay: false,
      reservation_id: reservationId,
      identity_id: identityId,
      application_principal_id: applicationPrincipalId,
      federation_context: federationContext,
      created_at: timestamp,
      updated_at: timestamp
    };
  }
  release(body) {
    const identityId = validateIdentityId(body?.identity_id);
    const reservationId = String(body?.reservation_id || "").trim();
    if (!reservationId || reservationId.length > 160) {
      throw new HttpError(
        400,
        "Reservation identifier is required.",
        "invalid_reservation_id"
      );
    }
    const existing = this.sql.exec(
      `SELECT reservation_id, identity_id, application_principal_id,
              federation_context, created_at, updated_at, released_at
       FROM identity_reservations
       WHERE reservation_id = ?
         AND identity_id = ?
       LIMIT 1`,
      reservationId,
      identityId
    ).toArray()[0];
    if (!existing) {
      throw new HttpError(
        404,
        "Identity reservation was not found.",
        "identity_reservation_not_found"
      );
    }
    if (existing.released_at) {
      return {
        released: true,
        idempotent_replay: true,
        ...existing
      };
    }
    const timestamp = nowIso();
    this.sql.exec(
      `UPDATE identity_reservations
       SET released_at = ?, updated_at = ?
       WHERE reservation_id = ?
         AND identity_id = ?
         AND released_at IS NULL`,
      timestamp,
      timestamp,
      reservationId,
      identityId
    );
    return {
      released: true,
      idempotent_replay: false,
      ...existing,
      updated_at: timestamp,
      released_at: timestamp
    };
  }
  reservations(identityId) {
    identityId = validateIdentityId(identityId);
    const identity = this.sql.exec(
      `SELECT identity_id, created_at, updated_at
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId
    ).toArray()[0];
    if (!identity) {
      throw new HttpError(
        404,
        "Identity is not present in the canonical registry.",
        "identity_not_registered"
      );
    }
    const reservations = this.sql.exec(
      `SELECT reservation_id, identity_id, application_principal_id,
              federation_context, created_at, updated_at, released_at
       FROM identity_reservations
       WHERE identity_id = ?
       ORDER BY created_at, reservation_id`,
      identityId
    ).toArray();
    return {
      identity,
      reservations
    };
  }
  list() {
    return this.sql.exec(
      `SELECT identity_id, created_at, updated_at
       FROM identities
       ORDER BY created_at, identity_id`
    ).toArray();
  }
  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/register" && request.method === "POST") {
        return jsonResponse(this.register(await parseJsonRequest(request)));
      }
      if (url.pathname === "/identities" && request.method === "GET") {
        return jsonResponse({ identities: this.list() });
      }
      if (url.pathname === "/reserve" && request.method === "POST") {
        return jsonResponse(this.reserve(await parseJsonRequest(request)));
      }
      if (url.pathname === "/release" && request.method === "POST") {
        return jsonResponse(this.release(await parseJsonRequest(request)));
      }
      if (url.pathname === "/reservations" && request.method === "GET") {
        return jsonResponse(
          this.reservations(url.searchParams.get("identity_id"))
        );
      }
      return jsonResponse({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse(
          { error: error.code, message: error.message },
          error.status
        );
      }
      console.error("IdentityRegistryObject error", error);
      return jsonResponse(
        { error: "internal_error", message: "GENNY identity registry encountered an error." },
        500
      );
    }
  }
};
var ANCHOR_CEREMONIES = /* @__PURE__ */ new Set([
  "owner-session",
  "client-session",
  "sign-link"
]);
var ANCHOR_SCOPES = /* @__PURE__ */ new Set(["anchors:issue", "anchors:verify"]);
function anchorFieldError(field, message) {
  return new HttpError(
    400,
    message || `Invalid anchor field: ${field}.`,
    "invalid_anchor_field"
  );
}
__name(anchorFieldError, "anchorFieldError");
function requireAnchorString(container, field, maxLength = 512, label = field) {
  const value = container?.[field];
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw anchorFieldError(label);
  }
  return value;
}
__name(requireAnchorString, "requireAnchorString");
function figureSeedOf(row) {
  try {
    const f = JSON.parse(row.facts_json);
    if (f && typeof f.figure_seed === "string" && /^[0-9a-f]{64}$/.test(f.figure_seed)) return f.figure_seed;
  } catch (ignored) {
  }
  return row.figure_seed || null;
}
__name(figureSeedOf, "figureSeedOf");
function publicSettingsOf(facts) {
  if (!facts || typeof facts !== "object") return null;
  var s = facts.settings;
  if (!s || typeof s !== "object") return null;
  var out = {}, any = false;
  function num(v, key) {
    if (typeof v === "number" && isFinite(v)) {
      out[key] = v;
      any = true;
    }
  }
  __name(num, "num");
  num(s.x, "x");
  num(s.y, "y");
  num(s.scale, "scale");
  num(s.center_opacity, "center_opacity");
  num(s.filament_opacity, "filament_opacity");
  num(s.filament_density, "fd");
  num(s.border_density, "bd");
  num(s.border_opacity, "border_opacity");
  num(s.border_brightness, "border_brightness");
  num(s.border_shimmer, "border_shimmer");
  if (typeof s.border_colors === "number" && isFinite(s.border_colors)) {
    out.border_colors = s.border_colors;
    any = true;
  } else if (typeof s.border_colors === "string" && s.border_colors.length > 0 && s.border_colors.length <= 40) {
    out.border_colors = s.border_colors;
    any = true;
  }
  num(s.uv_intensity, "uv_intensity");
  num(s.web_intensity, "web_intensity");
  if (Array.isArray(s.seal_text)) {
    var st = [];
    s.seal_text.forEach(function(t) {
      if (typeof t === "string" && t.length > 0 && t.length <= 160) st.push(t);
    });
    if (st.length) {
      out.seal_text = st.slice(0, 2);
      any = true;
    }
  }
  function str(v, key, max) {
    if (typeof v === "string" && v.length > 0 && v.length <= max) {
      out[key] = v;
      any = true;
    }
  }
  __name(str, "str");
  function strArr(v, key, n, max) {
    if (Array.isArray(v)) {
      var a = [];
      v.forEach(function(t) {
        if (typeof t === "string" && t.length > 0 && t.length <= max) a.push(t);
      });
      if (a.length) {
        out[key] = a.slice(0, n);
        any = true;
      }
    }
  }
  __name(strArr, "strArr");
  if (s.paper === "bright" || s.paper === "ground") {
    out.paper = s.paper;
    any = true;
  }
  str(s.seal_shape, "seal_shape", 24);
  str(s.center_shape, "center_shape", 24);
  num(s.filament_depth, "filament_depth");
  str(s.wax_color, "wax_color", 24);
  str(s.wax_color_hex, "wax_color_hex", 7);
  num(s.wax_height, "wax_height");
  num(s.wax_drips, "wax_drips");
  num(s.wax_pooling, "wax_pooling");
  num(s.wax_flecks, "wax_flecks");
  num(s.pour, "pour");
  strArr(s.license_text, "license_text", 2, 60);
  str(s.center_text, "center_text", 4);
  str(s.center_font, "center_font", 24);
  str(s.center_finish, "center_finish", 24);
  str(s.center_metal, "center_metal", 24);
  num(s.rotation, "rotation");
  str(s.substrate, "substrate", 24);
  strArr(s.center_faces, "center_faces", 6, 40);
  num(s.background_lattice, "background_lattice");
  return any ? out : null;
}
__name(publicSettingsOf, "publicSettingsOf");
function deriveAnchorBinding(kind, signerRole) {
  if (kind === "approve") return "principal";
  return signerRole === "seneca" ? "principal" : "attested-by-surface";
}
__name(deriveAnchorBinding, "deriveAnchorBinding");
function validateAnchorSubmission(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw anchorFieldError("body", "Anchor submission must be a JSON object.");
  }
  const surface = requireAnchorString(body, "surface", 64);
  const kind = requireAnchorString(body, "kind", 32);
  if (kind !== "approve" && kind !== "signature") {
    throw anchorFieldError("kind", "Anchor kind must be approve or signature.");
  }
  const clientRef = requireAnchorString(body, "client_ref", 200);
  const occurredAt = body.occurred_at;
  if (!Number.isInteger(occurredAt) || occurredAt <= 0) {
    throw anchorFieldError(
      "occurred_at",
      "occurred_at must be a positive integer (ms epoch)."
    );
  }
  const signer = body.signer;
  if (!signer || typeof signer !== "object" || Array.isArray(signer)) {
    throw anchorFieldError("signer", "A signer object is required.");
  }
  requireAnchorString(signer, "name", 200, "signer.name");
  const signerRole = requireAnchorString(signer, "role", 64, "signer.role");
  if (signer.email !== void 0 && signer.email !== null && typeof signer.email !== "string") {
    throw anchorFieldError("signer.email");
  }
  const facts = body.facts;
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) {
    throw anchorFieldError("facts", "A facts object is required.");
  }
  const subject = body.subject ?? null;
  if (kind === "signature") {
    if (signerRole !== "seneca" && signerRole !== "client" && !signerRole.startsWith("sub:")) {
      throw anchorFieldError(
        "signer.role",
        "Signature signer role must be seneca, client, or sub:<key>."
      );
    }
    if (!subject || typeof subject !== "object" || Array.isArray(subject)) {
      throw anchorFieldError("subject", "A subject object is required for signatures.");
    }
    requireAnchorString(subject, "job_slug", 200, "subject.job_slug");
    requireAnchorString(subject, "doc_id", 200, "subject.doc_id");
    requireAnchorString(subject, "doc_title", 400, "subject.doc_title");
    const digest = requireAnchorString(
      subject,
      "doc_digest_sha256",
      64,
      "subject.doc_digest_sha256"
    );
    if (!/^[a-f0-9]{64}$/.test(digest)) {
      throw anchorFieldError(
        "subject.doc_digest_sha256",
        "doc_digest_sha256 must be 64 lowercase hex characters."
      );
    }
    requireAnchorString(facts, "area_label", 200, "facts.area_label");
    const ceremony = requireAnchorString(facts, "ceremony", 32, "facts.ceremony");
    if (!ANCHOR_CEREMONIES.has(ceremony)) {
      throw anchorFieldError(
        "facts.ceremony",
        "ceremony must be owner-session, client-session, or sign-link."
      );
    }
  } else {
    requireAnchorString(facts, "txn_id", 200, "facts.txn_id");
    requireAnchorString(facts, "job_slug", 200, "facts.job_slug");
    requireAnchorString(facts, "part_key", 200, "facts.part_key");
    requireAnchorString(facts, "part_label", 400, "facts.part_label");
    if (!Number.isInteger(facts.amount_cents)) {
      throw anchorFieldError(
        "facts.amount_cents",
        "amount_cents must be an integer (signed, Plaid convention)."
      );
    }
    requireAnchorString(facts, "date_text", 32, "facts.date_text");
    requireAnchorString(facts, "name", 400, "facts.name");
    const account = facts.account;
    if (!account || typeof account !== "object" || Array.isArray(account)) {
      throw anchorFieldError("facts.account", "An account object is required for approvals.");
    }
    requireAnchorString(account, "institution", 200, "facts.account.institution");
    requireAnchorString(account, "account_id", 200, "facts.account.account_id");
    requireAnchorString(account, "mask", 32, "facts.account.mask");
    requireAnchorString(facts, "approved_by", 200, "facts.approved_by");
    if (subject !== null && (typeof subject !== "object" || Array.isArray(subject))) {
      throw anchorFieldError("subject", "subject must be an object when present.");
    }
  }
  return {
    surface,
    kind,
    clientRef,
    occurredAt,
    signer,
    subject,
    facts,
    binding: deriveAnchorBinding(kind, signerRole)
  };
}
__name(validateAnchorSubmission, "validateAnchorSubmission");
var AnchorLedgerObject = class extends DurableObject {
  static {
    __name(this, "AnchorLedgerObject");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS anchors (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        anchor_id TEXT UNIQUE NOT NULL,
        surface TEXT NOT NULL,
        kind TEXT NOT NULL,
        client_ref TEXT NOT NULL,
        binding TEXT NOT NULL,
        signer_json TEXT NOT NULL,
        subject_json TEXT,
        facts_json TEXT NOT NULL,
        canonical TEXT NOT NULL,
        prev_head TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        occurred_at INTEGER NOT NULL,
        issued_at INTEGER NOT NULL,
        UNIQUE(surface, kind, client_ref)
      );

      CREATE TABLE IF NOT EXISTS doc_heads (
        surface TEXT NOT NULL,
        doc_id TEXT NOT NULL,
        doc_hash TEXT NOT NULL,
        last_anchor_id TEXT NOT NULL,
        sig_count INTEGER NOT NULL,
        PRIMARY KEY (surface, doc_id)
      );
    `);
    for (const ddl of [
      "ALTER TABLE anchors ADD COLUMN alg TEXT",
      "ALTER TABLE anchors ADD COLUMN doc_hash TEXT",
      "ALTER TABLE anchors ADD COLUMN doc_seq INTEGER",
      "ALTER TABLE anchors ADD COLUMN figure_seed TEXT"
    ]) {
      try {
        this.sql.exec(ddl);
      } catch (ignored) {
      }
    }
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS anchor_credentials (
        credential_id TEXT PRIMARY KEY,
        surface TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        scopes_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        revoked_at INTEGER
      );
    `);
  }
  async authorize(token, scope) {
    if (!token) {
      throw new HttpError(
        401,
        "Anchor authorization required.",
        "anchor_authorization_required"
      );
    }
    const tokenHash = await sha256Hex(token);
    const row = this.sql.exec(
      `SELECT credential_id, surface, scopes_json
       FROM anchor_credentials
       WHERE token_hash = ? AND revoked_at IS NULL
       LIMIT 1`,
      tokenHash
    ).toArray()[0];
    if (!row) {
      throw new HttpError(
        403,
        "Anchor authorization denied.",
        "anchor_authorization_denied"
      );
    }
    if (!scopeSet(row).has(scope)) {
      throw new HttpError(
        403,
        "Anchor credential lacks the required scope.",
        "anchor_scope_denied"
      );
    }
    return row;
  }
  async issue(request) {
    const credential = await this.authorize(bearerToken(request), "anchors:issue");
    const body = await parseJsonRequest(request);
    const sub = validateAnchorSubmission(body);
    if (sub.surface !== credential.surface) {
      throw new HttpError(
        403,
        "Anchor surface does not match the credential.",
        "anchor_surface_mismatch"
      );
    }
    const headRow = this.sql.exec(
      `SELECT entry_hash, alg FROM anchors ORDER BY seq DESC LIMIT 1`
    ).toArray()[0];
    const chainAlg = headRow ? headRow.alg || "sha256" : "sha256";
    const canonical = stableStringify({
      surface: sub.surface,
      kind: sub.kind,
      client_ref: sub.clientRef,
      binding: sub.binding,
      signer: sub.signer,
      subject: sub.subject,
      facts: sub.facts,
      occurred_at: sub.occurredAt,
      alg: chainAlg
    });
    const existing = this.sql.exec(
      `SELECT canonical FROM anchors
       WHERE surface = ? AND kind = ? AND client_ref = ?
       LIMIT 1`,
      sub.surface,
      sub.kind,
      sub.clientRef
    ).toArray()[0];
    if (existing) {
      if (existing.canonical === canonical) {
        const record = await this.verifyByRef(sub.surface, sub.kind, sub.clientRef);
        return { status: 200, payload: { ...record, idempotent_replay: true } };
      }
      throw new HttpError(
        409,
        "client_ref is already anchored with different facts.",
        "anchor_client_ref_conflict"
      );
    }
    const prevHead = headRow ? headRow.entry_hash : "";
    const entryHash = await anchorDigestHex(chainAlg, `${prevHead}|${canonical}`);
    let docHash = null;
    let docSeq = null;
    if (sub.kind === "signature" && sub.facts.doc_chain !== void 0) {
      const chain = sub.facts.doc_chain;
      if (!chain || typeof chain !== "object" || Array.isArray(chain)) {
        throw anchorFieldError(
          "facts.doc_chain",
          "doc_chain must be an object carrying prev_doc_hash."
        );
      }
      const prevDocHash = chain.prev_doc_hash;
      if (typeof prevDocHash !== "string" || !/^[a-f0-9]{64}$/.test(prevDocHash)) {
        throw anchorFieldError(
          "facts.doc_chain.prev_doc_hash",
          "prev_doc_hash must be 64 lowercase hex characters."
        );
      }
      const docHead = this.sql.exec(
        `SELECT doc_hash, sig_count FROM doc_heads
         WHERE surface = ? AND doc_id = ? LIMIT 1`,
        sub.surface,
        sub.subject.doc_id
      ).toArray()[0];
      if (!docHead) {
        if (prevDocHash !== sub.subject.doc_digest_sha256) {
          throw new HttpError(
            409,
            "prev_doc_hash does not equal the document checksum (genesis).",
            "anchor_doc_chain_genesis_mismatch"
          );
        }
        docSeq = 1;
      } else {
        if (prevDocHash !== docHead.doc_hash) {
          throw new HttpError(
            409,
            "prev_doc_hash does not match the document's current running hash.",
            "anchor_doc_chain_conflict"
          );
        }
        docSeq = docHead.sig_count + 1;
      }
      docHash = await sha256Hex(`${prevDocHash}|${entryHash}`);
    }
    const issuedAt = Date.now();
    this.sql.exec(
      `INSERT INTO anchors(
         anchor_id, surface, kind, client_ref, binding, signer_json,
         subject_json, facts_json, canonical, prev_head, entry_hash,
         occurred_at, issued_at, alg, doc_hash, doc_seq, figure_seed
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      entryHash,
      sub.surface,
      sub.kind,
      sub.clientRef,
      sub.binding,
      stableStringify(sub.signer),
      sub.subject ? stableStringify(sub.subject) : null,
      stableStringify(sub.facts),
      canonical,
      prevHead,
      entryHash,
      sub.occurredAt,
      issuedAt,
      chainAlg,
      docHash,
      docSeq,
      null
    );
    if (docHash !== null) {
      this.sql.exec(
        `INSERT INTO doc_heads(surface, doc_id, doc_hash, last_anchor_id, sig_count)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(surface, doc_id) DO UPDATE SET
           doc_hash = excluded.doc_hash,
           last_anchor_id = excluded.last_anchor_id,
           sig_count = excluded.sig_count`,
        sub.surface,
        sub.subject.doc_id,
        docHash,
        entryHash,
        docSeq
      );
    }
    return {
      status: 201,
      payload: {
        anchor_id: entryHash,
        entry_hash: entryHash,
        prev_head: prevHead === "" ? null : prevHead,
        issued_at: issuedAt,
        binding: sub.binding,
        alg: chainAlg,
        ...docHash !== null ? { doc_hash: docHash, doc_seq: docSeq } : {},
        idempotent_replay: false
      }
    };
  }
  async verifyByRef(surface, kind, clientRef) {
    const row = this.sql.exec(
      `SELECT * FROM anchors
       WHERE surface = ? AND kind = ? AND client_ref = ?
       LIMIT 1`,
      surface,
      kind,
      clientRef
    ).toArray()[0];
    if (!row) {
      throw new HttpError(404, "Anchor was not found.", "anchor_not_found");
    }
    return this.recordWithVerdict(row);
  }
  async recordWithVerdict(row) {
    const recomputed = await anchorDigestHex(
      row.alg || "sha256",
      `${row.prev_head}|${row.canonical}`
    );
    const hashOk = recomputed === row.entry_hash && row.anchor_id === row.entry_hash;
    const chain = this.sql.exec(
      `SELECT prev_head, entry_hash FROM anchors ORDER BY seq ASC`
    ).toArray();
    let linkageOk = chain.length > 0 && chain[0].prev_head === "";
    let head = "";
    if (linkageOk) {
      for (const link of chain) {
        if (link.prev_head !== head) {
          linkageOk = false;
          break;
        }
        head = link.entry_hash;
      }
    }
    const headAlgRow = this.sql.exec(
      `SELECT alg FROM anchors ORDER BY seq DESC LIMIT 1`
    ).toArray()[0];
    return {
      anchor_id: row.anchor_id,
      seq: row.seq,
      entry_hash: row.entry_hash,
      prev_head: row.prev_head === "" ? null : row.prev_head,
      surface: row.surface,
      kind: row.kind,
      client_ref: row.client_ref,
      binding: row.binding,
      signer: JSON.parse(row.signer_json),
      subject: row.subject_json ? JSON.parse(row.subject_json) : null,
      facts: JSON.parse(row.facts_json),
      occurred_at: row.occurred_at,
      issued_at: row.issued_at,
      alg: row.alg || "sha256",
      doc_hash: row.doc_hash || null,
      doc_seq: row.doc_seq || null,
      figure_seed: figureSeedOf(row),
      verdict: {
        hash_recompute_ok: hashOk,
        linkage_ok: linkageOk,
        head,
        chain_alg: headAlgRow ? headAlgRow.alg || "sha256" : "sha256"
      }
    };
  }
  async verify(anchorId, credential) {
    const row = this.sql.exec(
      `SELECT * FROM anchors WHERE anchor_id = ? LIMIT 1`,
      anchorId
    ).toArray()[0];
    if (!row || credential && row.surface !== credential.surface) {
      throw new HttpError(404, "Anchor was not found.", "anchor_not_found");
    }
    const record = await this.recordWithVerdict(row);
    if (credential) return record;
    const subject = record.subject;
    return {
      anchor_id: record.anchor_id,
      kind: record.kind,
      surface: record.surface,
      binding: record.binding,
      signer: { name: record.signer.name, role: record.signer.role },
      subject: record.kind === "signature" && subject ? {
        job_slug: subject.job_slug,
        doc_id: subject.doc_id,
        doc_title: subject.doc_title
      } : null,
      seq: record.seq,
      area_label: record.kind === "signature" && record.facts ? record.facts.area_label || null : null,
      // ONE PROJECTION OF RECORD (v0.45 cure, Dec 8, 2026): the
      // single-record public settings are publicSettingsOf — the
      // same projection the doc-chain route uses. (v0.43 extended
      // publicSettingsOf with border_* + paper + the v2 family but
      // left this inline copy behind at the v0.40 subset; the split
      // is closed by calling the one function.)
      settings: record.kind === "signature" && record.facts ? publicSettingsOf(record.facts) : null,
      // FIELD-TEXT BINDING (Dec 9, 2026): the record's public form
      // carries its text chain so the verify door can check a
      // presented copy's words against the signed text. Hashes
      // only — the words themselves never travel.
      text_chain: record.kind === "signature" && record.facts && typeof record.facts.text_chain === "string" ? record.facts.text_chain : null,
      text_page_hashes: record.kind === "signature" && record.facts && Array.isArray(record.facts.text_page_hashes) ? record.facts.text_page_hashes : null,
      text_empty_pages: record.kind === "signature" && record.facts && Array.isArray(record.facts.text_empty_pages) ? record.facts.text_empty_pages : null,
      // FILED DIGEST (Dec 9, 2026): creation-build strikes carry
      // the document's filed sha256 at facts.digest; the public
      // form surfaces it so the desk's seal-return bind can pin
      // the record to the document it was offered on.
      digest: record.kind === "signature" && record.facts && typeof record.facts.digest === "string" ? record.facts.digest : null,
      occurred_at: record.occurred_at,
      issued_at: record.issued_at,
      alg: record.alg,
      doc_hash: record.doc_hash,
      doc_seq: record.doc_seq,
      // THE HUMAN DOOR (Dec 8, 2026): the record's public form
      // carries its own human handle, so any surface (the desk's
      // document stamp first) reads the short address from the
      // record instead of presenting the hex. Derived from the
      // record itself: doc_hash when chained, else the anchor_id
      // — the same rule the verify page prints.
      seal_code: (function() {
        var h = record.doc_hash || record.anchor_id;
        if (!h) return null;
        var c = h.slice(0, 10).toUpperCase();
        return c.slice(0, 5) + " \xB7 " + c.slice(5);
      })(),
      verify_address: (function() {
        var h = record.doc_hash || record.anchor_id;
        if (!h) return null;
        var c = h.slice(0, 10).toUpperCase();
        return "api.genny.site/verify/" + c.slice(0, 5) + "-" + c.slice(5);
      })(),
      figure_seed: record.figure_seed || null,
      verdict: record.verdict
    };
  }
  async checkpoint(body) {
    const newAlg = body && body.new_alg;
    if (!newAlg || !ANCHOR_ALGS[newAlg]) {
      throw new HttpError(
        400,
        "new_alg must be one of sha256, sha384, sha512.",
        "anchor_checkpoint_alg"
      );
    }
    const headRow = this.sql.exec(
      `SELECT entry_hash, alg FROM anchors ORDER BY seq DESC LIMIT 1`
    ).toArray()[0];
    const priorHead = headRow ? headRow.entry_hash : "";
    const priorAlg = headRow ? headRow.alg || "sha256" : "sha256";
    if (newAlg === priorAlg) {
      throw new HttpError(
        400,
        "The chain already runs under that algorithm.",
        "anchor_checkpoint_noop"
      );
    }
    const clientRef = `checkpoint:${priorHead.slice(0, 16)}:${newAlg}`;
    const existing = this.sql.exec(
      `SELECT * FROM anchors WHERE surface = ? AND kind = ? AND client_ref = ? LIMIT 1`,
      "genny-core",
      "checkpoint",
      clientRef
    ).toArray()[0];
    if (existing) {
      const record = await this.recordWithVerdict(existing);
      return { ...record, idempotent_replay: true };
    }
    const facts = {
      prior_head: priorHead === "" ? null : priorHead,
      prior_alg: priorAlg,
      new_alg: newAlg,
      reason: body && typeof body.reason === "string" ? body.reason.slice(0, 200) : null
    };
    const signer = { name: "GENNY Core", role: "system" };
    const occurredAt = Date.now();
    const canonical = stableStringify({
      surface: "genny-core",
      kind: "checkpoint",
      client_ref: clientRef,
      binding: "principal",
      signer,
      subject: null,
      facts,
      occurred_at: occurredAt,
      alg: newAlg
    });
    const entryHash = await anchorDigestHex(newAlg, `${priorHead}|${canonical}`);
    this.sql.exec(
      `INSERT INTO anchors(
         anchor_id, surface, kind, client_ref, binding, signer_json,
         subject_json, facts_json, canonical, prev_head, entry_hash,
         occurred_at, issued_at, alg, doc_hash, doc_seq
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
      entryHash,
      "genny-core",
      "checkpoint",
      clientRef,
      "principal",
      stableStringify(signer),
      null,
      stableStringify(facts),
      canonical,
      priorHead,
      entryHash,
      occurredAt,
      occurredAt,
      newAlg
    );
    return {
      anchor_id: entryHash,
      entry_hash: entryHash,
      prev_head: priorHead === "" ? null : priorHead,
      issued_at: occurredAt,
      alg: newAlg,
      prior_alg: priorAlg,
      idempotent_replay: false
    };
  }
  docChain(surface, docId) {
    const rows = this.sql.exec(
      `SELECT * FROM anchors
       WHERE surface = ? AND doc_hash IS NOT NULL
       ORDER BY doc_seq ASC`,
      surface
    ).toArray();
    const signatures = rows.filter((row) => {
      if (!row.subject_json) return false;
      try {
        return JSON.parse(row.subject_json).doc_id === docId;
      } catch (ignored) {
        return false;
      }
    }).map((row) => ({
      anchor_id: row.anchor_id,
      doc_hash: row.doc_hash,
      doc_seq: row.doc_seq,
      figure_seed: figureSeedOf(row),
      signer: JSON.parse(row.signer_json),
      occurred_at: row.occurred_at,
      issued_at: row.issued_at
    }));
    return { surface, doc_id: docId, signatures };
  }
  docChainPublic(surface, docId) {
    const rows = this.sql.exec(
      `SELECT * FROM anchors
       WHERE surface = ? AND doc_hash IS NOT NULL
       ORDER BY doc_seq ASC`,
      surface
    ).toArray();
    const matched = [];
    for (const row of rows) {
      if (!row.subject_json) continue;
      let subject = null;
      try {
        subject = JSON.parse(row.subject_json);
      } catch (ignored) {
      }
      if (!subject || subject.doc_id !== docId) continue;
      let areaLabel = null;
      let facts = null;
      try {
        facts = JSON.parse(row.facts_json);
        areaLabel = facts.area_label || null;
      } catch (ignored) {
      }
      matched.push({ row, subject, areaLabel, facts });
    }
    if (!matched.length) return null;
    return {
      surface,
      doc_id: docId,
      doc_title: matched[0].subject.doc_title || null,
      doc_digest_sha256: matched[0].subject.doc_digest_sha256 || null,
      signatures: matched.map(({ row, areaLabel, facts }) => ({
        anchor_id: row.anchor_id,
        seq: row.seq,
        doc_seq: row.doc_seq,
        doc_hash: row.doc_hash,
        figure_seed: figureSeedOf(row),
        settings: publicSettingsOf(facts),
        signer: JSON.parse(row.signer_json),
        area_label: areaLabel,
        occurred_at: row.occurred_at,
        issued_at: row.issued_at
      }))
    };
  }
  exportSince(afterSeq, limit) {
    const rows = this.sql.exec(
      `SELECT * FROM anchors WHERE seq > ? ORDER BY seq ASC LIMIT ?`,
      afterSeq,
      limit
    ).toArray();
    const headRow = this.sql.exec(`SELECT entry_hash, seq FROM anchors ORDER BY seq DESC LIMIT 1`).toArray()[0];
    const countRow = this.sql.exec(`SELECT COUNT(*) AS n FROM anchors`).toArray()[0];
    return {
      entries: rows.map((row) => ({
        seq: row.seq,
        anchor_id: row.anchor_id,
        surface: row.surface,
        kind: row.kind,
        client_ref: row.client_ref,
        binding: row.binding,
        signer: JSON.parse(row.signer_json),
        subject: row.subject_json ? JSON.parse(row.subject_json) : null,
        facts: JSON.parse(row.facts_json),
        canonical: row.canonical,
        prev_head: row.prev_head,
        entry_hash: row.entry_hash,
        occurred_at: row.occurred_at,
        issued_at: row.issued_at,
        alg: row.alg || "sha256",
        doc_hash: row.doc_hash || null,
        doc_seq: row.doc_seq || null
      })),
      head: headRow ? headRow.entry_hash : null,
      last_seq: headRow ? headRow.seq : 0,
      count: countRow ? countRow.n : 0
    };
  }
  registerCredential(body) {
    const surface = requireAnchorString(body, "surface", 64);
    const tokenHash = requireAnchorString(body, "token_hash", 64);
    if (!/^[a-f0-9]{64}$/.test(tokenHash)) {
      throw anchorFieldError(
        "token_hash",
        "token_hash must be a SHA-256 hex digest."
      );
    }
    const scopes = body?.scopes;
    if (!Array.isArray(scopes) || scopes.length === 0 || scopes.some((scope) => !ANCHOR_SCOPES.has(scope))) {
      throw anchorFieldError(
        "scopes",
        "scopes must be a non-empty subset of anchors:issue, anchors:verify."
      );
    }
    const uniqueScopes = [...new Set(scopes)];
    const credentialId = crypto.randomUUID();
    this.sql.exec(
      `INSERT INTO anchor_credentials(
         credential_id, surface, token_hash, scopes_json, created_at, revoked_at
       ) VALUES (?, ?, ?, ?, ?, NULL)`,
      credentialId,
      surface,
      tokenHash,
      JSON.stringify(uniqueScopes),
      Date.now()
    );
    return { credential_id: credentialId, surface, scopes: uniqueScopes };
  }
  revokeCredential(body) {
    const credentialId = requireAnchorString(body, "credential_id", 64);
    const row = this.sql.exec(
      `SELECT credential_id, revoked_at FROM anchor_credentials
       WHERE credential_id = ? LIMIT 1`,
      credentialId
    ).toArray()[0];
    if (!row) {
      throw new HttpError(
        404,
        "Anchor credential was not found.",
        "anchor_credential_not_found"
      );
    }
    if (row.revoked_at) {
      return { revoked: true, idempotent_replay: true, credential_id: credentialId };
    }
    this.sql.exec(
      `UPDATE anchor_credentials SET revoked_at = ? WHERE credential_id = ?`,
      Date.now(),
      credentialId
    );
    return { revoked: true, idempotent_replay: false, credential_id: credentialId };
  }
  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/issue" && request.method === "POST") {
        const result = await this.issue(request);
        return jsonResponse(result.payload, result.status);
      }
      const resolveMatch = url.pathname.match(/^\/resolve-code\/([a-f0-9]{10})$/);
      if (resolveMatch && request.method === "GET") {
        const code = resolveMatch[1];
        const rows = this.sql.exec(
          `SELECT anchor_id, doc_hash FROM anchors WHERE kind = 'signature' AND (substr(doc_hash, 1, 10) = ? OR substr(anchor_id, 1, 10) = ?) ORDER BY seq DESC LIMIT 8`,
          code,
          code
        ).toArray();
        if (!rows.length) {
          throw new HttpError(404, "No record under this code.", "code_not_found");
        }
        const byDoc = rows.find((r) => r.doc_hash && r.doc_hash.slice(0, 10) === code);
        const pick = byDoc || rows[0];
        return jsonResponse({ anchor_id: pick.anchor_id, code });
      }
      const resolveDigestMatch = url.pathname.match(/^\/resolve-digest\/([a-f0-9]{64})$/);
      if (resolveDigestMatch && request.method === "GET") {
        const digest = resolveDigestMatch[1];
        const rows = this.sql.exec(
          `SELECT anchor_id, doc_hash, subject_json, surface FROM anchors WHERE kind = 'signature' ORDER BY seq DESC`
        ).toArray();
        for (const row of rows) {
          if (!row.subject_json) continue;
          let subject = null;
          try {
            subject = JSON.parse(row.subject_json);
          } catch (ignored) {
          }
          if (subject && subject.doc_digest_sha256 === digest) {
            let headAnchor = row.anchor_id;
            let headHash = row.doc_hash || null;
            if (subject.doc_id) {
              const chain = this.docChainPublic(row.surface, subject.doc_id);
              if (chain && chain.signatures && chain.signatures.length) {
                const last = chain.signatures[chain.signatures.length - 1];
                headAnchor = last.anchor_id;
                headHash = last.doc_hash || headHash;
              }
            }
            return jsonResponse({ anchor_id: headAnchor, doc_hash: headHash });
          }
        }
        throw new HttpError(404, "No record for this document.", "digest_not_found");
      }
      const publicMatch = url.pathname.match(/^\/anchors\/([a-f0-9]{64,128})\/public$/);
      if (publicMatch && request.method === "GET") {
        return jsonResponse(await this.verify(publicMatch[1], null));
      }
      const anchorMatch = url.pathname.match(/^\/anchors\/([a-f0-9]{64,128})$/);
      if (anchorMatch && request.method === "GET") {
        const credential = await this.authorize(
          bearerToken(request),
          "anchors:verify"
        );
        return jsonResponse(await this.verify(anchorMatch[1], credential));
      }
      if (url.pathname === "/checkpoint" && request.method === "POST") {
        const result = await this.checkpoint(await parseJsonRequest(request));
        return jsonResponse(result, result.idempotent_replay ? 200 : 201);
      }
      const publicDocMatch = url.pathname.match(
        /^\/doc\/([^/]+)\/(.+)\/public$/
      );
      if (publicDocMatch && request.method === "GET") {
        const result = this.docChainPublic(
          decodeURIComponent(publicDocMatch[1]),
          decodeURIComponent(publicDocMatch[2])
        );
        if (!result) {
          throw new HttpError(404, "Anchor was not found.", "anchor_not_found");
        }
        return jsonResponse(result);
      }
      const docMatch = url.pathname.match(/^\/doc\/([^/]+)\/(.+)$/);
      if (docMatch && request.method === "GET") {
        const credential = await this.authorize(
          bearerToken(request),
          "anchors:verify"
        );
        const surface = decodeURIComponent(docMatch[1]);
        if (surface !== credential.surface) {
          throw new HttpError(404, "Anchor was not found.", "anchor_not_found");
        }
        return jsonResponse(
          this.docChain(surface, decodeURIComponent(docMatch[2]))
        );
      }
      if (url.pathname === "/export" && request.method === "GET") {
        const afterSeq = Number(url.searchParams.get("after_seq") || 0) || 0;
        const limitRaw = Number(url.searchParams.get("limit") || 500) || 500;
        const limit = Math.min(Math.max(limitRaw, 1), 1e3);
        return jsonResponse(this.exportSince(afterSeq, limit));
      }
      if (url.pathname === "/credentials" && request.method === "POST") {
        return jsonResponse(
          this.registerCredential(await parseJsonRequest(request)),
          201
        );
      }
      if (url.pathname === "/credentials/revoke" && request.method === "POST") {
        return jsonResponse(
          this.revokeCredential(await parseJsonRequest(request))
        );
      }
      return jsonResponse({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse(
          { error: error.code, message: error.message },
          error.status
        );
      }
      console.error("AnchorLedgerObject error", error);
      return jsonResponse(
        { error: "internal_error", message: "GENNY anchor ledger encountered an error." },
        500
      );
    }
  }
};
var IdentityObject = class extends DurableObject {
  static {
    __name(this, "IdentityObject");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.aesKeyPromise = null;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS documents (
        doc_type TEXT PRIMARY KEY,
        payload_iv TEXT NOT NULL,
        payload_ciphertext TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS devices (
        device_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_seen_at TEXT,
        revoked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        occurred_at TEXT NOT NULL,
        ingested_at TEXT NOT NULL,
        device_id TEXT NOT NULL,
        session_id TEXT,
        event_type TEXT NOT NULL,
        source TEXT NOT NULL,
        payload_iv TEXT NOT NULL,
        payload_ciphertext TEXT NOT NULL,
        payload_bytes INTEGER NOT NULL,
        content_hash TEXT NOT NULL,
        previous_hash TEXT,
        canonical_hash TEXT NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS events_occurred_at_idx ON events(occurred_at);
      CREATE INDEX IF NOT EXISTS events_device_id_idx ON events(device_id);
      CREATE INDEX IF NOT EXISTS events_type_idx ON events(event_type);

      CREATE TABLE IF NOT EXISTS relationships (
        relationship_id TEXT PRIMARY KEY,
        human_principal_id TEXT NOT NULL,
        client_principal_id TEXT NOT NULL,
        resource_ref TEXT,
        consent_ref TEXT,
        establish_operation_id TEXT NOT NULL UNIQUE,
        state TEXT NOT NULL CHECK (state IN ('active', 'ended')),
        established_at TEXT NOT NULL,
        ended_at TEXT,
        end_operation_id TEXT UNIQUE
      );

      CREATE INDEX IF NOT EXISTS relationships_human_idx
        ON relationships(human_principal_id);
      CREATE INDEX IF NOT EXISTS relationships_state_idx
        ON relationships(state);

      CREATE TABLE IF NOT EXISTS relationship_turns (
        turn_id TEXT PRIMARY KEY,
        relationship_id TEXT NOT NULL,
        operation_id TEXT NOT NULL UNIQUE,
        habitat_session_id TEXT NOT NULL,
        request_iv TEXT NOT NULL,
        request_ciphertext TEXT NOT NULL,
        response_iv TEXT,
        response_ciphertext TEXT,
        state TEXT NOT NULL CHECK (state IN ('pending', 'completed')),
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE INDEX IF NOT EXISTS relationship_turns_relationship_idx
        ON relationship_turns(relationship_id, created_at);
    `);
  }
  async aesKey() {
    if (!this.aesKeyPromise) {
      if (!this.env.GENNY_DATA_KEY) {
        throw new HttpError(500, "GENNY data key is not configured.", "data_key_missing");
      }
      const raw = base64UrlToBytes(this.env.GENNY_DATA_KEY);
      if (raw.length !== 32) {
        throw new HttpError(500, "GENNY data key must decode to 32 bytes.", "data_key_invalid");
      }
      this.aesKeyPromise = crypto.subtle.importKey(
        "raw",
        raw,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
      );
    }
    return this.aesKeyPromise;
  }
  async encryptValue(value) {
    const plaintext = new TextEncoder().encode(JSON.stringify(value));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.aesKey(), plaintext)
    );
    return {
      iv: bytesToBase64Url(iv),
      ciphertext: bytesToBase64Url(ciphertext),
      bytes: plaintext.byteLength
    };
  }
  async decryptValue(ivValue, ciphertextValue) {
    const iv = base64UrlToBytes(ivValue);
    const ciphertext = base64UrlToBytes(ciphertextValue);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await this.aesKey(),
      ciphertext
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  }
  setMeta(key, value) {
    const timestamp = nowIso();
    this.sql.exec(
      `INSERT INTO meta(key, value, updated_at)
       VALUES(?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      String(value),
      timestamp
    );
  }
  getMeta(key, fallback = null) {
    const rows = this.sql.exec("SELECT value FROM meta WHERE key = ? LIMIT 1", key).toArray();
    return rows.length ? rows[0].value : fallback;
  }
  async storeDocument(docType, value) {
    const encrypted = await this.encryptValue(value);
    const contentHash = await sha256Hex(stableStringify(value));
    const timestamp = nowIso();
    this.sql.exec(
      `INSERT INTO documents(doc_type, payload_iv, payload_ciphertext, content_hash, updated_at)
       VALUES(?, ?, ?, ?, ?)
       ON CONFLICT(doc_type) DO UPDATE SET
         payload_iv = excluded.payload_iv,
         payload_ciphertext = excluded.payload_ciphertext,
         content_hash = excluded.content_hash,
         updated_at = excluded.updated_at`,
      docType,
      encrypted.iv,
      encrypted.ciphertext,
      contentHash,
      timestamp
    );
    return contentHash;
  }
  async readDocument(docType) {
    const rows = this.sql.exec(
      "SELECT payload_iv, payload_ciphertext, content_hash, updated_at FROM documents WHERE doc_type = ? LIMIT 1",
      docType
    ).toArray();
    if (!rows.length) return null;
    const row = rows[0];
    return {
      value: await this.decryptValue(row.payload_iv, row.payload_ciphertext),
      content_hash: row.content_hash,
      updated_at: row.updated_at
    };
  }
  async registerDevice(body) {
    const deviceId = validateDeviceId(body.device_id);
    const name = String(body.name || deviceId).slice(0, 180);
    const token = String(body.token || "");
    if (token.length < 32) {
      throw new HttpError(400, "Device token is too short.", "device_token_too_short");
    }
    const scopes = Array.isArray(body.scopes) && body.scopes.length ? body.scopes : DEFAULT_SCOPES;
    const normalizedScopes = [...new Set(scopes.map((scope) => String(scope)))].sort();
    const tokenHash = await sha256Hex(token);
    const timestamp = nowIso();
    this.sql.exec(
      `INSERT INTO devices(device_id, name, token_hash, scopes_json, created_at, last_seen_at, revoked_at)
       VALUES(?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(device_id) DO UPDATE SET
         name = excluded.name,
         token_hash = excluded.token_hash,
         scopes_json = excluded.scopes_json,
         last_seen_at = excluded.last_seen_at,
         revoked_at = NULL`,
      deviceId,
      name,
      tokenHash,
      JSON.stringify(normalizedScopes),
      timestamp,
      timestamp
    );
    return {
      device_id: deviceId,
      name,
      scopes: normalizedScopes,
      registered_at: timestamp
    };
  }
  async authenticateDevice(request, requiredScopes = []) {
    const deviceId = validateDeviceId(request.headers.get("X-GENNY-Device-ID") || "");
    const token = bearerToken(request);
    if (!token) {
      throw new HttpError(401, "Device authorization required.", "device_authorization_required");
    }
    const tokenHash = await sha256Hex(token);
    const rows = this.sql.exec(
      `SELECT device_id, name, scopes_json, created_at, last_seen_at, revoked_at
       FROM devices WHERE device_id = ? AND token_hash = ? LIMIT 1`,
      deviceId,
      tokenHash
    ).toArray();
    if (!rows.length || rows[0].revoked_at) {
      throw new HttpError(403, "Device authorization denied.", "device_authorization_denied");
    }
    const row = rows[0];
    const scopes = scopeSet(row);
    for (const required of requiredScopes) {
      if (!scopes.has(required)) {
        throw new HttpError(403, `Missing device scope: ${required}`, "device_scope_denied");
      }
    }
    this.sql.exec("UPDATE devices SET last_seen_at = ? WHERE device_id = ?", nowIso(), deviceId);
    return {
      device_id: deviceId,
      name: row.name,
      scopes: [...scopes]
    };
  }
  async bootstrap(request, body) {
    if (!body || typeof body !== "object") {
      throw new HttpError(400, "Bootstrap payload is required.", "bootstrap_payload_required");
    }
    const boundIdentityId = validateIdentityId(
      request.headers.get("X-GENNY-Identity-ID") || ""
    );
    const requestedIdentityId = body.identity_id === void 0 ? boundIdentityId : validateIdentityId(body.identity_id);
    if (requestedIdentityId !== boundIdentityId) {
      throw new HttpError(
        409,
        "Bootstrap identity does not match the path-bound identity.",
        "identity_binding_mismatch"
      );
    }
    const existingIdentityId = this.getMeta("identity_id");
    if (existingIdentityId && existingIdentityId !== boundIdentityId) {
      throw new HttpError(
        409,
        "Identity object is already bound to another identity.",
        "identity_already_bound"
      );
    }
    const identityId = boundIdentityId;
    let publicProfile = null;
    if (body.public_profile !== void 0) {
      const profile = body.public_profile;
      if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
        throw new HttpError(
          400,
          "Public profile must be an object.",
          "invalid_public_profile"
        );
      }
      const displayName = String(profile.display_name || "").trim();
      const profileSummary = String(profile.profile_summary || "").trim();
      if (!displayName || displayName.length > 120) {
        throw new HttpError(
          400,
          "Public profile display name is required.",
          "invalid_public_profile_display_name"
        );
      }
      if (!profileSummary || profileSummary.length > 1e3) {
        throw new HttpError(
          400,
          "Public profile summary is required.",
          "invalid_public_profile_summary"
        );
      }
      publicProfile = {
        display_name: displayName,
        profile_summary: profileSummary,
        synthetic: true,
        ...typeof profile.avatar_url === "string" && profile.avatar_url.trim() ? { avatar_url: profile.avatar_url.trim().slice(0, 2048) } : {},
        ...typeof profile.current_identity_state === "string" && profile.current_identity_state.trim() ? {
          current_identity_state: profile.current_identity_state.trim().slice(0, 160)
        } : {}
      };
    }
    const device = await this.registerDevice(body.device || {});
    const hashes = {};
    if (body.identity !== void 0) hashes.identity = await this.storeDocument("identity", body.identity);
    if (body.spine !== void 0) hashes.spine = await this.storeDocument("spine", body.spine);
    if (body.checkpoint !== void 0) hashes.checkpoint = await this.storeDocument("checkpoint", body.checkpoint);
    if (body.canon !== void 0) hashes.canon = await this.storeDocument("canon", body.canon);
    if (publicProfile) {
      hashes.public_profile = await this.storeDocument(
        "public_profile",
        publicProfile
      );
    }
    if (!this.getMeta("created_at")) this.setMeta("created_at", nowIso());
    this.setMeta("identity_id", identityId);
    this.setMeta("network_version", NETWORK_VERSION);
    this.setMeta("updated_at", nowIso());
    return {
      status: "ok",
      identity_id: identityId,
      network_version: NETWORK_VERSION,
      device,
      document_hashes: hashes,
      sequence: this.currentSequence()
    };
  }
  currentSequence() {
    const rows = this.sql.exec("SELECT COALESCE(MAX(seq), 0) AS sequence FROM events").toArray();
    return Number(rows[0]?.sequence || 0);
  }
  eventCount() {
    const rows = this.sql.exec("SELECT COUNT(*) AS count FROM events").toArray();
    return Number(rows[0]?.count || 0);
  }
  deviceCount() {
    const rows = this.sql.exec("SELECT COUNT(*) AS count FROM devices WHERE revoked_at IS NULL").toArray();
    return Number(rows[0]?.count || 0);
  }
  async prepareEvent(rawEvent, authenticatedDeviceId) {
    if (!rawEvent || typeof rawEvent !== "object") {
      throw new HttpError(400, "Each event must be an object.", "invalid_event");
    }
    const eventId = validateEventId(String(rawEvent.event_id || ""));
    const occurredAt = String(rawEvent.occurred_at || nowIso());
    const sessionId = rawEvent.session_id == null ? null : String(rawEvent.session_id).slice(0, 180);
    const eventType = String(rawEvent.event_type || "observation").slice(0, 96);
    const source = String(rawEvent.source || "genny_network").slice(0, 160);
    const payload = rawEvent.payload ?? {};
    const serializedPayload = JSON.stringify(payload);
    const payloadBytes = new TextEncoder().encode(serializedPayload).byteLength;
    if (payloadBytes > MAX_EVENT_BYTES) {
      throw new HttpError(413, `Event ${eventId} exceeds the payload limit.`, "event_payload_too_large");
    }
    const contentMaterial = {
      event_id: eventId,
      occurred_at: occurredAt,
      device_id: authenticatedDeviceId,
      session_id: sessionId,
      event_type: eventType,
      source,
      payload
    };
    const contentHash = await sha256Hex(stableStringify(contentMaterial));
    const canonicalHash = await sha256Hex(`${eventId}|${contentHash}`);
    const encrypted = await this.encryptValue(payload);
    return {
      event_id: eventId,
      occurred_at: occurredAt,
      device_id: authenticatedDeviceId,
      session_id: sessionId,
      event_type: eventType,
      source,
      payload_iv: encrypted.iv,
      payload_ciphertext: encrypted.ciphertext,
      payload_bytes: payloadBytes,
      content_hash: contentHash,
      canonical_hash: canonicalHash
    };
  }
  insertPreparedEvents(preparedEvents) {
    const accepted = [];
    const duplicates = [];
    let previousHash = this.sql.exec(
      "SELECT canonical_hash FROM events ORDER BY seq DESC LIMIT 1"
    ).toArray()[0]?.canonical_hash || null;
    for (const event of preparedEvents) {
      const duplicate = this.sql.exec(
        "SELECT seq, canonical_hash FROM events WHERE event_id = ? LIMIT 1",
        event.event_id
      ).toArray();
      if (duplicate.length) {
        duplicates.push({
          event_id: event.event_id,
          sequence: Number(duplicate[0].seq),
          canonical_hash: duplicate[0].canonical_hash
        });
        continue;
      }
      const ingestedAt = nowIso();
      this.sql.exec(
        `INSERT INTO events(
           event_id, occurred_at, ingested_at, device_id, session_id,
           event_type, source, payload_iv, payload_ciphertext, payload_bytes,
           content_hash, previous_hash, canonical_hash, schema_version
         ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        event.event_id,
        event.occurred_at,
        ingestedAt,
        event.device_id,
        event.session_id,
        event.event_type,
        event.source,
        event.payload_iv,
        event.payload_ciphertext,
        event.payload_bytes,
        event.content_hash,
        previousHash,
        event.canonical_hash
      );
      const sequence = Number(
        this.sql.exec("SELECT last_insert_rowid() AS sequence").toArray()[0]?.sequence || 0
      );
      accepted.push({
        event_id: event.event_id,
        sequence,
        canonical_hash: event.canonical_hash
      });
      previousHash = event.canonical_hash;
    }
    this.setMeta("updated_at", nowIso());
    return { accepted, duplicates };
  }
  async decodeEventRow(row) {
    return {
      sequence: Number(row.seq),
      event_id: row.event_id,
      occurred_at: row.occurred_at,
      ingested_at: row.ingested_at,
      device_id: row.device_id,
      session_id: row.session_id,
      event_type: row.event_type,
      source: row.source,
      payload: await this.decryptValue(row.payload_iv, row.payload_ciphertext),
      content_hash: row.content_hash,
      previous_hash: row.previous_hash,
      canonical_hash: row.canonical_hash,
      schema_version: Number(row.schema_version)
    };
  }
  async pullEvents(afterSequence, limit) {
    const rows = this.sql.exec(
      `SELECT seq, event_id, occurred_at, ingested_at, device_id, session_id,
              event_type, source, payload_iv, payload_ciphertext, content_hash,
              previous_hash, canonical_hash, schema_version
       FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?`,
      afterSequence,
      limit
    ).toArray();
    const events = [];
    for (const row of rows) events.push(await this.decodeEventRow(row));
    const currentSequence = this.currentSequence();
    const nextCursor = events.length ? events[events.length - 1].sequence : afterSequence;
    return {
      events,
      next_cursor: nextCursor,
      current_sequence: currentSequence,
      has_more: nextCursor < currentSequence
    };
  }
  async sync(request, body) {
    const device = await this.authenticateDevice(request, ["memory:read", "memory:append"]);
    const requestedDeviceId = validateDeviceId(body.device_id || device.device_id);
    if (requestedDeviceId !== device.device_id) {
      throw new HttpError(403, "Device identifier does not match the credential.", "device_mismatch");
    }
    const incomingEvents = Array.isArray(body.events) ? body.events : [];
    if (incomingEvents.length > MAX_BATCH_EVENTS) {
      throw new HttpError(413, `A sync batch may contain at most ${MAX_BATCH_EVENTS} events.`, "batch_too_large");
    }
    const prepared = [];
    for (const event of incomingEvents) {
      prepared.push(await this.prepareEvent(event, device.device_id));
    }
    const writeResult = this.insertPreparedEvents(prepared);
    const cursor = clampInteger(body.cursor, 0, Number.MAX_SAFE_INTEGER, 0);
    const limit = clampInteger(body.limit, 1, MAX_PULL_LIMIT, DEFAULT_PULL_LIMIT);
    const pull = await this.pullEvents(cursor, limit);
    return {
      status: "ok",
      identity_id: this.getMeta("identity_id", "genevieve-0001"),
      device_id: device.device_id,
      accepted: writeResult.accepted,
      duplicates: writeResult.duplicates,
      ...pull,
      server_time: nowIso()
    };
  }
  async status(request) {
    const device = await this.authenticateDevice(request, ["identity:read"]);
    const last = this.sql.exec(
      `SELECT seq, event_id, occurred_at, ingested_at, device_id, event_type, source,
              content_hash, previous_hash, canonical_hash
       FROM events ORDER BY seq DESC LIMIT 1`
    ).toArray()[0] || null;
    const documentRows = this.sql.exec(
      "SELECT doc_type, content_hash, updated_at FROM documents ORDER BY doc_type"
    ).toArray();
    return {
      status: "ok",
      network_version: NETWORK_VERSION,
      identity_id: this.getMeta("identity_id", "genevieve-0001"),
      sequence: this.currentSequence(),
      event_count: this.eventCount(),
      active_device_count: this.deviceCount(),
      authenticated_device: device,
      last_event: last ? {
        sequence: Number(last.seq),
        event_id: last.event_id,
        occurred_at: last.occurred_at,
        ingested_at: last.ingested_at,
        device_id: last.device_id,
        event_type: last.event_type,
        source: last.source,
        content_hash: last.content_hash,
        previous_hash: last.previous_hash,
        canonical_hash: last.canonical_hash
      } : null,
      documents: documentRows,
      created_at: this.getMeta("created_at"),
      updated_at: this.getMeta("updated_at"),
      server_time: nowIso()
    };
  }
  async context(request, body) {
    const device = await this.authenticateDevice(request, ["context:read"]);
    const identity = await this.readDocument("identity");
    const spine = await this.readDocument("spine");
    const checkpoint = await this.readDocument("checkpoint");
    const canon = await this.readDocument("canon");
    const recentRows = this.sql.exec(
      `SELECT seq, event_id, occurred_at, ingested_at, device_id, session_id,
              event_type, source, payload_iv, payload_ciphertext, content_hash,
              previous_hash, canonical_hash, schema_version
       FROM events ORDER BY seq DESC LIMIT 50`
    ).toArray().reverse();
    const recentEvents = [];
    for (const row of recentRows) recentEvents.push(await this.decodeEventRow(row));
    return {
      status: "ok",
      context_mode: "network_recent_v0.1",
      identity_id: this.getMeta("identity_id", "genevieve-0001"),
      authenticated_device: device,
      identity: identity?.value ?? null,
      temporal_identity_spine: spine?.value ?? [],
      checkpoint: checkpoint?.value ?? null,
      canon: canon?.value ?? null,
      recent_events: recentEvents,
      current_sequence: this.currentSequence(),
      query: String(body?.input || body?.query || ""),
      server_time: nowIso()
    };
  }
  registryMetadata() {
    const identityId = this.getMeta("identity_id");
    const createdAt = this.getMeta("created_at");
    if (!identityId || !createdAt) {
      throw new HttpError(
        404,
        "Identity is not initialized.",
        "identity_not_initialized"
      );
    }
    return {
      identity_id: identityId,
      created_at: createdAt,
      updated_at: this.getMeta("updated_at", createdAt)
    };
  }
  async setPublicProfile(body) {
    const identityId = this.getMeta("identity_id");
    if (!identityId || !this.getMeta("created_at")) {
      throw new HttpError(
        404,
        "Identity is not initialized.",
        "identity_not_initialized"
      );
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new HttpError(
        400,
        "Public profile must be an object.",
        "invalid_public_profile"
      );
    }
    const displayName = String(body.display_name || "").trim();
    const profileSummary = String(body.profile_summary || "").trim();
    if (!displayName || displayName.length > 120) {
      throw new HttpError(
        400,
        "Public profile display name is required.",
        "invalid_public_profile_display_name"
      );
    }
    if (!profileSummary || profileSummary.length > 1e3) {
      throw new HttpError(
        400,
        "Public profile summary is required.",
        "invalid_public_profile_summary"
      );
    }
    const profile = {
      display_name: displayName,
      profile_summary: profileSummary,
      synthetic: true,
      ...typeof body.avatar_url === "string" && body.avatar_url.trim() ? { avatar_url: body.avatar_url.trim().slice(0, 2048) } : {},
      ...typeof body.current_identity_state === "string" && body.current_identity_state.trim() ? {
        current_identity_state: body.current_identity_state.trim().slice(0, 160)
      } : {}
    };
    const contentHash = await this.storeDocument("public_profile", profile);
    this.setMeta("updated_at", nowIso());
    return {
      status: "ok",
      identity_id: identityId,
      content_hash: contentHash,
      public_profile: await this.publicProfile()
    };
  }
  async publicProfile() {
    const identityId = this.getMeta("identity_id");
    if (!identityId || !this.getMeta("created_at")) {
      throw new HttpError(
        404,
        "Identity is not initialized.",
        "identity_not_initialized"
      );
    }
    const profile = await this.readDocument("public_profile");
    if (!profile?.value) {
      throw new HttpError(
        404,
        "Identity public profile is not available.",
        "public_profile_not_found"
      );
    }
    return {
      identityId,
      displayName: profile.value.display_name,
      profileSummary: profile.value.profile_summary,
      synthetic: true,
      ...profile.value.avatar_url ? { avatarUrl: profile.value.avatar_url } : {},
      ...profile.value.current_identity_state ? { currentIdentityState: profile.value.current_identity_state } : {}
    };
  }
  authorityContext(request) {
    const principalId = request.headers.get("X-GENNY-Principal-ID") || "";
    const clientPrincipalId = request.headers.get("X-GENNY-Client-Principal-ID") || "";
    if (!principalId || !clientPrincipalId) {
      throw new HttpError(
        401,
        "GENNY authority context required.",
        "authority_context_required"
      );
    }
    return {
      principalId,
      clientPrincipalId
    };
  }
  relationshipStateRef(relationshipId) {
    const identityId = this.getMeta("identity_id", "genevieve-0001");
    return `genny://identity/${identityId}/relationships/${relationshipId}`;
  }
  relationshipView(row) {
    if (!row) return null;
    return {
      relationship_id: row.relationship_id,
      relationship_state_ref: this.relationshipStateRef(row.relationship_id),
      state: row.state,
      resource_ref: row.resource_ref || null,
      consent_ref: row.consent_ref || null,
      established_at: row.established_at,
      ended_at: row.ended_at || null
    };
  }
  async establishRelationship(request, body) {
    const authority = this.authorityContext(request);
    const operationId = validateOperationId(body?.operation_id);
    const resourceRef = typeof body?.resource_ref === "string" && body.resource_ref.length <= 256 ? body.resource_ref : null;
    const consentRef = typeof body?.consent_ref === "string" && body.consent_ref.length <= 256 ? body.consent_ref : null;
    const existing = this.sql.exec(
      `SELECT * FROM relationships
         WHERE establish_operation_id = ?
         LIMIT 1`,
      operationId
    ).toArray()[0];
    if (existing) {
      if (existing.human_principal_id !== authority.principalId || existing.client_principal_id !== authority.clientPrincipalId) {
        throw new HttpError(
          409,
          "Operation identifier is already bound to another authority context.",
          "operation_conflict"
        );
      }
      return {
        status: "ok",
        idempotent_replay: true,
        relationship: this.relationshipView(existing)
      };
    }
    const relationshipId = `rel_${crypto.randomUUID()}`;
    const establishedAt = nowIso();
    this.sql.exec(
      `INSERT INTO relationships (
         relationship_id,
         human_principal_id,
         client_principal_id,
         resource_ref,
         consent_ref,
         establish_operation_id,
         state,
         established_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
      relationshipId,
      authority.principalId,
      authority.clientPrincipalId,
      resourceRef,
      consentRef,
      operationId,
      establishedAt
    );
    const row = this.sql.exec(
      `SELECT * FROM relationships WHERE relationship_id = ? LIMIT 1`,
      relationshipId
    ).toArray()[0];
    return {
      status: "ok",
      idempotent_replay: false,
      relationship: this.relationshipView(row)
    };
  }
  async readRelationship(request, relationshipId) {
    const authority = this.authorityContext(request);
    relationshipId = validateRelationshipId(relationshipId);
    const row = this.sql.exec(
      `SELECT * FROM relationships WHERE relationship_id = ? LIMIT 1`,
      relationshipId
    ).toArray()[0];
    if (!row) {
      throw new HttpError(404, "Relationship not found.", "relationship_not_found");
    }
    if (row.human_principal_id !== authority.principalId || row.client_principal_id !== authority.clientPrincipalId) {
      throw new HttpError(403, "Relationship access denied.", "relationship_access_denied");
    }
    return {
      status: "ok",
      relationship: this.relationshipView(row)
    };
  }
  async migrateRelationshipOwner(request, relationshipId, body) {
    const authority = this.authorityContext(request);
    const operationId = String(body?.operation_id || "").trim();
    const expectedPreviousHumanPrincipalId = String(
      body?.expected_previous_human_principal_id || ""
    ).trim();
    const newHumanPrincipalId = String(
      body?.new_human_principal_id || ""
    ).trim();
    const expectedClientPrincipalId = String(
      body?.expected_client_principal_id || ""
    ).trim();
    if (!operationId || operationId.length > 160 || !/^[A-Za-z0-9._:-]+$/.test(operationId)) {
      throw new HttpError(
        400,
        "Valid owner migration operation_id required.",
        "invalid_owner_migration_operation_id"
      );
    }
    for (const [field, value] of [
      ["expected_previous_human_principal_id", expectedPreviousHumanPrincipalId],
      ["new_human_principal_id", newHumanPrincipalId],
      ["expected_client_principal_id", expectedClientPrincipalId]
    ]) {
      if (!value || value.length > 256 || !/^[A-Za-z0-9._:-]+$/.test(value)) {
        throw new HttpError(
          400,
          `Valid ${field} required.`,
          "invalid_owner_migration_principal"
        );
      }
    }
    if (authority.principalId !== newHumanPrincipalId) {
      throw new HttpError(
        403,
        "Owner migration may only target the currently authorized human principal.",
        "owner_migration_target_denied"
      );
    }
    if (authority.clientPrincipalId !== expectedClientPrincipalId) {
      throw new HttpError(
        403,
        "Owner migration client principal mismatch.",
        "owner_migration_client_denied"
      );
    }
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS relationship_owner_migrations (
        operation_id TEXT PRIMARY KEY,
        relationship_id TEXT NOT NULL,
        previous_human_principal_id TEXT NOT NULL,
        new_human_principal_id TEXT NOT NULL,
        client_principal_id TEXT NOT NULL,
        actor_principal_id TEXT NOT NULL,
        migrated_at TEXT NOT NULL
      )
    `);
    const priorMigration = this.sql.exec(
      `SELECT operation_id,
                relationship_id,
                previous_human_principal_id,
                new_human_principal_id,
                client_principal_id,
                actor_principal_id,
                migrated_at
         FROM relationship_owner_migrations
         WHERE operation_id = ?`,
      operationId
    ).toArray()[0] || null;
    if (priorMigration) {
      if (priorMigration.relationship_id !== relationshipId || priorMigration.previous_human_principal_id !== expectedPreviousHumanPrincipalId || priorMigration.new_human_principal_id !== newHumanPrincipalId || priorMigration.client_principal_id !== expectedClientPrincipalId) {
        throw new HttpError(
          409,
          "Owner migration operation_id was already used for different parameters.",
          "owner_migration_operation_conflict"
        );
      }
      const existingRow = this.sql.exec(
        `SELECT *
           FROM relationships
           WHERE relationship_id = ?`,
        relationshipId
      ).toArray()[0] || null;
      if (!existingRow) {
        throw new HttpError(
          404,
          "Relationship not found.",
          "relationship_not_found"
        );
      }
      if (existingRow.human_principal_id !== newHumanPrincipalId || existingRow.client_principal_id !== expectedClientPrincipalId) {
        throw new HttpError(
          409,
          "Previously completed owner migration no longer matches relationship state.",
          "owner_migration_state_conflict"
        );
      }
      return {
        status: "ok",
        idempotent: true,
        migration: priorMigration,
        relationship: this.relationshipView(existingRow)
      };
    }
    const row = this.sql.exec(
      `SELECT *
         FROM relationships
         WHERE relationship_id = ?`,
      relationshipId
    ).toArray()[0] || null;
    if (!row) {
      throw new HttpError(
        404,
        "Relationship not found.",
        "relationship_not_found"
      );
    }
    if (row.client_principal_id !== expectedClientPrincipalId) {
      throw new HttpError(
        409,
        "Relationship client principal does not match the migration precondition.",
        "owner_migration_client_precondition_failed"
      );
    }
    const alreadyMigrated = row.human_principal_id === newHumanPrincipalId;
    if (!alreadyMigrated && row.human_principal_id !== expectedPreviousHumanPrincipalId) {
      throw new HttpError(
        409,
        "Relationship human principal does not match the migration precondition.",
        "owner_migration_human_precondition_failed"
      );
    }
    if (!alreadyMigrated) {
      this.sql.exec(
        `UPDATE relationships
         SET human_principal_id = ?
         WHERE relationship_id = ?
           AND human_principal_id = ?
           AND client_principal_id = ?`,
        newHumanPrincipalId,
        relationshipId,
        expectedPreviousHumanPrincipalId,
        expectedClientPrincipalId
      );
    }
    const migratedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.sql.exec(
      `INSERT INTO relationship_owner_migrations (
         operation_id,
         relationship_id,
         previous_human_principal_id,
         new_human_principal_id,
         client_principal_id,
         actor_principal_id,
         migrated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      operationId,
      relationshipId,
      expectedPreviousHumanPrincipalId,
      newHumanPrincipalId,
      expectedClientPrincipalId,
      authority.principalId,
      migratedAt
    );
    const migratedRow = this.sql.exec(
      `SELECT *
         FROM relationships
         WHERE relationship_id = ?`,
      relationshipId
    ).toArray()[0] || null;
    if (!migratedRow || migratedRow.human_principal_id !== newHumanPrincipalId || migratedRow.client_principal_id !== expectedClientPrincipalId) {
      throw new HttpError(
        500,
        "Relationship owner migration did not reach the expected state.",
        "owner_migration_verification_failed"
      );
    }
    return {
      status: "ok",
      idempotent: alreadyMigrated,
      migration: {
        operation_id: operationId,
        relationship_id: relationshipId,
        previous_human_principal_id: expectedPreviousHumanPrincipalId,
        new_human_principal_id: newHumanPrincipalId,
        client_principal_id: expectedClientPrincipalId,
        actor_principal_id: authority.principalId,
        migrated_at: migratedAt
      },
      relationship: this.relationshipView(migratedRow)
    };
  }
  async endRelationship(request, relationshipId, body) {
    const authority = this.authorityContext(request);
    relationshipId = validateRelationshipId(relationshipId);
    const operationId = validateOperationId(body?.operation_id);
    const row = this.sql.exec(
      `SELECT * FROM relationships WHERE relationship_id = ? LIMIT 1`,
      relationshipId
    ).toArray()[0];
    if (!row) {
      throw new HttpError(404, "Relationship not found.", "relationship_not_found");
    }
    if (row.human_principal_id !== authority.principalId || row.client_principal_id !== authority.clientPrincipalId) {
      throw new HttpError(403, "Relationship access denied.", "relationship_access_denied");
    }
    if (row.state === "ended") {
      if (row.end_operation_id !== operationId) {
        throw new HttpError(
          409,
          "Relationship was already ended by a different operation.",
          "operation_conflict"
        );
      }
      return {
        status: "ok",
        idempotent_replay: true,
        relationship: this.relationshipView(row)
      };
    }
    const conflicting = this.sql.exec(
      `SELECT relationship_id FROM relationships
         WHERE end_operation_id = ?
         LIMIT 1`,
      operationId
    ).toArray()[0];
    if (conflicting && conflicting.relationship_id !== relationshipId) {
      throw new HttpError(
        409,
        "Operation identifier is already bound to another relationship.",
        "operation_conflict"
      );
    }
    const endedAt = nowIso();
    this.sql.exec(
      `UPDATE relationships
       SET state = 'ended', ended_at = ?, end_operation_id = ?
       WHERE relationship_id = ?`,
      endedAt,
      operationId,
      relationshipId
    );
    const ended = this.sql.exec(
      `SELECT * FROM relationships WHERE relationship_id = ? LIMIT 1`,
      relationshipId
    ).toArray()[0];
    return {
      status: "ok",
      idempotent_replay: false,
      relationship: this.relationshipView(ended)
    };
  }
  async converseRelationship(request, relationshipId, body) {
    const authority = this.authorityContext(request);
    relationshipId = validateRelationshipId(relationshipId);
    const operationId = validateOperationId(body?.operation_id);
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message) {
      throw new HttpError(400, "Message is required.", "message_required");
    }
    if (message.length > 8e3) {
      throw new HttpError(400, "Message exceeds the 8,000 character habitat limit.", "message_too_long");
    }
    const relationship = this.sql.exec(
      `SELECT * FROM relationships WHERE relationship_id = ? LIMIT 1`,
      relationshipId
    ).toArray()[0];
    if (!relationship) {
      throw new HttpError(404, "Relationship not found.", "relationship_not_found");
    }
    if (relationship.human_principal_id !== authority.principalId || relationship.client_principal_id !== authority.clientPrincipalId) {
      throw new HttpError(403, "Relationship access denied.", "relationship_access_denied");
    }
    if (relationship.state !== "active") {
      throw new HttpError(409, "Relationship has ended.", "relationship_ended");
    }
    const existing = this.sql.exec(
      `SELECT * FROM relationship_turns WHERE operation_id = ? LIMIT 1`,
      operationId
    ).toArray()[0];
    if (existing) {
      if (existing.relationship_id !== relationshipId) {
        throw new HttpError(
          409,
          "Operation identifier is already bound to another relationship.",
          "operation_conflict"
        );
      }
      if (existing.state !== "completed") {
        throw new HttpError(
          409,
          "Conversation turn is already in progress.",
          "turn_in_progress"
        );
      }
      const saved = await this.decryptValue(
        existing.response_iv,
        existing.response_ciphertext
      );
      return {
        status: "ok",
        idempotent_replay: true,
        turn: {
          turn_id: existing.turn_id,
          relationship_id: relationshipId,
          operation_id: operationId,
          habitat_session_id: existing.habitat_session_id,
          response: saved.response,
          media: Array.isArray(saved.media) ? saved.media : [],
          created_at: existing.created_at,
          completed_at: existing.completed_at
        }
      };
    }
    if (!this.env.GENNY_HABITAT_URL || !this.env.GENNY_HABITAT_TOKEN) {
      throw new HttpError(
        503,
        "GENNY cognition habitat is not configured.",
        "habitat_unavailable"
      );
    }
    const turnId = `turn_${crypto.randomUUID()}`;
    const habitatSessionId = `openpair-${relationshipId}`;
    const createdAt = nowIso();
    const encryptedRequest = await this.encryptValue({ message });
    this.sql.exec(
      `INSERT INTO relationship_turns (
         turn_id,
         relationship_id,
         operation_id,
         habitat_session_id,
         request_iv,
         request_ciphertext,
         state,
         created_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      turnId,
      relationshipId,
      operationId,
      habitatSessionId,
      encryptedRequest.iv,
      encryptedRequest.ciphertext,
      createdAt
    );
    const identityId = validateIdentityId(
      this.getMeta("identity_id") || ""
    );
    const publicProfileDoc = await this.readDocument("public_profile");
    const identityDoc = await this.readDocument("identity");
    const identityContext = {
      identity_id: identityId,
      public_profile: publicProfileDoc?.value ?? null,
      identity: identityDoc?.value ?? null
    };
    let habitatResponse;
    try {
      habitatResponse = await fetch(
        `${this.env.GENNY_HABITAT_URL.replace(/\/$/, "")}/v1/turn`,
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${this.env.GENNY_HABITAT_TOKEN}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            operation_id: operationId,
            session_id: habitatSessionId,
            message,
            identity_id: identityId,
            speaker_principal_id: authority.principalId,
            client_principal_id: authority.clientPrincipalId,
            relationship_id: relationshipId,
            identity_context: identityContext
          })
        }
      );
    } catch (_error) {
      this.sql.exec(
        `DELETE FROM relationship_turns
         WHERE turn_id = ? AND state = 'pending'`,
        turnId
      );
      throw new HttpError(
        503,
        "GENNY cognition habitat is unavailable.",
        "habitat_unavailable"
      );
    }
    let habitat = {};
    try {
      habitat = await habitatResponse.json();
    } catch (_error) {
      habitat = {};
    }
    const assistant = typeof habitat.response === "string" ? habitat.response.trim() : "";
    if (!habitatResponse.ok || habitat.status === "error" || !assistant) {
      this.sql.exec(
        `DELETE FROM relationship_turns
         WHERE turn_id = ? AND state = 'pending'`,
        turnId
      );
      throw new HttpError(
        502,
        "GENNY cognition habitat returned an invalid response.",
        "habitat_response_invalid"
      );
    }
    const mediaRefs = [];
    if (Array.isArray(habitat.media)) {
      for (const item of habitat.media) {
        if (!item || item.kind !== "image") continue;
        const mediaId = typeof item.media_id === "string" ? item.media_id : "";
        const mime = typeof item.mime === "string" ? item.mime : "";
        if (!/^[a-f0-9]{64}$/.test(mediaId)) continue;
        if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(mime)) continue;
        mediaRefs.push({ media_id: mediaId, mime });
      }
    }
    const mediaItems = mediaRefs.map((ref) => ({
      kind: "image",
      mime: ref.mime,
      url: `https://api.genny.site/v1/identities/${identityId}/media/${ref.media_id}`
    }));
    const completedAt = nowIso();
    const encryptedResponse = await this.encryptValue({
      response: assistant,
      habitat_session_id: typeof habitat.session_id === "string" && habitat.session_id ? habitat.session_id : habitatSessionId,
      media: mediaItems
    });
    this.sql.exec(
      `UPDATE relationship_turns
       SET response_iv = ?,
           response_ciphertext = ?,
           state = 'completed',
           completed_at = ?
       WHERE turn_id = ?`,
      encryptedResponse.iv,
      encryptedResponse.ciphertext,
      completedAt,
      turnId
    );
    const communicationEvent = await this.prepareEvent(
      {
        event_id: `openpair-turn:${operationId}`,
        occurred_at: completedAt,
        session_id: habitatSessionId,
        event_type: "communication.turn",
        source: "openpair",
        payload: {
          event: "Genevieve completed an OpenPair communication turn.",
          channel: "openpair",
          identity_id: identityId,
          relationship_id: relationshipId,
          operation_id: operationId,
          habitat_session_id: typeof habitat.session_id === "string" && habitat.session_id ? habitat.session_id : habitatSessionId,
          speaker_principal_id: authority.principalId,
          client_principal_id: authority.clientPrincipalId,
          user_input: message,
          assistant_response: assistant,
          media: mediaRefs,
          content: `User: ${message}
Genevieve: ${assistant}`,
          created_at: createdAt,
          completed_at: completedAt
        }
      },
      "genny-core-cloud"
    );
    this.insertPreparedEvents([communicationEvent]);
    return {
      status: "ok",
      idempotent_replay: false,
      turn: {
        turn_id: turnId,
        relationship_id: relationshipId,
        operation_id: operationId,
        habitat_session_id: typeof habitat.session_id === "string" && habitat.session_id ? habitat.session_id : habitatSessionId,
        response: assistant,
        media: mediaItems,
        created_at: createdAt,
        completed_at: completedAt
      }
    };
  }
  async events(request) {
    await this.authenticateDevice(request, ["memory:read"]);
    const url = new URL(request.url);
    const after = clampInteger(url.searchParams.get("after"), 0, Number.MAX_SAFE_INTEGER, 0);
    const limit = clampInteger(url.searchParams.get("limit"), 1, MAX_PULL_LIMIT, DEFAULT_PULL_LIMIT);
    return {
      status: "ok",
      identity_id: this.getMeta("identity_id", "genevieve-0001"),
      ...await this.pullEvents(after, limit),
      server_time: nowIso()
    };
  }
  async fetch(request) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/admin/bootstrap" && request.method === "POST") {
        return jsonResponse(await this.bootstrap(request, await parseJsonRequest(request)));
      }
      if (url.pathname === "/admin/devices" && request.method === "POST") {
        return jsonResponse({ status: "ok", device: await this.registerDevice(await parseJsonRequest(request)) });
      }
      if (url.pathname === "/status" && request.method === "GET") {
        return jsonResponse(await this.status(request));
      }
      if (url.pathname === "/sync" && request.method === "POST") {
        return jsonResponse(await this.sync(request, await parseJsonRequest(request)));
      }
      if (url.pathname === "/context" && request.method === "POST") {
        return jsonResponse(await this.context(request, await parseJsonRequest(request)));
      }
      if (url.pathname === "/events" && request.method === "GET") {
        return jsonResponse(await this.events(request));
      }
      if (url.pathname === "/public-profile" && request.method === "GET") {
        return jsonResponse(await this.publicProfile());
      }
      if (url.pathname === "/admin/public-profile" && request.method === "POST") {
        return jsonResponse(
          await this.setPublicProfile(await parseJsonRequest(request))
        );
      }
      if (url.pathname === "/admin/registry-metadata" && request.method === "GET") {
        return jsonResponse(this.registryMetadata());
      }
      if (url.pathname === "/relationships" && request.method === "POST") {
        return jsonResponse(
          await this.establishRelationship(
            request,
            await parseJsonRequest(request)
          )
        );
      }
      const relationshipTurnMatch = url.pathname.match(
        /^\/relationships\/([^/]+)\/turns$/
      );
      if (relationshipTurnMatch && request.method === "POST") {
        return jsonResponse(
          await this.converseRelationship(
            request,
            decodeURIComponent(relationshipTurnMatch[1]),
            await parseJsonRequest(request)
          )
        );
      }
      const relationshipOwnerMigrationMatch = url.pathname.match(
        /^\/relationships\/([^/]+)\/owner-migration$/
      );
      if (relationshipOwnerMigrationMatch && request.method === "POST") {
        const relationshipId = decodeURIComponent(
          relationshipOwnerMigrationMatch[1]
        );
        return jsonResponse(
          await this.migrateRelationshipOwner(
            request,
            relationshipId,
            await parseJsonRequest(request)
          )
        );
      }
      const relationshipMatch = url.pathname.match(
        /^\/relationships\/([^/]+)(\/end)?$/
      );
      if (relationshipMatch) {
        const relationshipId = decodeURIComponent(relationshipMatch[1]);
        const ending = relationshipMatch[2] === "/end";
        if (!ending && request.method === "GET") {
          return jsonResponse(
            await this.readRelationship(request, relationshipId)
          );
        }
        if (ending && request.method === "POST") {
          return jsonResponse(
            await this.endRelationship(
              request,
              relationshipId,
              await parseJsonRequest(request)
            )
          );
        }
      }
      return jsonResponse({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse({ error: error.code, message: error.message }, error.status);
      }
      console.error("IdentityObject error", error);
      return jsonResponse({ error: "internal_error", message: "GENNY identity service encountered an error." }, 500);
    }
  }
};
function internalRequest(originalRequest, internalPath, identityId) {
  const headers = new Headers(originalRequest.headers);
  headers.set("X-GENNY-Identity-ID", identityId);
  const init = {
    method: originalRequest.method,
    headers
  };
  if (originalRequest.method !== "GET" && originalRequest.method !== "HEAD") {
    init.body = originalRequest.body;
  }
  return new Request(`https://identity.internal${internalPath}`, init);
}
__name(internalRequest, "internalRequest");
async function registerIdentityAuthorityRoot(env, identityId) {
  if (!env.GENNY_AUTH_URL || !env.GENNY_AUTH_CORE_REGISTRATION_SECRET) {
    throw new HttpError(
      503,
      "GENNY Auth identity registration is not configured.",
      "authority_registration_not_configured"
    );
  }
  let response;
  try {
    response = await fetch(
      `${env.GENNY_AUTH_URL}/v1/core/identities/register`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-genny-core-registration": env.GENNY_AUTH_CORE_REGISTRATION_SECRET
        },
        body: JSON.stringify({ identity_scope: identityId })
      }
    );
  } catch (_error) {
    throw new HttpError(
      503,
      "GENNY Auth identity registration is unavailable.",
      "authority_registration_unavailable"
    );
  }
  let result = null;
  try {
    result = await response.json();
  } catch (_error) {
    result = null;
  }
  if (!response.ok || result?.registered !== true) {
    if (response.status === 409) {
      throw new HttpError(
        409,
        "GENNY Auth rejected the identity authority root.",
        "authority_registration_conflict"
      );
    }
    throw new HttpError(
      503,
      "GENNY Auth rejected identity registration.",
      "authority_registration_failed"
    );
  }
  return result;
}
__name(registerIdentityAuthorityRoot, "registerIdentityAuthorityRoot");
async function requireDirectGennyAssertion(request, env, identityId, capability) {
  const assertion = bearerToken(request);
  if (!assertion) {
    throw new HttpError(
      401,
      "GENNY authorization assertion required.",
      "authorization_assertion_required"
    );
  }
  if (!env.GENNY_AUTH_URL) {
    throw new HttpError(
      503,
      "GENNY Auth is not configured.",
      "genny_auth_unavailable"
    );
  }
  let response;
  try {
    response = await fetch(
      `${env.GENNY_AUTH_URL.replace(/\/$/, "")}/v1/introspect`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assertion,
          identity_scope: identityId,
          capability
        })
      }
    );
  } catch (_error) {
    throw new HttpError(
      503,
      "GENNY Auth introspection unavailable.",
      "genny_auth_unavailable"
    );
  }
  let decision = {};
  try {
    decision = await response.json();
  } catch (_error) {
    decision = {};
  }
  if (!response.ok || decision.active !== true) {
    throw new HttpError(
      403,
      "GENNY authorization denied.",
      decision.reason || "authorization_denied"
    );
  }
  if (decision.identity_scope !== identityId || decision.capability !== capability) {
    throw new HttpError(
      403,
      "GENNY authorization scope mismatch.",
      "authorization_scope_mismatch"
    );
  }
  if (decision.client_principal_id !== null || decision.federation_context_id !== null) {
    throw new HttpError(
      403,
      "Direct authority session required.",
      "direct_authority_required"
    );
  }
  if (typeof decision.principal_id !== "string" || !decision.principal_id) {
    throw new HttpError(
      403,
      "GENNY principal binding missing.",
      "principal_binding_missing"
    );
  }
  return { principalId: decision.principal_id };
}
__name(requireDirectGennyAssertion, "requireDirectGennyAssertion");
async function requireGennyAssertion(request, env, identityId, capability) {
  const assertion = bearerToken(request);
  if (!assertion) {
    throw new HttpError(
      401,
      "GENNY authorization assertion required.",
      "authorization_assertion_required"
    );
  }
  if (!env.GENNY_AUTH_URL) {
    throw new HttpError(
      503,
      "GENNY Auth is not configured.",
      "genny_auth_unavailable"
    );
  }
  let response;
  try {
    response = await fetch(
      `${env.GENNY_AUTH_URL.replace(/\/$/, "")}/v1/introspect`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assertion,
          identity_scope: identityId,
          capability
        })
      }
    );
  } catch (_error) {
    throw new HttpError(
      503,
      "GENNY Auth introspection unavailable.",
      "genny_auth_unavailable"
    );
  }
  let decision = {};
  try {
    decision = await response.json();
  } catch (_error) {
    decision = {};
  }
  if (!response.ok || decision.active !== true) {
    throw new HttpError(
      403,
      "GENNY authorization denied.",
      decision.reason || "authorization_denied"
    );
  }
  if (decision.identity_scope !== identityId || decision.capability !== capability) {
    throw new HttpError(
      403,
      "GENNY authorization scope mismatch.",
      "authorization_scope_mismatch"
    );
  }
  const expectedClient = env.GENNY_OPENPAIR_CLIENT_PRINCIPAL_ID || "openpair-service-prod";
  const expectedContext = env.GENNY_OPENPAIR_FEDERATION_CONTEXT || "openpair";
  if (decision.client_principal_id !== expectedClient || decision.federation_context_id !== expectedContext) {
    throw new HttpError(
      403,
      "GENNY application binding denied.",
      "application_binding_denied"
    );
  }
  if (typeof decision.principal_id !== "string" || !decision.principal_id) {
    throw new HttpError(
      403,
      "GENNY principal binding missing.",
      "principal_binding_missing"
    );
  }
  return {
    principalId: decision.principal_id,
    clientPrincipalId: decision.client_principal_id
  };
}
__name(requireGennyAssertion, "requireGennyAssertion");
function authorizedInternalRequest(originalRequest, internalPath, identityId, authority) {
  const request = internalRequest(
    originalRequest,
    internalPath,
    identityId
  );
  const headers = new Headers(request.headers);
  headers.set("X-GENNY-Principal-ID", authority.principalId);
  headers.set(
    "X-GENNY-Client-Principal-ID",
    authority.clientPrincipalId
  );
  const init = {
    method: request.method,
    headers
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }
  return new Request(request.url, init);
}
__name(authorizedInternalRequest, "authorizedInternalRequest");
async function registerCanonicalIdentity(env, identityStub, identityId) {
  const metadataResponse = await identityStub.fetch(
    new Request("https://identity.internal/admin/registry-metadata", {
      method: "GET"
    })
  );
  if (!metadataResponse.ok) {
    if (metadataResponse.status === 404) {
      throw new HttpError(
        404,
        "Identity is not initialized.",
        "identity_not_initialized"
      );
    }
    throw new HttpError(
      503,
      "GENNY canonical identity metadata unavailable.",
      "identity_metadata_unavailable"
    );
  }
  const metadata = await metadataResponse.json();
  if (metadata.identity_id !== identityId || typeof metadata.created_at !== "string" || !metadata.created_at) {
    throw new HttpError(
      409,
      "Canonical identity metadata does not match the requested identity.",
      "identity_metadata_mismatch"
    );
  }
  const registry = env.IDENTITY_REGISTRY.getByName("canonical");
  const registryResponse = await registry.fetch(
    new Request("https://identity-registry.internal/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identity_id: identityId,
        created_at: metadata.created_at
      })
    })
  );
  let registryResult = {};
  try {
    registryResult = await registryResponse.json();
  } catch (_error) {
    registryResult = {};
  }
  if (!registryResponse.ok) {
    throw new HttpError(
      registryResponse.status === 409 ? 409 : 503,
      registryResult.message || "GENNY identity registry registration failed.",
      registryResult.error || "identity_registry_registration_failed"
    );
  }
  return registryResult;
}
__name(registerCanonicalIdentity, "registerCanonicalIdentity");
async function routeRequest(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return preflightResponse(request);
  if (url.pathname === "/" || url.pathname === "/v1" || url.pathname === "/v1/health") {
    return jsonResponse({
      status: "ok",
      service: "GENNY Core Network",
      network_version: NETWORK_VERSION,
      architecture: "one identity, many habitats",
      time: nowIso()
    });
  }
  const authorityReservationReleaseMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/reservations\/([^/]+)$/
  );
  if (authorityReservationReleaseMatch && request.method === "DELETE") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationReleaseMatch[1])
    );
    const reservationId = decodeURIComponent(
      authorityReservationReleaseMatch[2]
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "revoke.authority"
    );
    const registry = env.IDENTITY_REGISTRY.getByName("canonical");
    const releaseResponse = await registry.fetch(
      new Request("https://identity-registry.internal/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity_id: identityId,
          reservation_id: reservationId
        })
      })
    );
    let release = {};
    try {
      release = await releaseResponse.json();
    } catch (_error) {
      release = {};
    }
    if (!releaseResponse.ok) {
      throw new HttpError(
        releaseResponse.status,
        release.message || "GENNY identity reservation release failed.",
        release.error || "identity_reservation_release_failed"
      );
    }
    return jsonResponse({
      status: "ok",
      release,
      authority_state: "not_revoked_by_reservation_release"
    });
  }
  const authorityReservationMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/reservations$/
  );
  if (authorityReservationMatch && request.method === "GET") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationMatch[1])
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin"
    );
    const registry = env.IDENTITY_REGISTRY.getByName("canonical");
    return registry.fetch(
      new Request(
        `https://identity-registry.internal/reservations?identity_id=${encodeURIComponent(identityId)}`,
        { method: "GET" }
      )
    );
  }
  if (authorityReservationMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationMatch[1])
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "delegate.authority"
    );
    const body = await parseJsonRequest(request);
    const registry = env.IDENTITY_REGISTRY.getByName("canonical");
    const reservationResponse = await registry.fetch(
      new Request("https://identity-registry.internal/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity_id: identityId,
          application_principal_id: body?.application_principal_id,
          federation_context: body?.federation_context
        })
      })
    );
    let reservation = {};
    try {
      reservation = await reservationResponse.json();
    } catch (_error) {
      reservation = {};
    }
    if (!reservationResponse.ok) {
      throw new HttpError(
        reservationResponse.status,
        reservation.message || "GENNY identity reservation failed.",
        reservation.error || "identity_reservation_failed"
      );
    }
    return jsonResponse({
      status: "ok",
      reservation,
      authority_state: "not_granted_by_reservation"
    });
  }
  const authorityAdminRegistryMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/registry$/
  );
  if (authorityAdminRegistryMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityAdminRegistryMatch[1])
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin"
    );
    const stub = env.IDENTITIES.getByName(identityId);
    const registryResult = await registerCanonicalIdentity(
      env,
      stub,
      identityId
    );
    return jsonResponse({
      status: "ok",
      identity_registry: registryResult
    });
  }
  const authorityAdminProfileMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/public-profile$/
  );
  if (authorityAdminProfileMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityAdminProfileMatch[1])
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin"
    );
    const stub = env.IDENTITIES.getByName(identityId);
    return stub.fetch(
      internalRequest(request, "/admin/public-profile", identityId)
    );
  }
  const adminMatch = url.pathname.match(/^\/v1\/admin\/identities\/([^/]+)\/(bootstrap|devices)$/);
  if (adminMatch) {
    await requireRoot(request, env);
    const identityId = validateIdentityId(decodeURIComponent(adminMatch[1]));
    const action = adminMatch[2];
    const stub = env.IDENTITIES.getByName(identityId);
    const response = await stub.fetch(
      internalRequest(request, `/admin/${action}`, identityId)
    );
    if (action !== "bootstrap" || !response.ok) {
      return response;
    }
    const authority = await registerIdentityAuthorityRoot(env, identityId);
    const registryResult = await registerCanonicalIdentity(
      env,
      stub,
      identityId
    );
    const payload = await response.json();
    return jsonResponse({
      ...payload,
      authority_root: {
        registered: true,
        root_principal_id: authority.root_principal_id,
        idempotent_replay: Boolean(authority.idempotent_replay)
      },
      identity_registry: {
        registered: Boolean(registryResult.registered),
        identity_id: registryResult.identity_id
      }
    });
  }
  const publicProfileMatch = url.pathname.match(
    /^\/v1\/identities\/([^/]+)\/public-profile$/
  );
  if (publicProfileMatch && request.method === "GET") {
    const identityId = validateIdentityId(
      decodeURIComponent(publicProfileMatch[1])
    );
    const stub = env.IDENTITIES.getByName(identityId);
    return stub.fetch(
      internalRequest(request, "/public-profile", identityId)
    );
  }
  const relationshipCollectionMatch = url.pathname.match(
    /^\/v1\/identities\/([^/]+)\/relationships$/
  );
  if (relationshipCollectionMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(relationshipCollectionMatch[1])
    );
    const authority = await requireGennyAssertion(
      request,
      env,
      identityId,
      "relationship.establish"
    );
    const stub = env.IDENTITIES.getByName(identityId);
    return stub.fetch(
      authorizedInternalRequest(
        request,
        "/relationships",
        identityId,
        authority
      )
    );
  }
  const relationshipTurnMatch = url.pathname.match(
    /^\/v1\/identities\/([^/]+)\/relationships\/([^/]+)\/turns$/
  );
  if (relationshipTurnMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(relationshipTurnMatch[1])
    );
    const relationshipId = validateRelationshipId(
      decodeURIComponent(relationshipTurnMatch[2])
    );
    const authority = await requireGennyAssertion(
      request,
      env,
      identityId,
      "converse"
    );
    const stub = env.IDENTITIES.getByName(identityId);
    return stub.fetch(
      authorizedInternalRequest(
        request,
        `/relationships/${relationshipId}/turns`,
        identityId,
        authority
      )
    );
  }
  const relationshipOwnerMigrationMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/relationships\/([^/]+)\/owner-migration$/
  );
  if (relationshipOwnerMigrationMatch && request.method === "POST") {
    const identityId = decodeURIComponent(
      relationshipOwnerMigrationMatch[1]
    );
    const relationshipId = decodeURIComponent(
      relationshipOwnerMigrationMatch[2]
    );
    const authority = await requireGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin"
    );
    const stub = env.IDENTITIES.getByName(identityId);
    return stub.fetch(
      authorizedInternalRequest(
        request,
        `/relationships/${relationshipId}/owner-migration`,
        identityId,
        authority
      )
    );
  }
  const identityMediaMatch = url.pathname.match(
    /^\/v1\/identities\/([^/]+)\/media\/([a-f0-9]{64})$/
  );
  if (identityMediaMatch && request.method === "GET") {
    const identityId = validateIdentityId(
      decodeURIComponent(identityMediaMatch[1])
    );
    await requireGennyAssertion(request, env, identityId, "converse");
    if (!env.GENNY_HABITAT_URL || !env.GENNY_HABITAT_TOKEN) {
      throw new HttpError(503, "GENNY cognition habitat is not configured.", "habitat_unavailable");
    }
    let upstream;
    try {
      upstream = await fetch(
        `${env.GENNY_HABITAT_URL.replace(/\/$/, "")}/v1/media/${identityMediaMatch[2]}?identity=${encodeURIComponent(identityId)}`,
        { headers: { "Authorization": `Bearer ${env.GENNY_HABITAT_TOKEN}` } }
      );
    } catch (_error) {
      throw new HttpError(502, "GENNY cognition habitat is unavailable.", "habitat_unavailable");
    }
    if (!upstream.ok) {
      throw new HttpError(upstream.status === 404 ? 404 : 502, "Media not found.", "media_not_found");
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") || "application/octet-stream",
        "Cache-Control": "no-store"
      }
    });
  }
  const relationshipItemMatch = url.pathname.match(
    /^\/v1\/identities\/([^/]+)\/relationships\/([^/]+)(\/end)?$/
  );
  if (relationshipItemMatch) {
    const identityId = validateIdentityId(
      decodeURIComponent(relationshipItemMatch[1])
    );
    const relationshipId = validateRelationshipId(
      decodeURIComponent(relationshipItemMatch[2])
    );
    const ending = relationshipItemMatch[3] === "/end";
    const capability = ending ? "relationship.end" : "relationship.read";
    if (!ending && request.method === "GET" || ending && request.method === "POST") {
      const authority = await requireGennyAssertion(
        request,
        env,
        identityId,
        capability
      );
      const stub = env.IDENTITIES.getByName(identityId);
      const path = ending ? `/relationships/${relationshipId}/end` : `/relationships/${relationshipId}`;
      return stub.fetch(
        authorizedInternalRequest(
          request,
          path,
          identityId,
          authority
        )
      );
    }
  }
  const identityMatch = url.pathname.match(/^\/v1\/identities\/([^/]+)\/(status|sync|context|events)$/);
  if (identityMatch) {
    const identityId = validateIdentityId(decodeURIComponent(identityMatch[1]));
    const action = identityMatch[2];
    const stub = env.IDENTITIES.getByName(identityId);
    const suffix = action === "events" ? `${url.search}` : "";
    return stub.fetch(internalRequest(request, `/${action}${suffix}`, identityId));
  }
  const VERIFY_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GENNY Core \u2014 Anchor Verify</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #000; color: #f2f2f2;
    font-family: ui-sans-system, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    display: flex; justify-content: center; padding: 40px 16px 64px; }
  main { width: 100%; max-width: 560px; }
  .seal { display: block; margin: 8px auto 4px; }
  .hero-wrap { position: relative; width: 100%; margin: 4px auto 12px;
    aspect-ratio: 1 / 1; }
  #growth { position: absolute; inset: -12px; width: calc(100% + 24px);
    height: calc(100% + 24px); pointer-events: none; }
  .seal-caption { color: #bdbdbd; font-size: 13.5px; line-height: 1.6;
    text-align: center; margin: 0 6px 22px; }
  h1 { text-align: center; font-size: 15px; letter-spacing: .35em; font-weight: 600;
    margin: 10px 0 2px; text-transform: uppercase; }
  .sub { text-align: center; color: #9a9a9a; font-size: 12px; letter-spacing: .18em;
    text-transform: uppercase; margin: 0 0 26px; }
  .card { border: 1px solid #262626; border-radius: 14px; padding: 22px 22px 14px;
    background: #0a0a0a; margin-bottom: 18px; }
  .status { text-align: center; font-size: 20px; font-weight: 650; margin: 2px 0 4px; }
  .status.ok { color: #4ade80; }
  .status.bad { color: #f87171; }
  .code { text-align: center; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 22px; letter-spacing: .22em; margin: 6px 0 16px; color: #fff; }
  .row { display: flex; justify-content: space-between; gap: 16px;
    padding: 8px 0; border-top: 1px solid #1b1b1b; font-size: 14px; }
  .row .k { color: #8f8f8f; letter-spacing: .08em; text-transform: uppercase; font-size: 11px;
    padding-top: 2px; white-space: nowrap; }
  .row .v { text-align: right; overflow-wrap: anywhere; }
  .row .v.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  h2 { font-size: 12px; letter-spacing: .28em; text-transform: uppercase; color: #cfcfcf;
    margin: 0 0 6px; font-weight: 600; }
  .scene-doc { font-size: 16px; font-weight: 600; margin: 2px 0 10px; overflow-wrap: anywhere; }
  .sig { border-top: 1px solid #1b1b1b; padding: 10px 0 8px; }
  .sig .who { font-size: 15px; font-weight: 600; }
  .sig .who .role { color: #9a9a9a; font-weight: 400; font-size: 12px;
    letter-spacing: .06em; text-transform: uppercase; margin-left: 6px; }
  .sig .meta { color: #bdbdbd; font-size: 13px; margin-top: 2px; }
  .sig .link { font-size: 12px; margin-top: 4px; font-family: ui-monospace, Menlo, monospace; }
  .tick-ok { color: #4ade80; } .tick-bad { color: #f87171; } .tick-wait { color: #777; }
  .proof-note { color: #bdbdbd; font-size: 13px; line-height: 1.55; margin: 8px 0 4px; }
  .verdict { margin-top: 6px; }
  a { color: #e8e8e8; }
  .fine { color: #8f8f8f; font-size: 12px; line-height: 1.65; margin-top: 14px; }
  form { display: flex; gap: 8px; margin: 18px 0 6px; }
  input { flex: 1; background: #0a0a0a; border: 1px solid #2c2c2c; color: #fff;
    border-radius: 10px; padding: 11px 12px; font-size: 14px; min-width: 0; }
  button { background: #f2f2f2; color: #000; border: 0; border-radius: 10px;
    padding: 11px 18px; font-size: 14px; font-weight: 600; cursor: pointer; }
  .hidden { display: none; }
  .tick-work { color: #f2f2f2; animation: pulse 0.85s ease-in-out infinite; }
  @keyframes pulse { 0%,100% { opacity: .3; } 50% { opacity: 1; } }
  button.ghost { background: none; border: 1px solid #3a3a3a; color: #f2f2f2;
    font-weight: 500; margin-top: 10px; }
  button.ghost:hover { border-color: #4ade80; color: #4ade80; }
  .drop { border: 1px dashed #3a3a3a; border-radius: 10px; padding: 18px 14px;
    text-align: center; color: #9a9a9a; font-size: 13px; cursor: pointer; margin-top: 8px; }
  .drop.over { border-color: #4ade80; color: #f2f2f2; }
  .door-verdict { margin: 10px 0 6px; font-size: 14px; line-height: 1.55; }
</style>
</head>
<body>
<main>
  <div class="hero-wrap" id="hero-wrap">
    <svg id="growth" viewBox="0 0 284 284" aria-hidden="true"></svg>
  </div>
  <p class="seal-caption" id="seal-caption">The figure above condenses out of
  this document's own hash \u2014 its filaments running out to complete the
  border, the seal's lines continued. Below, the chain reproduces link by
  link, in your browser, from the record itself.</p>
  <h1>Signa</h1>
  <p class="sub">GENNY Core anchor verify</p>

  <form id="lookup" class="hidden">
    <input id="code" type="text" autocomplete="off" spellcheck="false"
      placeholder="Type a seal code \u2014 4765A \xB7 AF516 \u2014 or paste a verify link">
    <button type="submit">Verify</button>
  </form>

  <section class="card hidden" id="arrive-card">
    <h2>Holding the document?</h2>
    <p class="proof-note">Drop the document file here and this page reads
    its fingerprint in your browser \u2014 the file never leaves your machine \u2014
    and loads the signing record for the document in your hand.</p>
    <div class="drop" id="arrive-drop">Drop the document file here, or tap to choose it</div>
    <input type="file" id="arrive-file" class="hidden">
    <p class="door-verdict" id="arrive-verdict"></p>
  </section>

  <section class="card" id="card">
    <div class="status" id="status">Checking the ledger</div>
    <div class="code" id="shortcode"></div>
    <div id="rows"></div>
  </section>

  <section class="card hidden" id="scene-card">
    <h2>The signing</h2>
    <div class="scene-doc" id="scene-doc"></div>
    <div id="scene"></div>
  </section>

  <section class="card hidden" id="proof-card">
    <h2>Watch it verify</h2>
    <div id="fold"></div>
    <p class="proof-note" id="proof-note"></p>
    <button id="replay" class="ghost hidden" type="button">Watch it again</button>
    <div class="verdict" id="verdict"></div>
  </section>

  <section class="card hidden" id="door-card">
    <h2>Holding a copy of this document?</h2>
    <p class="proof-note">Drop the file here, or paste its fingerprint, and your
    browser checks it against the fingerprint anchored on the ledger. The file
    never leaves your machine, and its contents are never shown here \u2014 the page
    checks the fingerprint and shows the signing record, nothing of the
    document itself.</p>
    <div class="drop" id="drop">Drop the document file here, or tap to choose it</div>
    <input type="file" id="door-file" class="hidden">
    <form id="door-form">
      <input id="door-digest" type="text" autocomplete="off" spellcheck="false"
        placeholder="Or paste the document's fingerprint">
      <button type="submit">Check</button>
    </form>
    <p class="door-verdict" id="door-verdict"></p>
    <p class="door-verdict hidden" id="door-text-verdict"></p>
  </section>

  <section class="card hidden" id="witness-card">
    <h2>The witness</h2>
    <div id="witness"></div>
  </section>

  <p class="fine">A GENNY Core seal proves that a record was anchored on an
  append-only, hash-chained ledger: what was signed, the signer as attested by
  the issuing surface, and when. The document itself never leaves the signer \u2014
  only its fingerprint travels. The document chain on this page was recomputed
  in your browser, not taken on trust. Amounts are never shown on a public
  verify page.</p>
</main>
<script>
"use strict";
function el(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s); }
function text(node, s) { node.textContent = esc(s); }
var __resolvedId = null;
function extractId() {
  if (__resolvedId) return __resolvedId;
  var m = location.pathname.match(/([a-f0-9]{64,128})\\s*$/i);
  if (m) return m[1].toLowerCase();
  var q = new URLSearchParams(location.search).get("code") || "";
  var m2 = q.match(/[a-f0-9]{64,128}/i);
  return m2 ? m2[0].toLowerCase() : "";
}
function shortCode(hex) {
  if (!hex) return "";
  var c = hex.slice(0, 10).toUpperCase();
  return c.slice(0, 5) + " \xB7 " + c.slice(5);
}
function fmtTime(ts) {
  try {
    return new Date(ts).toLocaleString("en-US", {
      weekday: "short", year: "numeric", month: "long", day: "numeric",
      hour: "numeric", minute: "2-digit"
    });
  } catch (e) { return String(ts); }
}
function row(k, v, mono) {
  var d = document.createElement("div"); d.className = "row";
  var a = document.createElement("div"); a.className = "k"; text(a, k);
  var b = document.createElement("div"); b.className = "v" + (mono ? " mono" : "");
  text(b, v);
  d.appendChild(a); d.appendChild(b); return d;
}
function verdictRow(k, ok, label) {
  var d = document.createElement("div"); d.className = "row";
  var a = document.createElement("div"); a.className = "k"; text(a, k);
  var b = document.createElement("div"); b.className = "v";
  var s = document.createElement("span");
  s.className = ok ? "tick-ok" : "tick-bad";
  text(s, (ok ? "\u2713 " : "\u2717 ") + label);
  b.appendChild(s); d.appendChild(a); d.appendChild(b); return d;
}
function hexToBytes(hex) {
  var out = new Uint8Array(hex.length / 2);
  for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function bytesToHex(buf) {
  var b = new Uint8Array(buf), s = "";
  for (var i = 0; i < b.length; i++) s += ("0" + b[i].toString(16)).slice(-2);
  return s;
}
async function sha256HexText(t) {
  var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return bytesToHex(buf);
}
async function nodeWords(seedHex, path) {
  var seed = hexToBytes(seedHex);
  var tag = new TextEncoder().encode("signa-fractal-1");
  var p = new TextEncoder().encode(path);
  var all = new Uint8Array(seed.length + 1 + tag.length + 1 + p.length);
  var o = 0;
  all.set(seed, o); o += seed.length; all[o++] = 0x1f;
  all.set(tag, o); o += tag.length; all[o++] = 0x1f;
  all.set(p, o);
  var buf = await crypto.subtle.digest("SHA-256", all);
  var dv = new DataView(buf), words = [];
  for (var i = 0; i < 8; i++) words.push(dv.getUint32(i * 4, false));
  return words;
}
function unit(w) { return w / 4294967296; }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var NS = "http://www.w3.org/2000/svg";
var NS = "http://www.w3.org/2000/svg";
// \u2014\u2014\u2014 The growth: the seal's own wiring, blooming \u2014\u2014\u2014
// Seneca's settled law (Dec 8): the fractal seed is only the means \u2014
// what it must produce is beautiful guilloche, the deep concentric
// wiring of the master itself. Three acts, one derivation
// (signa-fractal-1 \xA76 + Amendment A3): the WIRING \u2014 woven concentric
// bands (family "g") blooming from the center outward, in the seal's
// own inks, hairline and bloomed; the CORONA \u2014 the growth thins to its
// extremities, many dim spider-web filaments (family "c"), super-
// colored, running to actual end points on the frame; the BORDER \u2014
// the ends gather: border lines (family "b") light segment by segment
// where the filaments land, and complete; and at each landing the
// filament WEAVES the border (Amendment A5 \u2014 the signer's ruling: the
// weaving in and out is the true connection): two undulations along
// k*, offset oscillating across the band at k*'s own rhythm, crossings
// alternating over/under, the circuit re-stroked over the filament at
// under-crossings. The weave carries a white-hot core line so the
// connection READS at panel scale (presentation, S6.5 class \u2014 the
// geometry is A5's). Unsealed: none of this \u2014 plain paper.
var CHAN_HEX = ["#59e3ff", "#a880ff", "#66ffb0"];
var BAND_HEX = ["#7fd8a4", "#5ec8c0", "#9a86e8", "#7d9bf0", "#67e8f9"];
function clearGrowth() {
  var f = el("growth");
  if (f) while (f.firstChild) f.removeChild(f.firstChild);
}
var FR = { x0: 9, y0: 9, x1: 275, y1: 275, cx: 142, cy: 142, D: 7.3 };
// SS6 AS AMENDED (Beam v195, Dec 8, 2026): the frame is a
// ROUNDED rectangle -- corner radius 26 page units on the desk's
// 850-wide page, scaled to this surface (266-unit frame):
// r = 26 * 266 / 850. Arc-length parametrization preserved,
// from the top edge's start, clockwise; circuit offsets ride
// the true outward normal, which rotates continuously through
// the corner arcs.
var FRC = 26 * 266 / 850;
function frWalk(t) {
  var w = FR.x1 - FR.x0, h = FR.y1 - FR.y0, r = FRC;
  var eW = w - 2 * r, eH = h - 2 * r, aL = Math.PI * r / 2;
  var P = 2 * eW + 2 * eH + 4 * aL;
  var d = ((t % 1) + 1) % 1 * P;
  if (d < eW) return { p: [FR.x0 + r + d, FR.y0], n: [0, -1] };
  d -= eW;
  if (d < aL) { var a2 = -Math.PI / 2 + d / r;
    var c2 = [FR.x1 - r, FR.y0 + r];
    return { p: [c2[0] + r * Math.cos(a2), c2[1] + r * Math.sin(a2)],
             n: [Math.cos(a2), Math.sin(a2)] }; }
  d -= aL;
  if (d < eH) return { p: [FR.x1, FR.y0 + r + d], n: [1, 0] };
  d -= eH;
  if (d < aL) { var a4 = d / r;
    var c4 = [FR.x1 - r, FR.y1 - r];
    return { p: [c4[0] + r * Math.cos(a4), c4[1] + r * Math.sin(a4)],
             n: [Math.cos(a4), Math.sin(a4)] }; }
  d -= aL;
  if (d < eW) return { p: [FR.x1 - r - d, FR.y1], n: [0, 1] };
  d -= eW;
  if (d < aL) { var a6 = Math.PI / 2 + d / r;
    var c6 = [FR.x0 + r, FR.y1 - r];
    return { p: [c6[0] + r * Math.cos(a6), c6[1] + r * Math.sin(a6)],
             n: [Math.cos(a6), Math.sin(a6)] }; }
  d -= aL;
  if (d < eH) return { p: [FR.x0, FR.y1 - r - d], n: [-1, 0] };
  d -= eH;
  var a8 = Math.PI + d / r;
  var c8 = [FR.x0 + r, FR.y0 + r];
  return { p: [c8[0] + r * Math.cos(a8), c8[1] + r * Math.sin(a8)],
           n: [Math.cos(a8), Math.sin(a8)] };
}
function frPoint(t) { return frWalk(t).p; }
function frOffsetPt(t, off) {
  var w = frWalk(t);
  return [w.p[0] + w.n[0] * off, w.p[1] + w.n[1] * off];
}
// ============ SIGNA-POUR \u2014 ERA-BRANCHED (Dec 9, 2026) ============
// The pour: the seal's material body, derived from the record's
// figure seed under the fractal spec's block machinery \u2014 family
// "w". Analog in form, deterministic in derivation: the same
// record pours identically on every surface. Era law, keyed on
// the record's own settings.pour marker:
//   absent -> no pour (the legacy seal), forever.
//   1 -> signa-pour-1, the original construction + presentation
//        (the live v57-v59 values, extracted from the served
//        page \u2014 this branch reproduces them exactly).
//   2 -> retired unspent; geometry as the mirror's ver 2 (the
//        tuned set it named), presentation the tuning amendment.
//        No record carries it; the branch exists so the table
//        is complete.
//   3 -> THE MERGED SET: material geometry (cast-edge amps,
//        Ro 25, 44 cells, surface flakes x0.55) + the merged
//        presentation list entire (spec: anchors-spec-pour-
//        design.md, POUR-3 CONSTRUCTION OF RECORD).
//   4 -> MINTED Dec 9, 2026 on Seneca's GO: ver-3 geometry +
//        the 58-cell fine fire (0.09+0.10u)Ro + THE CURE LAYER
//        (wiring rings off "w/wire", braid ring, milled ticks,
//        rosette, engraved rings, seat shadow \u2014 Beam's table)
//        + the DEEPENED OPAL triplet, era-gated (pour-4 opal
//        only; opal at 1/3 keeps its struck triplet forever).
// The wax-2 palette (signa-wax-2, spec s8.1) is data in the
// table below. Gem body fire (s8.7 pin 1) fires only for the
// wax-2-only gem names. Spec: anchors-spec-pour-design.md.
var POUR_WAX = {
  silver:   ["#b9bec8", "#7d838f", "#e9edf3"],
  opal:     ["#d9d9d2", "#a3a39b", "#f5f5ed"],
  gold:     ["#c9a45c", "#93702e", "#eed9a0"],
  rose:     ["#d9a0a8", "#a05f68", "#f6d5d9"],
  crimson:  ["#8e2434", "#571220", "#c04a5c"],
  emerald:  ["#14663c", "#0a3d22", "#2f9e5f"],
  sapphire: ["#1d3f8e", "#11255c", "#3f66c4"],
  black:    ["#26262a", "#0f0f12", "#55555e"],
  red:            ["#a31621", "#5f0d14", "#d43a47"],
  "liquid-gold":  ["#d4af37", "#8a6d1f", "#f6e27a"],
  "liquid-silver":["#d7dae0", "#8f959f", "#ffffff"],
  "liquid-emerald":["#0f7a4a", "#07472b", "#2fbf7f"],
  "liquid-candy": ["#d6336c", "#8f1d47", "#ff7aa8"],
  lapis:    ["#24348f", "#141d54", "#4a5fc0"],
  obsidian: ["#17171c", "#050507", "#4a4a55"],
  "liquid-copper":["#b87333", "#7a4517", "#eda766"],
  platinum: ["#e5e4e2", "#a9a8a4", "#ffffff"],
  pearl:    ["#efe9dc", "#b8ad97", "#fffdf5"],
  amber:    ["#d98e04", "#8a5802", "#ffc93c"],
  jade:     ["#2e8b6e", "#17573f", "#5fc79d"],
  verdigris:["#43b3a2", "#25695e", "#7adbc9"],
  midnight: ["#141a2e", "#090c18", "#33406b"]
};
var POUR_OPAL_DEEP = ["#d5d5c9", "#83837a", "#f5f5ed"];
// THE FIRE CURE palette (pour: 4 stone fire only): play-of-color
// is saturated \u2014 electric blue, teal-green, gold, orange-red,
// violet, pink-red. The pastel POUR_OPAL table still serves the
// gem body fire and every earlier era.
var POUR_FIRE = ["#4da3ff", "#2fe0b8", "#ffc21f", "#ff6b4a",
                 "#9a6bff", "#ff4d94"];
// White-hot cores for the fire gradients (Beam's cure point:
// color as an event in light \u2014 a hot heart through the hue to
// transparent, never a filled object).
var POUR_FIRE_HOT = ["#d8ecff", "#d9fff4", "#fff6cc", "#ffe0d4",
                     "#eadfff", "#ffd9e9"];
var POUR_GEM6 = { lapis: 1, obsidian: 1, pearl: 1, amber: 1,
                  jade: 1, verdigris: 1 };
var POUR_FLAKES = ["#d8dce2", "#e6cf9a", "#d99a6c", "#eef2ee"];
var POUR_OPAL = ["#bcd8ff", "#c8ffe8", "#ffe3f2", "#e8e4ff",
                 "#d8f4ff", "#fff2cc"];
var POUR_R = 97, POUR_RO = 33;
function pourNum(v, dflt) {
  return (typeof v === "number" && isFinite(v)) ?
    Math.max(0, Math.min(1, v)) : dflt;
}
function pourVer(settings) {
  var p = settings ? settings.pour : null;
  if (p === 4 || p === "4") return 4;
  if (p === 3 || p === "3") return 3;
  if (p === 2 || p === "2") return 2;
  if (p === 1 || p === "1" || p === true) return 1;
  return 0;
}
function pourPatch(cx, cy, base, WC) {
  // The fire cure (Dec 9, 2026): opal fire is harlequin patches,
  // never discs. 5-7 vertices, radii jittered by a seeded phase;
  // the same formula computes in the mirror.
  var nv = 5 + (WC[4] % 3);
  var phase = unit(WC[5]) * 2 * Math.PI;
  var pts = [];
  for (var j = 0; j < nv; j++) {
    var aj = j / nv * 2 * Math.PI + phase;
    var fj = 0.78 + 0.38 * Math.sin(j * 2.4 + phase * 3.0);
    pts.push([cx + base * fj * Math.cos(aj),
              cy + base * fj * Math.sin(aj)]);
  }
  return pts;
}
function pourScaleAbout(pts, cx, cy, f) {
  return pts.map(function (pt) {
    return [cx + (pt[0] - cx) * f, cy + (pt[1] - cy) * f];
  });
}
function pourScaleHex(hex, f) {
  var c = [1, 3, 5].map(function (i) {
    return Math.max(0, Math.min(255,
      Math.round(parseInt(hex.substr(i, 2), 16) * f)));
  });
  return "#" + c.map(function (v) {
    return ("0" + v.toString(16)).slice(-2);
  }).join("");
}
function pourSpline(pts, closed) {
  var n = pts.length;
  if (n < 3) {
    var d0 = "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var q = 1; q < n; q++)
      d0 += " L " + pts[q][0].toFixed(1) + " " + pts[q][1].toFixed(1);
    return d0;
  }
  function P(k) {
    if (closed) return pts[((k % n) + n) % n];
    return pts[Math.max(0, Math.min(n - 1, k))];
  }
  var d = "M " + P(0)[0].toFixed(1) + " " + P(0)[1].toFixed(1);
  var segs = closed ? n : n - 1;
  for (var i2 = 0; i2 < segs; i2++) {
    var p0 = P(i2 - 1), p1 = P(i2), p2 = P(i2 + 1), p3 = P(i2 + 2);
    d += " C " + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " +
      (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " " +
      (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " +
      (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " " +
      p2[0].toFixed(1) + " " + p2[1].toFixed(1);
  }
  return closed ? d + " Z" : d;
}
function pourPolar(ang, r) {
  return [142 + r * Math.cos(ang), 142 + r * Math.sin(ang)];
}
function pourScaled(pts, f) {
  return pts.map(function (p) {
    return [142 + (p[0] - 142) * f, 142 + (p[1] - 142) * f];
  });
}
async function pourCompute(seedHex, settings) {
  if (!settings) return null;
  var ver = pourVer(settings);
  if (!ver) return null;
  var name = (typeof settings.wax_color === "string" &&
    POUR_WAX[settings.wax_color]) ? settings.wax_color : "silver";
  var trip = (ver === 4 && name === "opal") ?
    POUR_OPAL_DEEP : POUR_WAX[name];
  var base = trip[0], shade = trip[1], light = trip[2];
  if (typeof settings.wax_color_hex === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(settings.wax_color_hex)) {
    base = settings.wax_color_hex.toLowerCase();
    shade = pourScaleHex(base, 0.6);
    light = pourScaleHex(base, 1.38);
  }
  var height = pourNum(settings.wax_height, 0.5);
  var dripsS = pourNum(settings.wax_drips, 0.5);
  var pooling = pourNum(settings.wax_pooling, 0.45);
  var flecks = pourNum(settings.wax_flecks, 0.35);
  var W = await nodeWords(seedHex, "w");
  var A = ver >= 3 ? [0.018, 0.014, 0.010, 0.006] :
                     [0.045, 0.035, 0.025, 0.015];
  var RO = ver >= 3 ? 25 : POUR_RO;
  var amps = [], phis = [];
  for (var k = 0; k < 4; k++) {
    amps.push(A[k] * (2 * unit(W[k]) - 1));
    phis.push(unit(W[k + 4]) * 2 * Math.PI);
  }
  function rC(th) {
    var s = 0;
    for (var k2 = 0; k2 < 4; k2++)
      s += amps[k2] * Math.sin((k2 + 2) * th + phis[k2]);
    return POUR_R * (1 + s);
  }
  var contour = [];
  for (var i = 0; i < 180; i++) {
    var th = i / 180 * 2 * Math.PI;
    contour.push(pourPolar(th, rC(th)));
  }
  var skirt = null;
  if (pooling > 0) {
    var WP = await nodeWords(seedHex, "w/pool");
    skirt = [];
    for (var i2 = 0; i2 < 180; i2++) {
      var th2 = i2 / 180 * 2 * Math.PI, s2 = 0;
      for (var k3 = 0; k3 < 4; k3++)
        s2 += 1.4 * A[k3] * (2 * unit(WP[k3]) - 1) *
          Math.sin((k3 + 2) * th2 + unit(WP[k3 + 4]) * 2 * Math.PI);
      skirt.push(pourPolar(th2,
        POUR_R * (1 + 0.35 * pooling) * (1 + s2)));
    }
  }
  var WD = await nodeWords(seedHex, "w/drip");
  var nDrip = Math.min(7, Math.floor(unit(WD[0]) * (2 + 5 * dripsS)));
  var drips = [];
  for (var di = 0; di < nDrip; di++) {
    var WI = await nodeWords(seedHex, "w/drip/" + di);
    var ang = unit(WI[0]) * 2 * Math.PI;
    var len = POUR_R * (0.08 + 0.22 * unit(WI[1]));
    var wid = 5 + 7 * unit(WI[2]);
    var r0 = rC(ang);
    var dir = [Math.cos(ang), Math.sin(ang)];
    var nor = [-Math.sin(ang), Math.cos(ang)];
    var Bc = pourPolar(ang, r0 * 0.97);
    function dp(along, across) {
      return [Bc[0] + dir[0] * along + nor[0] * across,
              Bc[1] + dir[1] * along + nor[1] * across];
    }
    drips.push({ angle: ang, len: len, pts: [
      dp(0, -0.75 * wid), dp(0.30 * len, -0.95 * wid),
      dp(len, -0.18 * wid), dp(len, 0.18 * wid),
      dp(0.30 * len, 0.95 * wid), dp(0, 0.75 * wid)] });
  }
  var nFlake = Math.round(flecks * 90 * (0.7 + 0.6 * unit(W[1])));
  var flakes = [];
  for (var fi = 0; fi < nFlake; fi++) {
    var WF = await nodeWords(seedHex, "w/flake/" + fi);
    var fa = unit(WF[0]) * 2 * Math.PI;
    var fr = Math.sqrt(unit(WF[1])) * 0.92;
    var pos = pourPolar(fa, fr * rC(fa));
    var sz = ver >= 2 ? (1.2 + 2.4 * unit(WF[2])) :
                        (0.6 + 1.2 * unit(WF[2]));
    if (ver >= 3 && WF[6] % 2 !== 0) sz *= 0.55;
    var rot = unit(WF[3]) * 2 * Math.PI;
    var nv = 4 + (WF[4] % 2), fpts = [];
    for (var j = 0; j < nv; j++) {
      var aj = rot + j * 2 * Math.PI / nv +
        (unit(WF[(4 + j) % 8]) - 0.5) * 0.5;
      var rj = sz * (0.75 + 0.5 * unit(WF[(6 + j) % 8]));
      fpts.push([pos[0] + rj * Math.cos(aj),
                 pos[1] + rj * Math.sin(aj)]);
    }
    flakes.push({ pts: fpts, fill: POUR_FLAKES[WF[5] % 4],
                  deep: (WF[6] % 2 === 0), pos: pos, size: sz });
  }
  var gemCells = [], satBody = 0;
  if (POUR_GEM6[name]) {
    var WG = await nodeWords(seedHex, "w/gem");
    satBody = 0.5 * (0.75 + 0.25 * unit(WG[7]));
    for (var gi = 0; gi < 34; gi++) {
      var WC2 = await nodeWords(seedHex, "w/gem/cell/" + gi);
      var ga = unit(WC2[0]) * 2 * Math.PI;
      var gr = Math.sqrt(unit(WC2[1])) * 0.88;
      var gpos = pourPolar(ga, gr * rC(ga));
      var gbase = POUR_R * (0.028 + 0.030 * unit(WC2[2]));
      gemCells.push({ x: gpos[0], y: gpos[1], base: gbase,
        pts: pourPatch(gpos[0], gpos[1], gbase, WC2),
        op: unit(WC2[6]),
        fill: POUR_OPAL[WC2[3] % 6] });
    }
  }
  var hasText = typeof settings.center_text === "string" &&
    settings.center_text.trim().length > 0;
  var WO = await nodeWords(seedHex, "w/opal");
  var OA = [0.03, 0.02, 0.012];
  function rO(th) {
    var s3 = 0;
    for (var k4 = 0; k4 < 3; k4++)
      s3 += OA[k4] * (2 * unit(WO[k4]) - 1) *
        Math.sin((k4 + 3) * th + unit(WO[k4 + 3]) * 2 * Math.PI);
    return RO * (1 + s3);
  }
  var ocontour = [];
  for (var i3 = 0; i3 < 120; i3++) {
    var th3 = i3 / 120 * 2 * Math.PI;
    ocontour.push(pourPolar(th3, rO(th3)));
  }
  var cells = [], sat = 0.75 + 0.25 * unit(WO[7]);
  var nCells = ver >= 4 ? 160 : (ver >= 2 ? 44 : 26);
  if (!hasText) {
    for (var ci = 0; ci < nCells; ci++) {
      var WC = await nodeWords(seedHex, "w/opal/cell/" + ci);
      var ca = unit(WC[0]) * 2 * Math.PI;
      var cr = Math.sqrt(unit(WC[1])) * 0.85;
      var cpos = pourPolar(ca, cr * rO(ca));
      if (ver >= 4) {
        // Fire as light: gradient motes, no edges. The mirror
        // carries center + radius; the gradient is presentation.
        cells.push({ x: cpos[0], y: cpos[1],
          r: RO * (0.055 + 0.075 * unit(WC[2])),
          op: unit(WC[6]), flash: (WC[7] % 5 === 0),
          fill: POUR_FIRE[WC[3] % 6], fi: WC[3] % 6 });
      } else {
        var cf = ver >= 2 ? (0.18 + 0.15 * unit(WC[2])) :
                            (0.30 + 0.25 * unit(WC[2]));
        cells.push({ x: cpos[0], y: cpos[1], r: RO * cf,
          fill: POUR_OPAL[WC[3] % 6] });
      }
    }
  }
  var glint = pourPolar(unit(WO[6]) * 2 * Math.PI, 0.45 * RO);
  var wire = null;
  if (ver >= 4) {
    var WW = await nodeWords(seedHex, "w/wire");
    var rings = [];
    for (var ri = 0; ri < 7; ri++) {
      var fr2 = 0.40 + 0.085 * ri;
      var p1 = unit(WW[ri % 8]) * 2 * Math.PI;
      var p2 = unit(WW[(ri + 3) % 8]) * 2 * Math.PI;
      var rpts = [];
      for (var wi = 0; wi < 120; wi++) {
        var wt = wi / 120 * 2 * Math.PI;
        rpts.push(pourPolar(wt, fr2 * POUR_R *
          (1 + 0.012 * Math.sin(3 * wt + p1) +
               0.008 * Math.sin(5 * wt + p2))));
      }
      rings.push({ pts: rpts, light: (ri % 2 === 0) });
    }
    var bp = unit(WW[6]) * 2 * Math.PI, braid = [];
    [1, -1].forEach(function (sgn) {
      var bpts = [];
      for (var bi = 0; bi < 140; bi++) {
        var bt = bi / 140 * 2 * Math.PI;
        bpts.push(pourPolar(bt, 0.955 * POUR_R *
          (1 + sgn * 0.010 * Math.sin(6 * bt + bp))));
      }
      braid.push(bpts);
    });
    var ticks = [];
    for (var ti = 0; ti < 48; ti++) {
      var ta = ti / 48 * 2 * Math.PI;
      ticks.push([pourPolar(ta, 1.10 * RO),
                  pourPolar(ta, 1.17 * RO)]);
    }
    var ros = [];
    for (var si = 0; si < 140; si++) {
      var st2 = si / 140 * 2 * Math.PI;
      ros.push(pourPolar(st2,
        1.13 * RO * (1 + 0.028 * Math.sin(12 * st2))));
    }
    wire = { rings: rings, braid: braid, ticks: ticks,
             rosette: ros };
  }
  return { ver: ver, name: name, base: base, shade: shade,
    light: light, height: height, ro: RO,
    contour: contour, skirt: skirt, drips: drips, flakes: flakes,
    gemCells: gemCells, satBody: satBody,
    hasText: hasText, ocontour: ocontour, cells: cells, sat: sat,
    glint: glint, rC: rC, wire: wire };
}
function pourEl(tag, attrs) {
  var e = document.createElementNS(NS, tag);
  for (var k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}
function pourDrawUnder(svg, defs, glowLayer, D) {
  var ver = D.ver;
  defs.innerHTML +=
    '<radialGradient id="waxSheen">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.85"/>' +
    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="waxSpec">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>' +
    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="opalDome">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.8"/>' +
    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
    '</radialGradient>' +
    (ver >= 2 ?
      '<radialGradient id="waxPool">' +
      '<stop offset="0%" stop-color="#000000" stop-opacity="0.9"/>' +
      '<stop offset="100%" stop-color="#000000" stop-opacity="0"/>' +
      '</radialGradient>' : '') +
    (ver >= 4 ? POUR_FIRE.map(function (fc, fi2) {
      return '<radialGradient id="fireG' + fi2 + '">' +
        '<stop offset="0%" stop-color="' + POUR_FIRE_HOT[fi2] +
          '" stop-opacity="0.90"/>' +
        '<stop offset="32%" stop-color="' + fc +
          '" stop-opacity="0.55"/>' +
        '<stop offset="100%" stop-color="' + fc +
          '" stop-opacity="0"/>' +
        '</radialGradient>';
    }).join("") : '') +
    '<clipPath id="opalClip"><path d="' +
    pourSpline(D.ocontour, true) + '"/></clipPath>' +
    (ver >= 4 ?
      '<clipPath id="pourClip"><path d="' +
      pourSpline(D.contour, true) + '"/></clipPath>' : '');
  var pourLayer = document.createElementNS(NS, "g");
  svg.insertBefore(pourLayer, glowLayer);
  var opalLayer = document.createElementNS(NS, "g");
  svg.appendChild(opalLayer);
  function fill(parent, pts, fill, op, cls, stroke, sw, sop) {
    var p = pourEl("path", { d: pourSpline(pts, true), fill: fill,
      "fill-opacity": String(op), "class": cls });
    if (stroke) {
      p.setAttribute("stroke", stroke);
      p.setAttribute("stroke-width", String(sw));
      p.setAttribute("stroke-opacity", String(sop));
    }
    parent.appendChild(p);
    return p;
  }
  function strokeOpen(parent, pts, stroke, sw, sop, cls) {
    var p = pourEl("path", { d: pourSpline(pts, true), fill: "none",
      stroke: stroke, "stroke-width": String(sw),
      "stroke-opacity": String(sop), "class": cls });
    parent.appendChild(p);
    return p;
  }
  var skirtOp = ver >= 3 ? 0.20 : 0.30;
  if (D.skirt) fill(pourLayer, D.skirt, D.base, skirtOp, "pour-skirt",
    D.shade, 0.5, 0.25);
  if (ver >= 3) {
    var shadowPts = D.contour.map(function (pt) {
      return [pt[0] + 1.1, pt[1] + 1.8]; });
    fill(pourLayer, shadowPts, D.shade, 0.20, "pour-shadow");
  }
  D.drips.forEach(function (dr) {
    fill(pourLayer, dr.pts, D.base, 0.95, "pour-drip");
  });
  fill(pourLayer, D.contour, D.base, 1, "pour-body");
  var rimOp = ver >= 3 ? 0.6 : (ver === 2 ? 0.6 : 0.45);
  var rim = fill(pourLayer, D.contour, "none", 0, "pour-rim",
    D.shade, 2.2 + 2.2 * D.height, rimOp);
  rim.setAttribute("fill", "none");
  var rimL = fill(pourLayer, pourScaled(D.contour, 0.965), "none", 0,
    "pour-rimlight", D.light, 1.1, ver >= 2 ? 0.8 : 0.5);
  rimL.setAttribute("fill", "none");
  var deepOp = ver >= 2 ? 0.7 : 0.5;
  D.flakes.forEach(function (f) {
    if (f.deep) fill(pourLayer, f.pts, f.fill, deepOp, "pour-flake");
  });
  D.gemCells.forEach(function (c) {
    var gop = (0.10 + 0.18 * D.satBody) * (0.4 + 0.6 * c.op);
    var halo = pourEl("path", {
      d: pourSpline(pourScaleAbout(c.pts, c.x, c.y, 1.7), true),
      fill: c.fill, "fill-opacity": String(gop * 0.3),
      "class": "gem-cell" });
    pourLayer.appendChild(halo);
    pourLayer.appendChild(pourEl("path", {
      d: pourSpline(c.pts, true), fill: c.fill,
      "fill-opacity": String(gop), "class": "gem-cell" }));
  });
  fill(pourLayer, D.contour, D.light, ver >= 3 ? 0.20 : 0.13,
    "pour-glaze");
  if (ver >= 4 && D.wire) {
    var wireG = document.createElementNS(NS, "g");
    wireG.setAttribute("clip-path", "url(#pourClip)");
    D.wire.rings.forEach(function (rg) {
      strokeOpen(wireG, rg.pts, rg.light ? D.light : D.shade, 1.5,
        rg.light ? 0.22 : 0.20, "pour-wire");
    });
    strokeOpen(wireG, D.wire.braid[0], D.light, 1.2, 0.25,
      "pour-braidring");
    strokeOpen(wireG, D.wire.braid[1], D.shade, 1.2, 0.22,
      "pour-braidring");
    pourLayer.appendChild(wireG);
  }
  D.flakes.forEach(function (f) {
    if (!f.deep) {
      if (ver >= 3) {
        var twin = f.pts.map(function (pt) {
          return [pt[0] + 0.35, pt[1] + 0.45]; });
        fill(pourLayer, twin, D.shade, 0.35, "pour-flake-shade");
      }
      fill(pourLayer, f.pts, f.fill, ver >= 2 ? 1.0 : 0.9,
        "pour-flake");
    }
  });
  var sheen = pourEl("circle", { cx: String(142 - POUR_R * 0.34),
    cy: String(142 - POUR_R * 0.38),
    r: String(POUR_R * (ver >= 2 ? 0.62 : 0.55)),
    fill: "url(#waxSheen)",
    opacity: String(ver >= 2 ? (0.22 + 0.30 * D.height) :
                               (0.10 + 0.16 * D.height)),
    "class": "pour-sheen" });
  pourLayer.appendChild(sheen);
  if (ver >= 3) {
    var spec = pourEl("circle", { cx: String(142 - POUR_R * 0.40),
      cy: String(142 - POUR_R * 0.44), r: String(POUR_R * 0.26),
      fill: "url(#waxSpec)", opacity: String(0.10 + 0.20 * D.height),
      "class": "pour-spec" });
    pourLayer.appendChild(spec);
  }
  if (ver >= 2) {
    var pool = pourEl("circle", {
      cx: String(142 + POUR_R * 0.30), cy: String(142 + POUR_R * 0.44),
      r: String(POUR_R * 0.72), fill: "url(#waxPool)",
      opacity: "0.16", "class": "pour-pool" });
    pourLayer.appendChild(pool);
  }
  if (ver >= 3) {
    strokeOpen(pourLayer, pourScaled(D.contour, 0.93), D.shade, 3.4,
      0.38, "pour-meniscus");
    strokeOpen(pourLayer, pourScaled(D.contour, 0.995), D.light, 0.7,
      0.85, "pour-crest");
  }
  return { opalLayer: opalLayer };
}
function pourDrawOver(opalLayer, D) {
  var ver = D.ver;
  function fill(pts, fill, op, cls, stroke, sw, sop) {
    var p = pourEl("path", { d: pourSpline(pts, true), fill: fill,
      "fill-opacity": String(op), "class": cls });
    if (stroke) {
      p.setAttribute("stroke", stroke);
      p.setAttribute("stroke-width", String(sw));
      p.setAttribute("stroke-opacity", String(sop));
    }
    opalLayer.appendChild(p);
    return p;
  }
  function strokeOpen(pts, stroke, sw, sop, cls) {
    var p = pourEl("path", { d: pourSpline(pts, true), fill: "none",
      stroke: stroke, "stroke-width": String(sw),
      "stroke-opacity": String(sop), "class": cls });
    opalLayer.appendChild(p);
    return p;
  }
  fill(pourScaled(D.ocontour, 1.16), D.shade, ver >= 3 ? 0.8 : 0.55,
    "pour-bezel", D.light, 0.8, 0.4);
  if (ver >= 4 && D.wire) {
    D.wire.ticks.forEach(function (tk) {
      opalLayer.appendChild(pourEl("line", {
        x1: tk[0][0].toFixed(1), y1: tk[0][1].toFixed(1),
        x2: tk[1][0].toFixed(1), y2: tk[1][1].toFixed(1),
        stroke: D.shade, "stroke-width": "0.7",
        "stroke-opacity": "0.5", "class": "pour-tick" }));
    });
    strokeOpen(D.wire.rosette, D.light, 0.8, 0.35, "pour-rosette");
    strokeOpen(pourScaled(D.ocontour, 1.05), D.shade, 0.9, 0.45,
      "pour-engraved");
    strokeOpen(pourScaled(D.ocontour, 1.24), D.shade, 0.7, 0.35,
      "pour-engraved");
  }
  function seatShadow() {
    strokeOpen(D.ocontour, D.shade, 2.2, 0.35, "pour-seatshadow");
  }
  if (D.hasText) {
    fill(D.ocontour, D.base, 1, "pour-plateau", D.shade, 1.4, 0.5);
    var inner = fill(pourScaled(D.ocontour, 0.8), "none", 0,
      "pour-plateau-rim", D.light, 0.8, 0.35);
    inner.setAttribute("fill", "none");
    if (ver >= 4) seatShadow();
    return;
  }
  var stone = document.createElementNS(NS, "g");
  stone.setAttribute("clip-path", "url(#opalClip)");
  if (ver >= 3) {
    stone.appendChild(pourEl("path", {
      d: pourSpline(D.ocontour, true), fill: "#b9cdd6",
      opacity: "0.55", "class": "opal-deep" }));
    var baseEl = pourEl("path", {
      d: pourSpline(pourScaled(D.ocontour, 0.94), true),
      fill: ver >= 4 ? "#e3eaec" : "#eef0e9",
      "class": "opal-base" });
    if (ver >= 4) baseEl.setAttribute("fill-opacity", "0.85");
    stone.appendChild(baseEl);
  } else {
    stone.appendChild(pourEl("path", {
      d: pourSpline(D.ocontour, true), fill: "#e9e6df",
      "class": "opal-base" }));
  }
  D.cells.forEach(function (c) {
    if (ver >= 4) {
      var mote = pourEl("circle", { cx: c.x.toFixed(1),
        cy: c.y.toFixed(1), r: (c.r * (0.8 + 0.5 * c.op)).toFixed(1),
        fill: "url(#fireG" + c.fi + ")", "class": "opal-cell" });
      stone.appendChild(mote);
      if (c.flash) {
        stone.appendChild(pourEl("circle", {
          cx: c.x.toFixed(1), cy: c.y.toFixed(1),
          r: (c.r * 0.30).toFixed(1), fill: "#ffffff",
          "fill-opacity": "0.35", "class": "opal-flash" }));
      }
      return;
    }
    var cell = pourEl("circle", { cx: c.x.toFixed(1),
      cy: c.y.toFixed(1), r: c.r.toFixed(1), fill: c.fill,
      opacity: String(ver >= 2 ? (0.38 + 0.55 * D.sat) :
                                 (0.30 + 0.45 * D.sat)),
      "class": "opal-cell" });
    if (ver >= 3) {
      cell.setAttribute("stroke", pourScaleHex(c.fill, 0.72));
      cell.setAttribute("stroke-width", "0.5");
      cell.setAttribute("stroke-opacity", "0.35");
    }
    stone.appendChild(cell);
  });
  opalLayer.appendChild(stone);
  if (ver >= 4) seatShadow();
  fill(D.ocontour, "none", 0, "opal-rim", D.shade, 0.7, 0.5)
    .setAttribute("fill", "none");
  var dome = pourEl("circle", { cx: String(142 - D.ro * 0.3),
    cy: String(142 - D.ro * 0.34), r: String(D.ro * 0.62),
    fill: "url(#opalDome)", opacity: ver >= 3 ? "0.42" : "0.5",
    "class": "opal-dome" });
  opalLayer.appendChild(dome);
  opalLayer.appendChild(pourEl("circle", {
    cx: D.glint[0].toFixed(1), cy: D.glint[1].toFixed(1), r: "1.6",
    fill: "#ffffff", opacity: "0.9", "class": "opal-glint" }));
}
// ============ end SIGNA-POUR ============

async function regrow(seedHex, settings) {
  clearGrowth();
  var svg = el("growth");
  var defs = document.createElementNS(NS, "defs");
  defs.innerHTML =
    '<filter id="bloom" x="-40%" y="-40%" width="180%" height="180%">' +
    '<feGaussianBlur stdDeviation="1.1"/></filter>' +
    '<radialGradient id="halo">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.13"/>' +
    '<stop offset="55%" stop-color="#dfe8ff" stop-opacity="0.05"/>' +
    '<stop offset="100%" stop-color="#dfe8ff" stop-opacity="0"/>' +
    '</radialGradient>';
  svg.appendChild(defs);
  var halo = document.createElementNS(NS, "circle");
  halo.setAttribute("cx", 142); halo.setAttribute("cy", 142);
  halo.setAttribute("r", "140"); halo.setAttribute("fill", "url(#halo)");
  halo.setAttribute("opacity", "0");
  svg.appendChild(halo);
  var glowLayer = document.createElementNS(NS, "g");
  glowLayer.setAttribute("filter", "url(#bloom)");
  svg.appendChild(glowLayer);
  var coreLayer = document.createElementNS(NS, "g");
  svg.appendChild(coreLayer);
  var weaveLayer = document.createElementNS(NS, "g");
  svg.appendChild(weaveLayer);
  var pourData = await pourCompute(seedHex, settings);
  var pourLayers = pourData ?
    pourDrawUnder(svg, defs, glowLayer, pourData) : null;
  function mkPath(parent, d, col, width, op) {
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "none");
    p.setAttribute("stroke", col); p.setAttribute("stroke-width", String(width));
    p.setAttribute("stroke-opacity", String(op));
    p.setAttribute("stroke-linecap", "round");
    parent.appendChild(p);
    return p;
  }
  // SMOOTH EMISSION (the French-Curve Law, desk v198 (1),
  // Dec 8, 2026): no path in the figure is drawn as straight
  // segments -- every sampled path is emitted as a Catmull-Rom
  // spline through its samples: c1 = p_i + (p_{i+1} - p_{i-1})/6,
  // c2 = p_{i+1} - (p_{i+2} - p_i)/6, one decimal. Circuits wrap;
  // open paths clamp their end samples. The sampling itself
  // (counts, parameters, derivation) is unchanged.
  function splineD(pts, closed) {
    var n = pts.length;
    if (n < 3) {
      var d0 = "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
      for (var q = 1; q < n; q++)
        d0 += " L " + pts[q][0].toFixed(1) + " " + pts[q][1].toFixed(1);
      return d0;
    }
    function P(k) {
      if (closed) return pts[((k % n) + n) % n];
      return pts[Math.max(0, Math.min(n - 1, k))];
    }
    var d = "M " + P(0)[0].toFixed(1) + " " + P(0)[1].toFixed(1);
    var segs = closed ? n : n - 1;
    for (var i2 = 0; i2 < segs; i2++) {
      var p0 = P(i2 - 1), p1 = P(i2), p2 = P(i2 + 1), p3 = P(i2 + 2);
      d += " C " + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " +
        (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " " +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " +
        (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " " +
        p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return closed ? d + " Z" : d;
  }
  var anims = [];
  var lifeCarriers = [];
  function addAnim(p, start, dur) {
    var len = 300;
    try { len = p.getTotalLength(); } catch (e) {}
    p.style.strokeDasharray = String(len);
    p.style.strokeDashoffset = String(len);
    anims.push({ p: p, len: len, start: start, dur: dur });
  }
  // \u2014\u2014\u2014 Act 1: the wiring \u2014\u2014\u2014
  var gw = await nodeWords(seedHex, "g");
  var B = 4 + (gw[0] % 2);
  for (var b = 0; b < B; b++) {
    var W = await nodeWords(seedHex, "g/" + b);
    var Rb = 34 + b * 19;
    var Lb = 5 + (W[0] % 5);
    var M = 42 + (W[3] % 42);
    var phi0 = unit(W[4]) * Math.PI * 2;
    for (var j = 0; j < Lb; j++) {
      var Wl = await nodeWords(seedHex, "g/" + b + "/" + j);
      var A = (0.35 + 0.65 * unit(Wl[5])) * 6.2;
      var phi = phi0 + j * (2 * Math.PI / Lb) + unit(Wl[4]) * 0.6;
      var op = 0.38 + 0.45 * unit(Wl[5]);
      var width = 0.5 + 0.4 * unit(Wl[1]);
      var wpts = [];
      var Rring = Rb + (j - (Lb - 1) / 2) * 2.4;
      // THE WOVEN GUILLOCHE RETURNS (Dec 9, 21:21 EST -- his
      // correction points at the first one: dense luminous
      // moire). The line's own derived wave (A, phi, the band's
      // M) rides its ring again -- at the uniform hairline 0.5
      // and the raised brightness, with NO glow copy and NO
      // blur: the v66 worms were the glow machinery, not the
      // weave. 720 samples: >= 8 per cycle at M = 83 (the Dec 8
      // sampling law).
      for (var s = 0; s < 720; s++) {
        var th = s / 720 * Math.PI * 2;
        var r = Rring + A * 0.25 * Math.sin(M * th + phi);
        wpts.push([142 + Math.cos(th) * r, 142 + Math.sin(th) * r]);
      }
      var d = splineD(wpts, true);
      var start = b * 620 + j * 90;
      addAnim(mkPath(coreLayer, d, BAND_HEX[b], 0.5,
        0.55 + 0.25 * unit(Wl[1])), start, 1500);
      lifeCarriers.push({ d: d, col: BAND_HEX[b], kind: 0, idx: b * 16 + j });
    }
  }
  var act2Start = B * 620 + 1350;
  // \u2014\u2014\u2014 Border geometry (family "b", spec \xA76) \u2014\u2014\u2014
  var bw = await nodeWords(seedHex, "b");
  var L0 = 5 + (bw[0] % 4);
  var L = L0;
  if (settings && typeof settings.bd === "number") L = settings.bd >= 3
    ? Math.max(3, Math.min(14, Math.round(settings.bd)))
    : Math.max(4, Math.min(10, Math.round(L0 * settings.bd)));
  var lines = [];
  for (var li = 0; li < L; li++) {
    var Wb = await nodeWords(seedHex, "b/" + li);
    lines.push({
      mean: (unit(Wb[1]) - 0.5) * FR.D * 0.55,
      dir: (Wb[2] % 2 === 0) ? 1 : -1,
      M: 24 + (Wb[3] % 17),
      phi: unit(Wb[4]) * Math.PI * 2,
      A: (0.30 + 0.70 * unit(Wb[5])) * FR.D * 0.30,
      op: 0.30 + 0.55 * unit(Wb[5]),
      col: CHAN_HEX[li % 3]
    });
  }
  function lineOff(ln, t) {
    return ln.mean + ln.A * Math.sin(ln.dir * 2 * Math.PI * ln.M * t + ln.phi);
  }
  function linePointAt(ln, t) { return frOffsetPt(t, lineOff(ln, t)); }
  var SEG = 48, segPaths = [];
  lines.forEach(function (ln, k) {
    for (var wnd = 0; wnd < SEG; wnd++) {
      var spts2 = [];
      for (var s2 = 0; s2 <= 8; s2++) {
        spts2.push(linePointAt(ln, (wnd + s2 / 8) / SEG));
      }
      var d2 = splineD(spts2, false);
      var p = mkPath(coreLayer, d2, ln.col, 0.5, 0);
      p.style.transition = "stroke-opacity 0.45s ease";
      segPaths.push({ k: k, w: wnd, p: p, op: ln.op * 0.7, lit: false });
    }
  });
  function lightSeg(k, w) {
    for (var i = 0; i < segPaths.length; i++) {
      var sg = segPaths[i];
      if (sg.k === k && sg.w === w && !sg.lit) {
        sg.lit = true;
        sg.p.setAttribute("stroke-opacity", String(sg.op));
      }
    }
  }
  // \u2014\u2014\u2014 Act 2: the corona \u2014\u2014\u2014
  var cw = await nodeWords(seedHex, "c");
  var N0 = 90 + (cw[1] % 40);
  var N = N0;
  if (settings && typeof settings.fd === "number") N = settings.fd >= 5
    ? Math.max(5, Math.min(400, Math.round(settings.fd)))
    : Math.max(24, Math.min(220, Math.round(N0 * settings.fd)));
  var landings = [];
  var restrokes = [];
  // A8 THE ROOTED CORONA: the outer band's line family, fetched
  // once -- each strand opens rooted in this band (below).
  var obI = B - 1, RbO = 34 + obI * 19;
  var WoB = await nodeWords(seedHex, "g/" + obI);
  var LbO = 5 + (WoB[0] % 5), MoB = 42 + (WoB[3] % 42);
  var phi0O = unit(WoB[4]) * Math.PI * 2;
  var bandLinesO = [];
  for (var bj = 0; bj < LbO; bj++) {
    var Wbj = await nodeWords(seedHex, "g/" + obI + "/" + bj);
    bandLinesO.push({
      A: (0.35 + 0.65 * unit(Wbj[5])) * 6.2,
      phi: phi0O + bj * (2 * Math.PI / LbO) + unit(Wbj[4]) * 0.6
    });
  }
  function bandPtO(j, th) {
    var bl = bandLinesO[j];
    var rr = RbO + bl.A * Math.sin(MoB * th + bl.phi);
    return [FR.cx + Math.cos(th) * rr, FR.cy + Math.sin(th) * rr];
  }
  for (var i2 = 0; i2 < N; i2++) {
    var Wc = await nodeWords(seedHex, "c/" + i2);
    var ang = unit(Wc[0]) * Math.PI * 2;
    var r0 = 110 + unit(Wc[1]) * 12;
    var col = CHAN_HEX[Wc[2] % 3];
    var curl = (unit(Wc[7]) - 0.5) * 14;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var sx = FR.cx + ca * r0, sy = FR.cy + sa * r0;
    var ts = [1e9];
    if (ca > 1e-6) ts.push((FR.x1 - FR.cx) / ca);
    if (ca < -1e-6) ts.push((FR.x0 - FR.cx) / ca);
    if (sa > 1e-6) ts.push((FR.y1 - FR.cy) / sa);
    if (sa < -1e-6) ts.push((FR.y0 - FR.cy) / sa);
    var tHit = Math.min.apply(null, ts);
    var mxp = FR.cx + ca * tHit, myp = FR.cy + sa * tHit;
    var wR = FR.x1 - FR.x0, hR = FR.y1 - FR.y0, P = 2 * (wR + hR), ti;
    if (Math.abs(myp - FR.y0) < 0.6) ti = (mxp - FR.x0) / P;
    else if (Math.abs(mxp - FR.x1) < 0.6) ti = (wR + (myp - FR.y0)) / P;
    else if (Math.abs(myp - FR.y1) < 0.6) ti = (wR + hR + (FR.x1 - mxp)) / P;
    else ti = (wR + hR + wR + (FR.y1 - myp)) / P;
    var kStar = 0, best = 1e9;
    for (var lk = 0; lk < L; lk++) {
      var ov = Math.abs(lineOff(lines[lk], ti));
      if (ov < best) { best = ov; kStar = lk; }
    }
    var lnS = lines[kStar];
    // Beam v195 (1): the meeting parameter is refined
    // numerically against the rounded path -- a local search
    // around the analytic estimate, minimizing the distance
    // from the meeting circuit's point to the ray's meeting
    // point -- before the endpoint resolves onto the circuit.
    var bestTi = ti, bestTd = 1e18;
    for (var rt = -24; rt <= 24; rt++) {
      var tt9 = ti + rt * 0.0005;
      var pp9 = linePointAt(lnS, ((tt9 % 1) + 1) % 1);
      var dd9 = (pp9[0] - mxp) * (pp9[0] - mxp) +
        (pp9[1] - myp) * (pp9[1] - myp);
      if (dd9 < bestTd) { bestTd = dd9; bestTi = tt9; }
    }
    ti = ((bestTi % 1) + 1) % 1;
    var ept = linePointAt(lnS, ti);
    // A8: root the strand in the outer band -- it opens by
    // riding the band line nearest its natural start radius
    // for half an undulation, and departs from that line at
    // its own angle. No pointed tip in open field: the turn
    // out of the wiring happens inside the band's own weave,
    // the mirror of the arrival ride into the border.
    var jStar = 0, bestBd = 1e9;
    for (var bk = 0; bk < LbO; bk++) {
      var bpO = bandPtO(bk, ang);
      var bdO = Math.abs(Math.hypot(bpO[0] - FR.cx, bpO[1] - FR.cy) - r0);
      if (bdO < bestBd) { bestBd = bdO; jStar = bk; }
    }
    var ridePts = [];
    var depPt;
    if (pourData) {
      // SIGNA-POUR-1, THE GROWN ROOT (Seneca, Dec 9, 2026): for
      // a pour record the corona grows OUT OF THE WAX -- the
      // strand starts inside the pour at 0.93 of the contour,
      // rides the wax's rim to its angle, and departs from the
      // rim point, continuing unbroken to the border. The root
      // is a growth, not a join. The band ride in the else is
      // the legacy rooting, untouched for earlier records.
      var dRoot = 0.10 + 0.12 * unit(Wc[7]);
      for (var rp2 = 7; rp2 >= 1; rp2--) {
        var thR = ang - dRoot * (rp2 / 7);
        var rR = pourData.rC(thR) * (0.93 + 0.07 * (1 - rp2 / 7));
        ridePts.push([142 + rR * Math.cos(thR),
                      142 + rR * Math.sin(thR)]);
      }
      depPt = [142 + pourData.rC(ang) * Math.cos(ang),
               142 + pourData.rC(ang) * Math.sin(ang)];
    } else {
      var dTh = (Math.PI / MoB) / 7;
      for (var rp = 7; rp >= 1; rp--) {
        ridePts.push(bandPtO(jStar, ang - rp * dTh));
      }
      depPt = bandPtO(jStar, ang);
    }
    sx = depPt[0]; sy = depPt[1];
    var chx = ept[0] - sx, chy = ept[1] - sy;
    var chl = Math.hypot(chx, chy) || 1;
    // SS8.5 THE FIGURE LAW, third construction -- THE CLOTHOID
    // LANDING. (History, measured in Python on the drill seed
    // before building: endpoint tangency was convicted -- the
    // turn compressed into the last pixels; the upstream landing
    // was convicted -- exact at the join, but the approach stayed
    // radial until the last fifth, so the eye still read
    // T-intersections.) The strand's HEADING now rotates across
    // its whole length: theta(u) = phi0 + b + (Delta - b) *
    // smoothstep(u) + d * sin^2(pi u) -- phi0 the chord
    // direction, Delta the turn onto k*'s tangent at the meeting
    // HEADING PROFILE -- a front-loaded easing (e =
    // 1-(1-ss)^1.7) was tried Dec 8, 2026 on PROWL's v12
    // re-judgment and REVERTED the same night, measured: at
    // this figure's gap scale (outer band r<=122, frame at
    // ~133) there is too little open space for a tangential
    // run to exist in -- the open-space tangential run
    // measured ~0 before and after, endpoints identical
    // (max 3.10 to the frame). The visible merge is carried
    // by the landing presence along the weave's span (see
    // THE RUN ALONG THE BRAID below), not by the approach's
    // shape. The plain smoothstep stands.
    // point. (b, d) are solved per strand by a fixed iteration
    // on the mean direction so the integrated path lands on the
    // meeting point; b clamps to a uniform 20-degree departure
    // offset, so the strands leave the seal in one consistent
    // sweep and arrive flowing with the border (measured final
    // headings 0-1 degrees, rotation spread over the whole run).
    // The derived words are unchanged; W7's curl seeds the bump.
    var tiC = Math.min(0.9985, Math.max(0.0015, ti));
    var eA2 = linePointAt(lnS, tiC - 0.0015), eB2 = linePointAt(lnS, tiC + 0.0015);
    var phi1 = Math.atan2(eB2[1] - eA2[1], eB2[0] - eA2[0]);
    var phi0 = Math.atan2(chy, chx);
    var dPhi = Math.atan2(Math.sin(phi1 - phi0), Math.cos(phi1 - phi0));
    var BMAX = 0.349, NSAMP = 48;
    var cb = 0, cd = curl * 0.02;
    for (var it = 0; it < 60; it++) {
      var mvx = 0, mvy = 0;
      for (var mi = 0; mi < NSAMP; mi++) {
        var uu = (mi + 0.5) / NSAMP;
        var ssu = uu * uu * (3 - 2 * uu);
        var thu = phi0 + cb + (dPhi - cb) * ssu +
          cd * Math.pow(Math.sin(Math.PI * uu), 2);
        mvx += Math.cos(thu); mvy += Math.sin(thu);
      }
      var mAng = Math.atan2(mvy, mvx);
      var eAng = Math.atan2(Math.sin(phi0 - mAng), Math.cos(phi0 - mAng));
      if (Math.abs(eAng) < 2e-4) break;
      var step = eAng * 0.5;
      var nb = Math.max(-BMAX, Math.min(BMAX, cb + step));
      cd += (step - (nb - cb)) * (dPhi >= 0 ? 1 : -1) * 1.4;
      cb = nb;
    }
    var mvx2 = 0, mvy2 = 0;
    for (var mj = 0; mj < NSAMP; mj++) {
      var uj = (mj + 0.5) / NSAMP;
      var ssj = uj * uj * (3 - 2 * uj);
      var thj = phi0 + cb + (dPhi - cb) * ssj +
        cd * Math.pow(Math.sin(Math.PI * uj), 2);
      mvx2 += Math.cos(thj); mvy2 += Math.sin(thj);
    }
    var mlen = (Math.hypot(mvx2, mvy2) / NSAMP) || 1;
    var Ltot = chl / mlen;
    var base = [[sx, sy]];
    var px = sx, py = sy;
    for (var si = 1; si <= NSAMP; si++) {
      var us = si / NSAMP;
      var ssm = us * us * (3 - 2 * us);
      var ths = phi0 + cb + (dPhi - cb) * ssm +
        cd * Math.pow(Math.sin(Math.PI * us), 2);
      px += Math.cos(ths) * Ltot / NSAMP;
      py += Math.sin(ths) * Ltot / NSAMP;
      base.push([px, py]);
    }
    // A6: the guilloche wave rides the clothoid base (the words
    // unchanged; A6.1 chord-relative amplitude), its envelope
    // zero at both ends so the start and the join stay exact.
    var und = 2 + (Wc[6] % 3);
    var amp = (0.35 + 0.65 * unit(Wc[5])) * 6.0 * (chl / 130);
    var phiS = unit(Wc[4]) * Math.PI * 2;
    var spts = [];
    for (var sm = 0; sm <= NSAMP; sm++) {
      var tsm = sm / NSAMP;
      var bp = base[sm];
      var bq = base[Math.min(NSAMP, sm + 1)], br = base[Math.max(0, sm - 1)];
      var vx = bq[0] - br[0], vy = bq[1] - br[1];
      var vl = Math.hypot(vx, vy) || 1;
      var offS = amp * Math.sin(2 * Math.PI * und * tsm + phiS) *
        Math.pow(Math.sin(Math.PI * tsm), 0.8);
      spts.push([bp[0] + (-vy / vl) * offS, bp[1] + (vx / vl) * offS]);
    }
    // The final leg: from the circuit point nearest the
    // integrated end, ride k*'s own path into the meeting point,
    // in the strand's ink -- the interweave made literal.
    var endP = base[NSAMP];
    var tNear = ti, bestNd = 1e18;
    for (var nk = 0; nk <= 160; nk++) {
      var tt3 = ti - nk * 0.0002;
      var pp3 = linePointAt(lnS, ((tt3 % 1) + 1) % 1);
      var dd3 = (pp3[0] - endP[0]) * (pp3[0] - endP[0]) +
        (pp3[1] - endP[1]) * (pp3[1] - endP[1]);
      if (dd3 < bestNd) { bestNd = dd3; tNear = tt3; }
    }
    for (var lj = 1; lj <= 10; lj++) {
      var lt2 = tNear + (ti - tNear) * (lj / 10);
      spts.push(linePointAt(lnS, ((lt2 % 1) + 1) % 1));
    }
    // The strand IS the continuous offset curve o(t); it is drawn
    // sampled densely (65 points, Catmull-Rom through them). At the
    // desk's 17-point sampling the wave aliases into zigzags at
    // U = 4 \u2014 four samples per cycle cannot carry a sine, at any
    // interpolation (visual proofs, Dec 8, 2026).
    // A8: the rooted opening -- the band ride leads the strand.
    spts = ridePts.concat(spts);
    var dFil = splineD(spts, false);
    var startF = act2Start + i2 * 18;
    var webF = (settings && typeof settings.web_intensity === "number")
      ? Math.max(0.2, Math.min(2.5, settings.web_intensity)) : 1;
    addAnim(mkPath(coreLayer, dFil, col, 0.5,
      Math.min(1, (0.40 + 0.35 * unit(Wc[5])) * webF)), startF, 520);
    lifeCarriers.push({ d: dFil, col: col, kind: 1, idx: i2 });
    landings.push({ at: startF + 520, k: kStar, w: Math.floor(ti * SEG) % SEG });
    // THE LANDING CORE (Dec 8, 2026, on PROWL's criterion-E
    // conviction of the live figure): the geometry joins --
    // measured, every strand's endpoint sits on its circuit
    // and every weave point lies on-circuit -- but at this
    // surface's scale the hairline (0.42 wide, dim by design)
    // fades against the black before its landing and the
    // weave drowns inside the border's own braid and glow,
    // so the join does not READ at full zoom: strands appear
    // to die in open space. Presentation cure, S6.5 class --
    // no strand path moves: the strand's final stretch (the
    // last approach points + the final-leg ride along k*) is
    // re-stroked at core weight in the strand's own ink,
    // timed with the weave, so the eye can follow the strand
    // INTO the border and along it.
    // Measured after the first landing-core build (Dec 8,
    // 2026): at this surface's sampling the last 16 points
    // span only ~3 units of approach -- a bright tip too
    // short to follow. The presence must cover the whole
    // final approach, where the clothoid runs nearly
    // parallel to the border and the eye loses the hairline
    // under the braid's glow: a mid-weight taper over the
    // last ~40 points, drawn WITH the filament, and the
    // core over the last ~30, timed with the weave. The
    // strand stays a dim hairline across the gap; it gains
    // its presence only as it joins -- the taper is the
    // French curve made visible.
    var dMid = splineD(spts.slice(-40), false);
    addAnim(mkPath(weaveLayer, dMid, col, 0.5, 0.55), startF, 520);
    // THE RUN ALONG THE BRAID (Dec 8, 2026, on PROWL's v12
    // re-judgment): reach is cured, but the landing's SHAPE
    // still reads as a near-90-degree stub wherever the
    // approach is radial (top worst, sides partial) -- only
    // the bottom corners, where strands arrive diagonally,
    // show the sweep. The mechanism is in the construction
    // itself: the clothoid solver drives the strand's end
    // ONTO the meeting point, so the final-leg ride
    // collapses to ~nothing, and the A5 weave -- though it
    // runs the full span along k* -- reads as braid, not as
    // the strand. The cure extends the landing core along
    // the weave's own span: the core now continues past the
    // meeting point along k* for the weave's full two
    // undulations, hugging the circuit's own points, in the
    // strand's ink at core weight -- the strand visibly
    // turns and RUNS ALONG the braid, on every side, the
    // merge the eye can follow. Presentation still: the
    // run occupies exactly the weave's recorded span; no
    // strand path, endpoint, or weave point moves.
    var landPts = spts.slice(-30);
    var spanL = 2 / lnS.M;
    for (var lj2 = 1; lj2 <= 12; lj2++) {
      landPts.push(linePointAt(lnS, ti + spanL * (lj2 / 12)));
    }
    var dLand = splineD(landPts, false);
    addAnim(mkPath(weaveLayer, dLand, col, 0.5, 0.95), startF + 520, 650);
    // A5: the weave \u2014 from the meeting point, two undulations along
    // k*, the offset oscillating across the band at k*'s own rhythm.
    var span = 2 / lnS.M, Aosc = 0.46 * FR.D, wvPts = [];
    for (var s3 = 0; s3 <= 24; s3++) {
      var tw = ti + span * (s3 / 24);
      var offW = lineOff(lnS, tw) +
        Aosc * Math.sin(lnS.dir * 2 * Math.PI * lnS.M * (tw - ti));
      wvPts.push(frOffsetPt(tw % 1, offW));
    }
    var dWv = splineD(wvPts, false);
    addAnim(mkPath(weaveLayer, dWv, col, 0.5, 0.22), startF + 520, 650);
    addAnim(mkPath(weaveLayer, dWv, col, 0.5, 0.6), startF + 520, 650);
    addAnim(mkPath(weaveLayer, dWv, "#ffffff", 0.5, 0.7), startF + 520, 650);
    // A5: at under-crossings the circuit re-strokes over the filament
    // (lobes alternate over/under by t-order; crossings sit at the
    // quarter points of the span; re-stroke +-0.35 undulation).
    for (var xc = 1; xc <= 3; xc++) {
      if (xc % 2 === 0) continue;
      var tc = ti + span * (xc / 4), rsPts = [];
      for (var s4 = 0; s4 <= 6; s4++) {
        var tr = tc - 0.35 / lnS.M + (0.7 / lnS.M) * (s4 / 6);
        rsPts.push(linePointAt(lnS, ((tr % 1) + 1) % 1));
      }
      var dRs = splineD(rsPts, false);
      restrokes.push({ d: dRs, col: lnS.col, op: lnS.op, at: startF + 520 + 500 });
    }
  }
  restrokes.forEach(function (rs) {
    addAnim(mkPath(coreLayer, rs.d, rs.col, 0.5, rs.op), rs.at, 220);
  });
  var sweepStart = act2Start + N * 18 + 650;
  var total = sweepStart + 800;
  anims.forEach(function (a) { total = Math.max(total, a.start + a.dur); });
  var landed = 0, swept = 0;
  // The legend and the center text are STATIC landings:
  // they are appended when the performance finishes (the
  // settle-guard's finish() included), so they land with
  // the settled figure. (Before Dec 9, 2026 these blocks
  // sat after regrow's return statement \u2014 unreachable;
  // the v0.54 relocation is the cure.)
  var staticsLanded = false;
  function landStatics() {
    if (staticsLanded) return;
    staticsLanded = true;
    // THE LEGEND (Beam v195 (3), Dec 8, 2026 -- replaces the
    // straight caption of v194, which lived a day): when the
    // governing record carries seal texts, they render IN the
    // figure as a circular legend around the seal -- line 1 on
    // the top arc, line 2 on the bottom arc running left-to-right
    // under the seal so the letters stand upright, tops toward
    // the seal -- Georgia serif, letter-spacing, frame ink at
    // 0.95, radius following the signer's scale. It lands with
    // the settled figure.
    if (settings && Array.isArray(settings.seal_text) &&
        settings.seal_text.length) {
      var lscale = (typeof settings.scale === "number") ? settings.scale : 1;
      var lR = Math.max(104, Math.min(136, 118 * lscale + 14));
      var lg = document.createElementNS(NS, "g");
      lg.setAttribute("fill", "#c9a45c");
      lg.setAttribute("fill-opacity", "0.95");
      lg.setAttribute("font-family", "Georgia, serif");
      lg.setAttribute("font-size", "11");
      lg.setAttribute("letter-spacing", "2");
      var ldefs = document.createElementNS(NS, "defs");
      function arcPath(id, top) {
        var pa = document.createElementNS(NS, "path");
        pa.setAttribute("id", id);
        var y = FR.cy, x0 = FR.cx - lR, x1 = FR.cx + lR;
        pa.setAttribute("d", "M " + x0 + " " + y + " A " + lR + " " + lR +
          " 0 0 " + (top ? 1 : 0) + " " + x1 + " " + y);
        pa.setAttribute("fill", "none");
        ldefs.appendChild(pa);
      }
      arcPath("legend-top", true);
      arcPath("legend-bottom", false);
      lg.appendChild(ldefs);
      settings.seal_text.slice(0, 2).forEach(function (line, li) {
        var tx = document.createElementNS(NS, "text");
        var tp = document.createElementNS(NS, "textPath");
        tp.setAttribute("href", li === 0 ? "#legend-top" : "#legend-bottom");
        tp.setAttribute("startOffset", "50%");
        tp.setAttribute("text-anchor", "middle");
        tp.textContent = line;
        tx.appendChild(tp);
        lg.appendChild(tx);
      });
      svg.appendChild(lg);
    }
    // THE CENTER TEXT (v2 tranche 3 \u2014 the initials build, Dec 9,
    // 2026; Beam's desk construction, matched): when the governing
    // record carries center_text, the signer's initials stand at
    // the seal's center. THE ENGRAVED CONSTRUCTION (Beam's build,
    // Dec 9, 2026, answering Seneca's conviction that the plain
    // serif read lame): THREE passes inside the same opacity
    // group \u2014 (1) the cut shadow, the glyph at y \u22120.85 in
    // rgba(0,0,0,.8); (2) the light catch, the glyph at y +1.0
    // in rgba(255,240,200,.95); (3) the body at center, fill
    // #57431c, halo stroke rgba(240,220,170,.5) at .6 width,
    // paint-order:stroke. (The strengthened values are the
    // SHIPPED ones \u2014 desk prod v216, PROWL-verified Dec 9, 2026;
    // the first construction's half-pixel offsets read flat at
    // card size.) Same Georgia serif, same font ladder
    // (<=2: 14; 3: 11.5; 4: 9.5), letter-spacing 1.5 \u2014 the desk
    // definition in its 100-unit seal space, scaled here to the
    // figure's 284-unit space (x2.84: offsets \u22122.41 / +2.84,
    // stroke 1.7, sizes 39.8/32.7/27.0, spacing 4.3) and scoped
    // to the record's center presence \u2014 at 0 the initials hide
    // with the center. Presentation only: no derived point moves.
    if (settings && typeof settings.center_text === "string" &&
        settings.center_text) {
      var ct = settings.center_text;
      var ctSize = ct.length <= 2 ? 39.8 : ct.length === 3 ? 32.7
        : ct.length === 4 ? 27.0 : 22.7;
      var cg = document.createElementNS(NS, "g");
      var cto = (typeof settings.center_opacity === "number")
        ? settings.center_opacity : 1;
      cg.setAttribute("opacity", String(cto));
      function ctPass(yOff, fill, stroke, strokeW) {
        var t = document.createElementNS(NS, "text");
        t.setAttribute("x", "142");
        t.setAttribute("y", String(143.7 + yOff));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-family", "Georgia, 'Times New Roman', serif");
        t.setAttribute("font-size", String(ctSize));
        t.setAttribute("letter-spacing", "4.3");
        t.setAttribute("fill", fill);
        if (stroke) {
          t.setAttribute("stroke", stroke);
          t.setAttribute("stroke-width", String(strokeW));
          t.setAttribute("paint-order", "stroke");
        }
        t.textContent = ct;
        return t;
      }
      cg.appendChild(ctPass(-2.41, "rgba(0,0,0,.8)", null, 0));
      cg.appendChild(ctPass(2.84, "rgba(255,240,200,.95)", null, 0));
      cg.appendChild(ctPass(0, "#57431c", "rgba(240,220,170,.5)", 1.7));
      svg.appendChild(cg);
    }
  }
  if (pourLayers) pourDrawOver(pourLayers.opalLayer, pourData);
  return new Promise(function (resolve) {
    var t0 = performance.now(), finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      landStatics();
      startLife(svg, seedHex, lifeCarriers);
      resolve();
    }
    // THE SETTLE-GUARD (Dec 8, 2026): the performance is
    // requestAnimationFrame-driven, and a frame-starved tab (a
    // backgrounded window, a throttled browser) would otherwise
    // hold every strand at its hidden offset forever -- the page
    // complete, the figure a black void. A wall-clock timer
    // force-completes the settled figure: in a live tab the
    // performance finishes first and this never shows; in a
    // starved tab the figure still lands, whole.
    setTimeout(function () {
      if (finished) return;
      halo.setAttribute("opacity", "1");
      for (var j9 = 0; j9 < anims.length; j9++)
        anims[j9].p.style.strokeDashoffset = "0";
      while (landed < landings.length) {
        lightSeg(landings[landed].k, landings[landed].w);
        landed++;
      }
      for (var s9 = 0; s9 < segPaths.length; s9++) {
        if (!segPaths[s9].lit) {
          segPaths[s9].lit = true;
          segPaths[s9].p.setAttribute("stroke-opacity", String(segPaths[s9].op));
        }
      }
      finish();
    }, total + 2500);
    function fr2(now) {
      var t = now - t0, done = true;
      halo.setAttribute("opacity",
        String(Math.min(1, t / (act2Start * 0.9)).toFixed(2)));
      for (var j = 0; j < anims.length; j++) {
        var a = anims[j], pr = (t - a.start) / a.dur;
        if (pr < 0) pr = 0;
        if (pr < 1) done = false;
        var e2 = 1 - Math.pow(1 - Math.min(1, pr), 2);
        a.p.style.strokeDashoffset = String(a.len * (1 - e2));
      }
      while (landed < landings.length && landings[landed].at <= t) {
        lightSeg(landings[landed].k, landings[landed].w);
        landed++;
      }
      if (t >= sweepStart) {
        var target = Math.min(segPaths.length,
          Math.floor((t - sweepStart) / 800 * segPaths.length));
        while (swept < target) {
          var sg = segPaths[swept++];
          if (!sg.lit) {
            sg.lit = true;
            sg.p.setAttribute("stroke-opacity", String(sg.op));
          }
        }
        if (swept < segPaths.length) done = false;
      } else done = false;
      if (!done && t < total + 100) requestAnimationFrame(fr2);
      else finish();
    }
    requestAnimationFrame(fr2);
  });
}

// \u2014\u2014\u2014 THE LIFE (Seneca's Dec 8 ruling, built Dec 9, 2026) \u2014\u2014\u2014
// The settled figure does not sit static: light travels through
// its strings, forever. The seal and the strings are MOTIONLESS \u2014
// no path moves, no opacity pulses. The only motion is a crest
// of light running along a string's own path: a bloom underlay,
// a tinted body, a white-hot core, all three one dash window on
// the string's exact geometry. Each string's phase, rate and
// direction derive from the record's own hash (nodeWords on
// "life/<kind>/<idx>"), so no two strings travel in unison and
// the pattern is the record's, not a decoration. Presence is
// carried by brightness and bloom, never by stroke width \u2014 the
// strings stay spider-web hairlines; the light is what reads.
// The loop dies on its own when the figure is rebuilt (its
// layers leave the document), and rAF stills it in a hidden tab.
async function startLife(svg, seedHex, carriers) {
  var bands = [], strands = [];
  carriers.forEach(function (c) {
    (c.kind === 0 ? bands : strands).push(c);
  });
  var MAXS = 120, picked = [];
  if (strands.length <= MAXS) picked = strands;
  else {
    var step = strands.length / MAXS;
    for (var i = 0; i < strands.length; i += step)
      picked.push(strands[Math.floor(i)]);
  }
  var all = bands.concat(picked);
  var glow = document.createElementNS(NS, "g");
  svg.appendChild(glow);
  var core = document.createElementNS(NS, "g");
  svg.appendChild(core);
  var crests = [];
  for (var ci = 0; ci < all.length; ci++) {
    var c = all[ci];
    var w = await nodeWords(seedHex, "life/" + c.kind + "/" + c.idx);
    function mkCrest(parent, width, op, col) {
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", c.d); p.setAttribute("fill", "none");
      p.setAttribute("stroke", col);
      p.setAttribute("stroke-width", String(width));
      p.setAttribute("stroke-opacity", String(op));
      p.setAttribute("stroke-linecap", "round");
      parent.appendChild(p);
      return p;
    }
    var under = mkCrest(glow, 1.3, 0.10, c.col);
    var tint = mkCrest(core, 0.5, 0.55, c.col);
    var hot = mkCrest(core, 0.55, 0.95, "#ffffff");
    var len = 300;
    try { len = hot.getTotalLength(); } catch (e) {}
    if (!(len > 0)) continue;
    var crestLen = Math.min(len * 0.3, 7 + 9 * unit(w[3]));
    [under, tint, hot].forEach(function (p) {
      p.style.strokeDasharray = crestLen.toFixed(1) + " " +
        (len + crestLen).toFixed(1);
      p.style.strokeDashoffset = "0";
    });
    crests.push({
      ps: [under, tint, hot], len: len, crest: crestLen,
      phase: unit(w[0]),
      rate: (5 + 11 * unit(w[1])) / len * (w[2] % 2 ? 1 : -1)
    });
  }
  if (!crests.length) return;
  var t0 = performance.now();
  function tick(now) {
    if (!core.isConnected) return;
    var t = (now - t0) / 1000;
    for (var k = 0; k < crests.length; k++) {
      var cr = crests[k];
      var u = ((cr.phase + t * cr.rate) % 1 + 1) % 1;
      var s = String((cr.crest - u * (cr.len + cr.crest)).toFixed(1));
      cr.ps[0].style.strokeDashoffset = s;
      cr.ps[1].style.strokeDashoffset = s;
      cr.ps[2].style.strokeDashoffset = s;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

var PERF = null;
function armReplay(perf) {
  PERF = perf;
  el("replay").classList.remove("hidden");
}

async function resolveDigest(hex, verdict) {
  var r = await fetch("/v1/anchors/resolve-digest/" + hex)
    .catch(function () { return null; });
  if (r && r.ok) {
    var j = await r.json();
    location.href = "/verify/" + (j.anchor_id || j.doc_hash);
    return;
  }
  verdict.style.color = "#f87171";
  text(verdict, "No record for this document \u2014 nothing on the ledger " +
    "carries its fingerprint.");
}
function wireArrive() {
  var verdict = el("arrive-verdict");
  async function take(f) {
    if (!f) return;
    verdict.style.color = "#f2f2f2";
    text(verdict, "Reading " + f.name + " in your browser\u2026");
    var h = bytesToHex(await crypto.subtle.digest("SHA-256",
      await f.arrayBuffer()));
    text(verdict, "Loading its record\u2026");
    resolveDigest(h, verdict);
  }
  var drop = el("arrive-drop"), fileInput = el("arrive-file");
  drop.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    if (fileInput.files && fileInput.files[0]) take(fileInput.files[0]);
  });
  ["dragover", "dragenter"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
  });
  drop.addEventListener("drop", function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) take(f);
  });
}

// \u2014\u2014\u2014 FIELD-TEXT BINDING (Dec 9, 2026): the door reads the words \u2014\u2014\u2014
// The record may carry the document's text bound in: per-page
// hashes of the canonical text, chained through the document's
// fingerprint. The door extracts a presented copy's text HERE, in
// the browser (the file never leaves the machine), canonicalizes
// it under the closed six-rule list, and compares page by page.
// Extractor scope, named honestly: FlateDecode streams, literal
// and hex strings, Tj/TJ and the line-break operators, WinAnsi
// plus ToUnicode CMaps merged file-wide \u2014 the class of documents
// the conformance battery proves. Anything outside that class
// reports "could not be re-read identically", never a silent pass.
var WINANSI_HIGH = {
  0x80: 0x20AC, 0x82: 0x201A, 0x83: 0x0192, 0x84: 0x201E,
  0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02C6,
  0x89: 0x2030, 0x8A: 0x0160, 0x8B: 0x2039, 0x8C: 0x0152,
  0x8E: 0x017D, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201C,
  0x94: 0x201D, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02DC, 0x99: 0x2122, 0x9A: 0x0161, 0x9B: 0x203A,
  0x9C: 0x0153, 0x9E: 0x017E, 0x9F: 0x0178
};
function winAnsiByte(b) {
  if (b >= 0x80 && b <= 0x9F && WINANSI_HIGH[b]) return WINANSI_HIGH[b];
  return b;
}
function canonText(s) {
  s = s.normalize("NFC");
  s = s.replace(/\uFB00/g, "ff").replace(/\uFB01/g, "fi")
       .replace(/\uFB02/g, "fl").replace(/\uFB03/g, "ffi")
       .replace(/\uFB04/g, "ffl");
  s = s.replace(/-\\n/g, "");
  s = s.replace(/\\s+([,.;:!?%\\)])/g, "$1").replace(/([\\(])\\s+/g, "$1");
  s = s.replace(/\\s+/g, " ").trim();
  return s;
}
async function inflateBytes(bytes) {
  if (typeof DecompressionStream === "undefined") return null;
  for (var fmt = 0; fmt < 2; fmt++) {
    try {
      var ds = new DecompressionStream(fmt ? "deflate-raw" : "deflate");
      var out = await new Response(
        new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
      return new Uint8Array(out);
    } catch (e) { /* try the next form, then raw */ }
  }
  return null;
}
function latin1(u8) {
  var s = "";
  for (var i = 0; i < u8.length; i += 8192)
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return s;
}
function parseCmap(textStr, map) {
  var sec, m;
  var reC = /beginbfchar([\\s\\S]*?)endbfchar/g;
  while ((sec = reC.exec(textStr))) {
    var re1 = /<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>/g;
    while ((m = re1.exec(sec[1]))) {
      var code = parseInt(m[1], 16), uni = parseInt(m[2], 16);
      if (m[2].length <= 4) map[code] = String.fromCharCode(uni);
      else {
        var cp = "";
        for (var k = 0; k < m[2].length; k += 4)
          cp += String.fromCharCode(parseInt(m[2].substr(k, 4), 16));
        map[code] = cp;
      }
    }
  }
  var reR = /beginbfrange([\\s\\S]*?)endbfrange/g;
  while ((sec = reR.exec(textStr))) {
    var re2 = /<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>\\s*(<([0-9A-Fa-f]+)>|\\[)/g;
    while ((m = re2.exec(sec[1]))) {
      var lo = parseInt(m[1], 16), hi = parseInt(m[2], 16);
      if (m[4]) {
        var base = parseInt(m[4], 16);
        for (var c = lo; c <= hi && c - lo < 4096; c++)
          map[c] = String.fromCharCode(base + (c - lo));
      }
    }
  }
}
function decodeTextBytes(bytes, cmap) {
  // Two-byte codes when the merged ToUnicode map covers them;
  // otherwise WinAnsi bytes. Deterministic for a given file.
  var two = bytes.length >= 2 && bytes.length % 2 === 0;
  if (two) {
    var covered = 0, total = bytes.length / 2;
    for (var i = 0; i < bytes.length; i += 2)
      if (cmap[(bytes[i] << 8) | bytes[i + 1]]) covered++;
    if (total && covered / total >= 0.5) {
      var out2 = "";
      for (var j = 0; j < bytes.length; j += 2) {
        var cd = (bytes[j] << 8) | bytes[j + 1];
        out2 += cmap[cd] ||
          String.fromCharCode(winAnsiByte(bytes[j]),
                              winAnsiByte(bytes[j + 1]));
      }
      return out2;
    }
  }
  var out1 = "";
  for (var q = 0; q < bytes.length; q++)
    out1 += String.fromCharCode(winAnsiByte(bytes[q]));
  return out1;
}
function contentText(streamStr, cmap) {
  var out = [], i = 0, n = streamStr.length, inText = false;
  function readString(pos) {
    var bytes = [];
    if (streamStr[pos] === "(") {
      var depth = 1; pos++;
      while (pos < n && depth > 0) {
        var ch = streamStr[pos];
        if (ch === "\\\\") {
          var nx = streamStr[pos + 1];
          if (nx === "n") { bytes.push(10); pos += 2; }
          else if (nx === "r") { bytes.push(13); pos += 2; }
          else if (nx === "t") { bytes.push(9); pos += 2; }
          else if (nx === "(" || nx === ")" || nx === "\\\\") {
            bytes.push(nx.charCodeAt(0)); pos += 2;
          } else if (nx >= "0" && nx <= "7") {
            var oct = nx, k2 = pos + 2;
            while (k2 < n && k2 < pos + 4 &&
                   streamStr[k2] >= "0" && streamStr[k2] <= "7") {
              oct += streamStr[k2]; k2++;
            }
            bytes.push(parseInt(oct, 8) & 0xFF); pos = k2;
          } else if (nx === "\\n") { pos += 2; }
          else { bytes.push(nx ? nx.charCodeAt(0) : 0); pos += 2; }
        } else if (ch === "(") { depth++; bytes.push(40); pos++; }
        else if (ch === ")") {
          depth--; if (depth > 0) bytes.push(41); pos++;
        } else { bytes.push(ch.charCodeAt(0) & 0xFF); pos++; }
      }
      return { bytes: bytes, next: pos };
    }
    if (streamStr[pos] === "<" && streamStr[pos + 1] !== "<") {
      var end = streamStr.indexOf(">", pos);
      if (end < 0) return { bytes: bytes, next: n };
      var hex = streamStr.slice(pos + 1, end).replace(/\\s+/g, "");
      if (hex.length % 2) hex += "0";
      for (var h = 0; h + 2 <= hex.length; h += 2)
        bytes.push(parseInt(hex.substr(h, 2), 16));
      return { bytes: bytes, next: end + 1 };
    }
    return null;
  }
  var stack = [];
  while (i < n) {
    var c = streamStr[i];
    if (c === "(" || (c === "<" && streamStr[i + 1] !== "<")) {
      var rs = readString(i);
      if (rs) { stack.push({ str: rs.bytes }); i = rs.next; continue; }
    }
    if (c === "[") { stack.push({ arr: true }); i++; continue; }
    if (c === "]") {
      var items = [];
      while (stack.length && !stack[stack.length - 1].arr)
        items.unshift(stack.pop());
      if (stack.length) stack.pop();
      stack.push({ tj: items }); i++; continue;
    }
    var tm = /^[^\\s\\[\\]()<>%\\d\\.\\+\\-][^\\s\\[\\]()<>%]*/.exec(streamStr.slice(i, i + 24));
    var num = /^[+-]?(\\d+\\.?\\d*|\\.\\d+)/.exec(streamStr.slice(i, i + 24));
    if (num && (c === "-" || c === "+" || c === "." || (c >= "0" && c <= "9"))) {
      stack.push({ num: parseFloat(num[0]) }); i += num[0].length; continue;
    }
    if (tm && /[A-Za-z'"*]/.test(c)) {
      var op = tm[0]; i += op.length;
      if (op === "BT") inText = true;
      else if (op === "ET") inText = false;
      else if (inText && op === "Tj") {
        var a = stack.pop();
        if (a && a.str) out.push(decodeTextBytes(a.str, cmap));
      } else if (inText && op === "TJ") {
        var b = stack.pop();
        if (b && b.tj) for (var e = 0; e < b.tj.length; e++) {
          if (b.tj[e].str) out.push(decodeTextBytes(b.tj[e].str, cmap));
          else if (b.tj[e].num !== undefined && b.tj[e].num <= -120)
            out.push(" ");
        }
      } else if (inText && (op === "'" || op === '"')) {
        out.push("\\n");
        var d = stack.pop();
        if (d && d.str) out.push(decodeTextBytes(d.str, cmap));
      } else if (inText && (op === "Td" || op === "TD" || op === "T*")) {
        out.push("\\n");
      } else if (inText && op === "Tm") {
        out.push("\\n");
      }
      if (op !== "Tj" && op !== "TJ") stack.length = 0;
      continue;
    }
    i++;
  }
  return out.join("");
}
async function extractPdfPages(buf) {
  var u8 = new Uint8Array(buf);
  var whole = latin1(u8);
  var cmap = {};
  var contents = [];
  var pos = 0;
  while (pos < whole.length) {
    var sAt = whole.indexOf("stream", pos);
    if (sAt < 0) break;
    if (whole.slice(Math.max(0, sAt - 3), sAt) === "end") {
      pos = sAt + 6; continue;
    }
    var objAt = whole.lastIndexOf("obj", sAt);
    var dict = whole.slice(objAt < 0 ? Math.max(0, sAt - 500) : objAt, sAt);
    var lm = /\\/Length\\s+(\\d+)\\s/.exec(dict) ||
             /\\/Length\\s+(\\d+)$/.exec(dict.replace(/\\s+$/, ""));
    var dataStart = sAt + 6;
    if (whole[dataStart] === "\\r") dataStart++;
    if (whole[dataStart] === "\\n") dataStart++;
    var rawBytes;
    if (lm) {
      var len = parseInt(lm[1], 10);
      rawBytes = u8.subarray(dataStart, dataStart + len);
      pos = dataStart + len;
    } else {
      var eAt = whole.indexOf("endstream", dataStart);
      if (eAt < 0) break;
      rawBytes = u8.subarray(dataStart, eAt);
      pos = eAt + 9;
    }
    var decoded = await inflateBytes(rawBytes);
    var str = latin1(decoded || rawBytes);
    if (str.indexOf("beginbf") >= 0) parseCmap(str, cmap);
    else if (str.indexOf("BT") >= 0 &&
             (str.indexOf(" Tj") >= 0 || str.indexOf(" TJ") >= 0 ||
              str.indexOf("\\nTj") >= 0 || str.indexOf("TJ") >= 0))
      contents.push(str);
  }
  return contents.map(function (cs) { return contentText(cs, cmap); });
}
async function sha256HexUtf8(s) {
  var b = new TextEncoder().encode(s);
  return bytesToHex(await crypto.subtle.digest("SHA-256", b));
}
async function textChainOf(buf, digestHex) {
  var pages = await extractPdfPages(buf);
  var hashes = [], head = null, empty = [];
  for (var i = 0; i < pages.length; i++) {
    var canon = canonText(pages[i]);
    if (!canon) empty.push(i);
    var ph = await sha256HexUtf8(canon);
    hashes.push(ph);
    head = await sha256HexUtf8((head === null ? digestHex : head) +
      "|" + ph);
  }
  return { pages: hashes, head: head, empty: empty, count: pages.length };
}

function wireDoor(digestHex, textBinding) {
  if (!digestHex) return;
  el("door-card").classList.remove("hidden");
  var verdict = el("door-verdict");
  var textVerdict = el("door-text-verdict");
  if (textBinding && textBinding.pages && textBinding.pages.length) {
    textVerdict.classList.remove("hidden");
    var tq = new URLSearchParams(location.search).get("t");
    if (tq) {
      var tok = (textBinding.chain || "").slice(0, tq.length)
        .toLowerCase() === tq.toLowerCase();
      textVerdict.style.color = tok ? "#4ade80" : "#f87171";
      text(textVerdict, tok
        ? "\u2713 The printed code's text mark matches this record."
        : "\u2717 The printed code's text mark does not match this record \u2014 " +
          "the code did not come from this document's signing.");
    } else {
      textVerdict.style.color = "#a8a29e";
      text(textVerdict, "This record also binds the document's words, " +
        "page by page. Drop the same file and the page checks its words " +
        "against the signed text \u2014 any altered word names its page.");
    }
  }
  async function checkText(buf) {
    if (!textBinding || !textBinding.pages) return;
    textVerdict.style.color = "#f2f2f2";
    text(textVerdict, "Reading the words\u2026");
    try {
      var mine = await textChainOf(buf, digestHex);
      var EMPTY_H = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca" +
        "495991b7852b855";
      if (!mine.count || mine.pages.every(function (h) {
          return h === EMPTY_H; })) {
        textVerdict.style.color = "#a8a29e";
        text(textVerdict, "This copy carries no readable words \u2014 it " +
          "reads as a rendered copy of the document, so the words " +
          "cannot be checked from it. Its proofs are the seal code " +
          "and the original file's fingerprint.");
        return;
      }
      if (mine.count !== textBinding.pages.length) {
        textVerdict.style.color = "#f87171";
        text(textVerdict, "\u2717 This copy has " + mine.count + " pages; " +
          "the signed document has " + textBinding.pages.length + ".");
        return;
      }
      for (var pi = 0; pi < mine.pages.length; pi++) {
        if (mine.pages[pi] !== textBinding.pages[pi]) {
          textVerdict.style.color = "#f87171";
          text(textVerdict, "\u2717 Page " + (pi + 1) + "'s words differ " +
            "from the signed document.");
          return;
        }
      }
      if (mine.head !== textBinding.chain) {
        textVerdict.style.color = "#f87171";
        text(textVerdict, "\u2717 The words do not chain to this record.");
        return;
      }
      var note = "";
      if (textBinding.empty && textBinding.empty.length)
        note = " (Page" + (textBinding.empty.length > 1 ? "s " : " ") +
          textBinding.empty.map(function (x) { return x + 1; }).join(", ") +
          " carries no text layer \u2014 bound by the fingerprint instead.)";
      textVerdict.style.color = "#4ade80";
      text(textVerdict, "\u2713 The words on every page are the words " +
        "that were signed." + note);
    } catch (e) {
      textVerdict.style.color = "#f87171";
      text(textVerdict, "\u2717 This copy's words could not be re-read " +
        "identically \u2014 the fingerprint check above is the proof " +
        "for this copy.");
    }
  }
  function show(match, what) {
    verdict.style.color = match ? "#4ade80" : "#f87171";
    text(verdict, match
      ? "\u2713 Match \u2014 " + what + " fingerprint is the fingerprint anchored for " +
        "this document. This is the document the signatures above were penned on."
      : "\u2717 No match \u2014 " + what + " fingerprint differs from the fingerprint " +
        "anchored for this document. That copy is not the document that was signed.");
  }
  async function checkBytes(buf, what) {
    var h = bytesToHex(await crypto.subtle.digest("SHA-256", buf));
    show(h === digestHex, what);
    await checkText(buf);
  }
  var drop = el("drop"), fileInput = el("door-file");
  drop.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", async function () {
    if (fileInput.files && fileInput.files[0]) {
      verdict.style.color = "#f2f2f2";
      text(verdict, "Reading " + fileInput.files[0].name + " in your browser\u2026");
      await checkBytes(await fileInput.files[0].arrayBuffer(), "that file's");
    }
  });
  ["dragover", "dragenter"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
  });
  drop.addEventListener("drop", async function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      verdict.style.color = "#f2f2f2";
      text(verdict, "Reading " + f.name + " in your browser\u2026");
      await checkBytes(await f.arrayBuffer(), "that file's");
    }
  });
  el("door-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var val = (el("door-digest").value || "").trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(val)) {
      verdict.style.color = "#f87171";
      text(verdict, "That doesn't look like a fingerprint \u2014 it should be 64 characters, letters a to f and digits.");
      return;
    }
    show(val === digestHex, "that");
  });
}

async function loadWitness(seq) {
  var card = el("witness-card"), box = el("witness");
  card.classList.remove("hidden");
  var head = document.createElement("p"); head.className = "proof-note";
  text(head, "This is ledger entry \u2116 " + seq + " on the GENNY Core ledger. " +
    "The ledger's head is checkpointed into a public witness log, so its " +
    "history cannot be quietly rewritten later.");
  box.appendChild(head);
  var line = document.createElement("p"); line.className = "proof-note";
  box.appendChild(line);
  try {
    var logText = null;
    try {
      var r0 = await fetch("https://raw.githubusercontent.com/SenecaOne4/genny-core/main/witness/anchor-ledger-log.jsonl");
      if (r0.ok) logText = await r0.text();
    } catch (e0) {}
    if (logText === null) {
      var r1 = await fetch("https://api.github.com/repos/SenecaOne4/genny-core/contents/witness/anchor-ledger-log.jsonl");
      if (!r1.ok) throw new Error("witness fetch");
      var payload = await r1.json();
      logText = atob(String(payload.content || "").replace(/\\s+/g, ""));
    }
    var lines = logText.trim().split("\\n").map(function (s) { return JSON.parse(s); });
    var cover = -1;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].entries >= seq) { cover = i; break; }
    }
    if (cover >= 0) {
      text(line, "Witnessed in public on " + fmtTime(Date.parse(lines[cover].checkpointed_at)) +
        " \u2014 checkpoint \u2116 " + (cover + 1) + ", when the ledger stood at " +
        lines[cover].entries + " entries, this entry among them.");
    } else {
      text(line, "This entry is newer than the latest public checkpoint \u2014 " +
        "it will be carried into the log as the ledger's checkpoints post.");
    }
  } catch (e) {
    text(line, "The public witness log could not be reached from here.");
  }
  var p = document.createElement("p"); p.className = "proof-note";
  var a = document.createElement("a");
  a.href = "https://github.com/SenecaOne4/genny-core/tree/main/witness";
  a.target = "_blank"; a.rel = "noopener";
  text(a, "Read the witness log");
  p.appendChild(a); box.appendChild(p);
}

async function runFold(chain, sceneTicks) {
  var ok = true, prev = chain.doc_digest_sha256;
  if (!prev) return false;
  for (var i = 0; i < chain.signatures.length; i++) {
    var sig = chain.signatures[i];
    var tw = sceneTicks[i];
    if (tw) {
      tw.className = "link tick-work";
      text(tw, "link \u2116 " + sig.doc_seq + " \u2014 recomputing in your browser\u2026");
    }
    await sleep(950);
    var computed = await sha256HexText(prev + "|" + sig.anchor_id);
    var good = computed === sig.doc_hash;
    ok = ok && good;
    var t = sceneTicks[i];
    if (t) {
      t.className = good ? "tick-ok" : "tick-bad";
      text(t, good ? "\u2713 link reproduced in your browser" : "\u2717 link does not reproduce");
    }
    prev = sig.doc_hash;
  }
  return ok;
}

async function main() {
  var id = extractId();
  if (!id) {
    el("lookup").classList.remove("hidden");
    el("arrive-card").classList.remove("hidden");
    el("hero-wrap").classList.add("hidden");
    el("seal-caption").classList.add("hidden");
    // A /verify/<segment> that names nothing usable still
    // deserves the refusal in words (PROWL's lesser finding,
    // Dec 8, 2026): the segment was carried to the door and
    // dropped -- say so, show what was carried, and leave the
    // door open beneath it. The bare door (no segment) keeps
    // the plain invitation.
    var segM = location.pathname.match(/^\\/verify\\/(.+)$/);
    if (segM) {
      el("status").className = "status bad";
      text(el("status"), "No anchor under this code");
      text(el("shortcode"), decodeURIComponent(segM[1]).slice(0, 40));
    } else {
      text(el("status"), "Enter a seal code \u2014 or drop the document below");
    }
    wireArrive();
    return;
  }
  var rec;
  try {
    var r = await fetch("/v1/anchors/" + id + "/public");
    if (r.status === 404) {
      if (/^[a-f0-9]{64}$/.test(id)) {
        var rd = await fetch("/v1/anchors/resolve-digest/" + id)
          .catch(function () { return null; });
        if (rd && rd.ok) {
          var rj = await rd.json();
          location.href = "/verify/" + (rj.anchor_id || rj.doc_hash);
          return;
        }
      }
      el("status").className = "status bad";
      text(el("status"), "No anchor under this code");
      text(el("shortcode"), shortCode(id));
      el("hero-wrap").classList.add("hidden");
      el("seal-caption").classList.add("hidden");
      return;
    }
    if (!r.ok) throw new Error("fetch failed");
    rec = await r.json();
  } catch (e) {
    el("status").className = "status bad";
    text(el("status"), "The ledger could not be reached");
    return;
  }
  var v = rec.verdict || {};
  var allOk = v.hash_recompute_ok && v.linkage_ok;
  el("status").className = "status" + (allOk ? " ok" : " bad");
  text(el("status"), allOk ? "Verified" : "Verification failed");
  var sealHash = rec.doc_hash || rec.anchor_id;
  text(el("shortcode"), shortCode(sealHash));
  var rows = el("rows");
  rows.appendChild(row("Verify address",
    "api.genny.site/verify/" + shortCode(sealHash).replace(" \xB7 ", "-")));
  rows.appendChild(row("Kind", rec.kind));
  if (rec.signer) rows.appendChild(row("Signer", rec.signer.name + " \xB7 " + rec.signer.role));
  if (rec.subject) {
    rows.appendChild(row("Document", rec.subject.doc_title || ""));
    rows.appendChild(row("Reference", rec.subject.doc_id || ""));
  }
  if (rec.area_label) rows.appendChild(row("Area", rec.area_label));
  rows.appendChild(row("Surface", rec.surface));
  rows.appendChild(row("Binding", rec.binding));
  rows.appendChild(row("Signed", fmtTime(rec.occurred_at)));
  rows.appendChild(row("Anchored", fmtTime(rec.issued_at)));
  if (rec.doc_seq) rows.appendChild(row("Signature \u2116", String(rec.doc_seq)));

  if (rec.seq) loadWitness(rec.seq);

  var sceneCard = el("scene-card"), scene = el("scene");
  var proofCard = el("proof-card"), foldBox = el("fold"), verdictBox = el("verdict");
  var chain = null;
  if (rec.kind === "signature" && rec.subject && rec.subject.doc_id) {
    try {
      var cr = await fetch("/v1/anchors/doc/" + encodeURIComponent(rec.surface) +
        "/" + encodeURIComponent(rec.subject.doc_id) + "/public");
      if (cr.ok) chain = await cr.json();
    } catch (e) {}
  }
  var seedHex = rec.figure_seed || rec.doc_hash || rec.anchor_id;
  var govSettings = rec.settings;
  if (chain && chain.signatures && chain.signatures.length) {
    var lastSig = chain.signatures[chain.signatures.length - 1];
    seedHex = lastSig.figure_seed || lastSig.doc_hash;
    if (lastSig.settings) govSettings = lastSig.settings;
    sceneCard.classList.remove("hidden");
    text(el("scene-doc"), chain.doc_title || (rec.subject && rec.subject.doc_title) || "");
    var ticks = [];
    chain.signatures.forEach(function (sig, i) {
      var d = document.createElement("div"); d.className = "sig";
      var who = document.createElement("div"); who.className = "who";
      text(who, sig.signer.name);
      var role = document.createElement("span"); role.className = "role";
      text(role, sig.signer.role); who.appendChild(role); d.appendChild(who);
      var meta = document.createElement("div"); meta.className = "meta";
      text(meta, "penned " + fmtTime(sig.occurred_at) +
        (sig.area_label ? " \xB7 " + sig.area_label : "") +
        " \xB7 signature \u2116 " + sig.doc_seq);
      d.appendChild(meta);
      var lk = document.createElement("div"); lk.className = "link tick-wait";
      text(lk, "link \u2116 " + sig.doc_seq + " \u2014 waiting to recompute");
      d.appendChild(lk); ticks.push(lk);
      scene.appendChild(d);
    });
    proofCard.classList.remove("hidden");
    var intro = document.createElement("p"); intro.className = "proof-note";
    text(intro, "Below, your own browser recomputes this document's running " +
      "hash from its fingerprint, link by link, and regrows the seal's figure " +
      "from the result. Nothing here asks to be believed \u2014 watch it happen.");
    foldBox.appendChild(intro);
    var done = document.createElement("p"); done.className = "proof-note";
    foldBox.appendChild(done);
    async function performChain() {
      var foldOk = await runFold(chain, ticks);
      if (foldOk) {
        done.className = "proof-note";
        text(done, "The document's state hash, reproduced in your browser: " +
          shortCode(seedHex) + " \u2014 the same code the seal above carries.");
      } else {
        done.className = "proof-note tick-bad";
        text(done, "The document chain did not reproduce in your browser.");
      }
      await regrow(seedHex, govSettings);
      text(el("proof-note"), "The figure above was derived in your browser " +
        "from the document's running hash under signa-fractal-1 \u2014 the same " +
        "derivation every verifier runs from the hash, at any zoom.");
    }
    armReplay({ busy: false, run: performChain, reset: function () {
      ticks.forEach(function (tk, i2) {
        tk.className = "link tick-wait";
        text(tk, "link \u2116 " + chain.signatures[i2].doc_seq + " \u2014 waiting to recompute");
      });
      text(done, "");
      text(el("proof-note"), "");
      clearGrowth();
    } });
    wireDoor(chain.doc_digest_sha256, rec.text_page_hashes
      ? { chain: rec.text_chain, pages: rec.text_page_hashes,
          empty: rec.text_empty_pages || [] } : null);
    await performChain();
  } else if (rec.kind === "signature") {
    sceneCard.classList.remove("hidden");
    text(el("scene-doc"), (rec.subject && rec.subject.doc_title) || "");
    var d1 = document.createElement("div"); d1.className = "sig";
    var who1 = document.createElement("div"); who1.className = "who";
    text(who1, rec.signer ? rec.signer.name : "");
    d1.appendChild(who1);
    var meta1 = document.createElement("div"); meta1.className = "meta";
    text(meta1, "penned " + fmtTime(rec.occurred_at) +
      (rec.area_label ? " \xB7 " + rec.area_label : ""));
    d1.appendChild(meta1); scene.appendChild(d1);
    proofCard.classList.remove("hidden");
    var note1 = document.createElement("p"); note1.className = "proof-note";
    text(note1, "This signature stands alone on the ledger \u2014 no document " +
      "chain. Its seal's figure regrows in your browser from the " +
      "signature's own anchor hash, under signa-fractal-1.");
    foldBox.appendChild(note1);
    armReplay({ busy: false, run: async function () {
      await regrow(seedHex, govSettings);
      text(el("proof-note"), "Derived in your browser from the anchor hash \u2014 " +
        "the same derivation every verifier runs.");
    }, reset: function () {
      text(el("proof-note"), "");
      clearGrowth();
    } });
    wireDoor(rec.subject && rec.subject.doc_digest_sha256,
      rec.text_page_hashes
        ? { chain: rec.text_chain, pages: rec.text_page_hashes,
            empty: rec.text_empty_pages || [] } : null);
    await regrow(seedHex, govSettings);
    text(el("proof-note"), "Derived in your browser from the anchor hash \u2014 " +
      "the same derivation every verifier runs.");
  }
  function choicesBlock(rec) {
    var s = rec.settings;
    if (!s) return null;
    var lines = [];
    if (typeof s.scale === "number")
      lines.push("Seal size \u2014 " + Math.round(s.scale * 100) + "% of standard");
    if (typeof s.center_opacity === "number")
      lines.push("Seal center \u2014 " + Math.round(s.center_opacity * 100) + "% presence");
    if (typeof s.filament_opacity === "number")
      lines.push("Filaments \u2014 " + Math.round(s.filament_opacity * 100) + "% presence");
    if (typeof s.fd === "number" && s.fd >= 5)
      lines.push("Filaments \u2014 " + Math.round(s.fd) + " of them, the count he chose");
    if (typeof s.bd === "number" && s.bd >= 3)
      lines.push("Border \u2014 " + Math.round(s.bd) + " circuits, the count he chose");
    if (typeof s.uv_intensity === "number")
      lines.push("Hold-to-the-light \u2014 " + Math.round(s.uv_intensity * 100) + "% strength");
    if (s.paper === "bright")
      lines.push("Paper \u2014 bright white, no darkening");
    else if (s.paper === "ground")
      lines.push("Paper \u2014 the prepared ground");
    if (typeof s.seal_shape === "string" && s.seal_shape !== "disc")
      lines.push("Seal shape \u2014 " + s.seal_shape.replace(/-/g, " "));
    if (typeof s.center_shape === "string" && s.center_shape !== "disc")
      lines.push("Center shape \u2014 " + s.center_shape);
    if (typeof s.center_text === "string" && s.center_text)
      lines.push("Center \u2014 his initials, \\u201C" + s.center_text + "\\u201D");
    if (typeof s.center_finish === "string" && s.center_finish !== "plain")
      lines.push("Center finish \u2014 " + s.center_finish);
    if (typeof s.center_metal === "string" && s.center_metal !== "none")
      lines.push("Center metal \u2014 " + s.center_metal);
    if (typeof s.wax_color === "string" && s.wax_color !== "silver")
      lines.push("Wax \u2014 " + s.wax_color);
    if (Array.isArray(s.license_text) && s.license_text.length)
      s.license_text.forEach(function (t) { lines.push("License \u2014 " + t); });
    if (typeof s.x === "number" && typeof s.y === "number")
      lines.push("Placed by his hand \u2014 " + s.x + "% across, " + s.y + "% down the page");
    if (Array.isArray(s.seal_text) && s.seal_text.length) {
      lines.push("The words around his seal \u2014 \\u201C" + s.seal_text[0] + "\\u201D");
      for (var q = 1; q < s.seal_text.length; q++)
        lines.push("\\u201C" + s.seal_text[q] + "\\u201D");
    }
    if (!lines.length) return null;
    var box = document.createElement("div"); box.className = "sig";
    var h = document.createElement("div"); h.className = "who";
    text(h, "The signer's choices");
    box.appendChild(h);
    lines.forEach(function (ln) {
      var m = document.createElement("div"); m.className = "meta";
      text(m, ln); box.appendChild(m);
    });
    var note = document.createElement("div"); note.className = "meta";
    text(note, "Set before the strike and bound into the record \u2014 what he set is what the seal carries.");
    box.appendChild(note);
    return box;
  }
  var cb = choicesBlock(rec);
  if (cb) { sceneCard.classList.remove("hidden"); scene.appendChild(cb); }
  verdictBox.appendChild(verdictRow("Integrity \u2014 Core", !!v.hash_recompute_ok, "Core recomputed this entry"));
  verdictBox.appendChild(verdictRow("Chain \u2014 Core", !!v.linkage_ok, "Core checked the ledger linkage"));
  verdictBox.appendChild(verdictRow("Position", true, v.head === rec.anchor_id ? "Latest entry on the chain" : "Anchored on the chain"));
  if (chain) proofCard.classList.remove("hidden");
}
el("replay").addEventListener("click", async function () {
  if (!PERF || PERF.busy) return;
  PERF.busy = true;
  PERF.reset();
  await PERF.run();
  PERF.busy = false;
});
el("lookup").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var val = el("code").value || "";
  var m = val.match(/[a-f0-9]{64,128}/i);
  if (m) { location.href = "/verify/" + m[0].toLowerCase(); return; }
  var m2 = val.match(/[a-f0-9]{5}[^a-f0-9]{0,3}[a-f0-9]{5}/i);
  if (m2) location.href = "/verify/" +
    (m2[0].match(/[a-f0-9]/gi) || []).join("").toLowerCase();
});
main();
<\/script>
</body>
</html>
`;
  const shortVerifyMatch = url.pathname.match(
    /^\/verify\/([a-fA-F0-9]{5})[- ]?([a-fA-F0-9]{5})$/
  );
  if ((request.method === "GET" || request.method === "HEAD") && shortVerifyMatch) {
    const code = (shortVerifyMatch[1] + shortVerifyMatch[2]).toLowerCase();
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    const rr = await ledger.fetch(
      new Request(`https://anchor-ledger.internal/resolve-code/${code}`, {
        method: "GET"
      })
    );
    if (rr.ok) {
      const resolved = await rr.json();
      const html = VERIFY_PAGE_HTML.replace(
        "var __resolvedId = null;",
        'var __resolvedId = "' + resolved.anchor_id + '";'
      );
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'; connect-src 'self' https://raw.githubusercontent.com https://api.github.com; base-uri 'none'; frame-ancestors 'none'"
        }
      });
    }
    return new Response(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>No record under this code</title></head><body style="background:#0a0a0c;color:#f2efe9;font-family:Georgia,serif;text-align:center;padding:60px 24px"><h1 style="font-weight:normal">No record under this code</h1><p style="color:#a7a49c;font-family:system-ui">Check the code on the document and try again at <a style="color:#c9a45c" href="/verify">the verify page</a>.</p></body></html>',
      {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" }
      }
    );
  }
  if ((request.method === "GET" || request.method === "HEAD") && (url.pathname === "/verify" || /^\/verify\/[^/]+$/.test(url.pathname))) {
    return new Response(VERIFY_PAGE_HTML, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'; connect-src 'self' https://raw.githubusercontent.com https://api.github.com; base-uri 'none'; frame-ancestors 'none'"
      }
    });
  }
  if (url.pathname === "/v1/anchors" && request.method === "POST") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request("https://anchor-ledger.internal/issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: request.headers.get("Authorization") || ""
        },
        body: await request.text()
      })
    );
  }
  const resolveProxyMatch = url.pathname.match(
    /^\/v1\/anchors\/resolve\/([a-f0-9]{10})$/
  );
  if (resolveProxyMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(
        `https://anchor-ledger.internal/resolve-code/${resolveProxyMatch[1]}`,
        { method: "GET" }
      )
    );
  }
  const resolveDigestProxyMatch = url.pathname.match(
    /^\/v1\/anchors\/resolve-digest\/([a-f0-9]{64})$/
  );
  if (resolveDigestProxyMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(
        `https://anchor-ledger.internal/resolve-digest/${resolveDigestProxyMatch[1]}`,
        { method: "GET" }
      )
    );
  }
  const anchorPublicMatch = url.pathname.match(
    /^\/v1\/anchors\/([a-f0-9]{64,128})\/public$/
  );
  if (anchorPublicMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(
        `https://anchor-ledger.internal/anchors/${anchorPublicMatch[1]}/public`,
        { method: "GET" }
      )
    );
  }
  const anchorMatch = url.pathname.match(/^\/v1\/anchors\/([a-f0-9]{64,128})$/);
  if (anchorMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(`https://anchor-ledger.internal/anchors/${anchorMatch[1]}`, {
        method: "GET",
        headers: {
          Authorization: request.headers.get("Authorization") || ""
        }
      })
    );
  }
  if (url.pathname === "/v1/admin/anchors/credentials" && request.method === "POST") {
    await requireRoot(request, env);
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request("https://anchor-ledger.internal/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await request.text()
      })
    );
  }
  const anchorDocPublicMatch = url.pathname.match(
    /^\/v1\/anchors\/doc\/([^/]+)\/(.+)\/public$/
  );
  if (anchorDocPublicMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(
        `https://anchor-ledger.internal/doc/${anchorDocPublicMatch[1]}/${anchorDocPublicMatch[2]}/public`,
        { method: "GET" }
      )
    );
  }
  const anchorDocMatch = url.pathname.match(
    /^\/v1\/anchors\/doc\/([^/]+)\/(.+)$/
  );
  if (anchorDocMatch && request.method === "GET") {
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(
        `https://anchor-ledger.internal/doc/${anchorDocMatch[1]}/${anchorDocMatch[2]}`,
        {
          method: "GET",
          headers: { Authorization: request.headers.get("Authorization") || "" }
        }
      )
    );
  }
  if (url.pathname === "/v1/admin/anchors/checkpoint" && request.method === "POST") {
    await requireRoot(request, env);
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request("https://anchor-ledger.internal/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await request.text()
      })
    );
  }
  if (url.pathname === "/v1/admin/anchors/export" && request.method === "GET") {
    await requireRoot(request, env);
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request(`https://anchor-ledger.internal/export${url.search}`, {
        method: "GET"
      })
    );
  }
  if (url.pathname === "/v1/admin/anchors/credentials/revoke" && request.method === "POST") {
    await requireRoot(request, env);
    const ledger = env.ANCHOR_LEDGER.getByName("canonical");
    return ledger.fetch(
      new Request("https://anchor-ledger.internal/credentials/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await request.text()
      })
    );
  }
  return jsonResponse({ error: "not_found" }, 404);
}
__name(routeRequest, "routeRequest");
var index_default = {
  async fetch(request, env) {
    const url0 = new URL(request.url);
    if ((request.method === "GET" || request.method === "HEAD") && url0.pathname === "/seal-master.png") {
      return new Response(request.method === "HEAD" ? null : SEAL_MASTER_PNG, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
    try {
      const response = await routeRequest(request, env);
      return withSecurityHeaders(response, request);
    } catch (error) {
      if (error instanceof HttpError) {
        return withSecurityHeaders(
          jsonResponse({ error: error.code, message: error.message }, error.status),
          request
        );
      }
      console.error("Worker error", error);
      return withSecurityHeaders(
        jsonResponse({ error: "internal_error", message: "GENNY network gateway encountered an error." }, 500),
        request
      );
    }
  }
};
export {
  AnchorLedgerObject,
  IdentityObject,
  IdentityRegistryObject,
  index_default as default
};
//# sourceMappingURL=index.js.map
