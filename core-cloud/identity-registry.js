/*
 * GENNY Core — Identity Registry (showcase excerpt)
 *
 * Excerpted from the GENNY Core Worker (core-cloud/src/index.js) for the
 * genny-core showcase repository. The full Worker is not published.
 *
 * What is here: the IdentityRegistryObject Durable Object — the canonical
 * registry of identities, with register / reserve / release / lookup —
 * the worker-side registration driver, and the four public routes that
 * expose reserve, release, and reservation lookup. A small set of shared
 * helpers the registry code depends on is included so the excerpt reads
 * standalone.
 *
 * What is not here: the per-identity object (memory, context, events),
 * the GENNYAuth assertion verification machinery (its functions are
 * called below but not included), every non-registry route, and all
 * deployment configuration.
 */

import { DurableObject } from "cloudflare:workers";

// --- Shared helpers the registry code depends on (verbatim) ---

const NETWORK_VERSION = "0.1.0";

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-GENNY-Network-Version": NETWORK_VERSION,
};

class HttpError extends Error {
  constructor(status, message, code = "request_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function jsonResponse(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function nowIso() {
  return new Date().toISOString();
}

function validateIdentityId(identityId) {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(identityId)) {
    throw new HttpError(400, "Invalid identity identifier.", "invalid_identity_id");
  }
  return identityId;
}

async function parseJsonRequest(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (_error) {
    throw new HttpError(400, "Request body must be valid JSON.", "invalid_json");
  }
}

// --- The Identity Registry (verbatim) ---

export class IdentityRegistryObject extends DurableObject {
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
        "invalid_identity_created_at",
      );
    }

    const existing = this.sql.exec(
      `SELECT identity_id, created_at
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId,
    ).toArray()[0];

    if (existing && existing.created_at !== createdAt) {
      throw new HttpError(
        409,
        "Identity registry creation time conflicts with canonical identity metadata.",
        "identity_registry_created_at_conflict",
      );
    }

    const timestamp = nowIso();

    if (existing) {
      this.sql.exec(
        `UPDATE identities
         SET updated_at = ?
         WHERE identity_id = ?`,
        timestamp,
        identityId,
      );
    } else {
      this.sql.exec(
        `INSERT INTO identities(identity_id, created_at, updated_at)
         VALUES (?, ?, ?)`,
        identityId,
        createdAt,
        timestamp,
      );
    }

    return {
      registered: true,
      idempotent_replay: Boolean(existing),
      identity_id: identityId,
      created_at: createdAt,
    };
  }

  reserve(body) {
    const identityId = validateIdentityId(body?.identity_id);
    const applicationPrincipalId =
      String(body?.application_principal_id || "").trim();
    const federationContext =
      String(body?.federation_context || "").trim();

    if (
      !applicationPrincipalId ||
      applicationPrincipalId === "*" ||
      applicationPrincipalId.length > 160
    ) {
      throw new HttpError(
        400,
        "Explicit application principal is required.",
        "invalid_application_principal",
      );
    }

    if (
      !federationContext ||
      federationContext === "*" ||
      federationContext.length > 120
    ) {
      throw new HttpError(
        400,
        "Explicit federation context is required.",
        "invalid_federation_context",
      );
    }

    const identity = this.sql.exec(
      `SELECT identity_id
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId,
    ).toArray()[0];

    if (!identity) {
      throw new HttpError(
        404,
        "Identity is not present in the canonical registry.",
        "identity_not_registered",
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
      federationContext,
    ).toArray()[0];

    if (existing) {
      return {
        reserved: true,
        idempotent_replay: true,
        ...existing,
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
      timestamp,
    );

    return {
      reserved: true,
      idempotent_replay: false,
      reservation_id: reservationId,
      identity_id: identityId,
      application_principal_id: applicationPrincipalId,
      federation_context: federationContext,
      created_at: timestamp,
      updated_at: timestamp,
    };
  }

  release(body) {
    const identityId = validateIdentityId(body?.identity_id);
    const reservationId = String(body?.reservation_id || "").trim();

    if (!reservationId || reservationId.length > 160) {
      throw new HttpError(
        400,
        "Reservation identifier is required.",
        "invalid_reservation_id",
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
      identityId,
    ).toArray()[0];

    if (!existing) {
      throw new HttpError(
        404,
        "Identity reservation was not found.",
        "identity_reservation_not_found",
      );
    }

    if (existing.released_at) {
      return {
        released: true,
        idempotent_replay: true,
        ...existing,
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
      identityId,
    );

    return {
      released: true,
      idempotent_replay: false,
      ...existing,
      updated_at: timestamp,
      released_at: timestamp,
    };
  }

  reservations(identityId) {
    identityId = validateIdentityId(identityId);

    const identity = this.sql.exec(
      `SELECT identity_id, created_at, updated_at
       FROM identities
       WHERE identity_id = ?
       LIMIT 1`,
      identityId,
    ).toArray()[0];

    if (!identity) {
      throw new HttpError(
        404,
        "Identity is not present in the canonical registry.",
        "identity_not_registered",
      );
    }

    const reservations = this.sql.exec(
      `SELECT reservation_id, identity_id, application_principal_id,
              federation_context, created_at, updated_at, released_at
       FROM identity_reservations
       WHERE identity_id = ?
       ORDER BY created_at, reservation_id`,
      identityId,
    ).toArray();

    return {
      identity,
      reservations,
    };
  }

  list() {
    return this.sql.exec(
      `SELECT identity_id, created_at, updated_at
       FROM identities
       ORDER BY created_at, identity_id`,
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
          this.reservations(url.searchParams.get("identity_id")),
        );
      }

      return jsonResponse({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse(
          { error: error.code, message: error.message },
          error.status,
        );
      }
      console.error("IdentityRegistryObject error", error);
      return jsonResponse(
        { error: "internal_error", message: "GENNY identity registry encountered an error." },
        500,
      );
    }
  }
}

// --- Registration driver (verbatim) ---
// Reads the identity's canonical metadata from its per-identity object
// and records the identity in the registry.

async function registerCanonicalIdentity(env, identityStub, identityId) {
  const metadataResponse = await identityStub.fetch(
    new Request("https://identity.internal/admin/registry-metadata", {
      method: "GET",
    }),
  );

  if (!metadataResponse.ok) {
    if (metadataResponse.status === 404) {
      throw new HttpError(
        404,
        "Identity is not initialized.",
        "identity_not_initialized",
      );
    }
    throw new HttpError(
      503,
      "GENNY canonical identity metadata unavailable.",
      "identity_metadata_unavailable",
    );
  }

  const metadata = await metadataResponse.json();
  if (
    metadata.identity_id !== identityId ||
    typeof metadata.created_at !== "string" ||
    !metadata.created_at
  ) {
    throw new HttpError(
      409,
      "Canonical identity metadata does not match the requested identity.",
      "identity_metadata_mismatch",
    );
  }

  const registry = env.IDENTITY_REGISTRY.getByName("canonical");
  const registryResponse = await registry.fetch(
    new Request("https://identity-registry.internal/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identity_id: identityId,
        created_at: metadata.created_at,
      }),
    }),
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
      registryResult.error || "identity_registry_registration_failed",
    );
  }

  return registryResult;
}

// --- The registry routes (verbatim branches from routeRequest()) ---
// In the Worker these branches run inside the main router and fall
// through to further routes when they do not match; the fall-through
// and the remaining routes are elided here. Every registry route is
// gated by a GENNYAuth assertion via requireDirectGennyAssertion(),
// which is called but not included in this excerpt.

async function registryRoutes(request, env) {
  const url = new URL(request.url);

  const authorityReservationReleaseMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/reservations\/([^/]+)$/,
  );
  if (authorityReservationReleaseMatch && request.method === "DELETE") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationReleaseMatch[1]),
    );
    const reservationId = decodeURIComponent(
      authorityReservationReleaseMatch[2],
    );

    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "revoke.authority",
    );

    const registry = env.IDENTITY_REGISTRY.getByName("canonical");
    const releaseResponse = await registry.fetch(
      new Request("https://identity-registry.internal/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identity_id: identityId,
          reservation_id: reservationId,
        }),
      }),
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
        release.error || "identity_reservation_release_failed",
      );
    }

    return jsonResponse({
      status: "ok",
      release,
      authority_state: "not_revoked_by_reservation_release",
    });
  }

  const authorityReservationMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/reservations$/,
  );
  if (authorityReservationMatch && request.method === "GET") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationMatch[1]),
    );

    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin",
    );

    const registry = env.IDENTITY_REGISTRY.getByName("canonical");
    return registry.fetch(
      new Request(
        `https://identity-registry.internal/reservations?identity_id=${encodeURIComponent(identityId)}`,
        { method: "GET" },
      ),
    );
  }

  if (authorityReservationMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityReservationMatch[1]),
    );

    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "delegate.authority",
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
          federation_context: body?.federation_context,
        }),
      }),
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
        reservation.error || "identity_reservation_failed",
      );
    }

    return jsonResponse({
      status: "ok",
      reservation,
      authority_state: "not_granted_by_reservation",
    });
  }

  const authorityAdminRegistryMatch = url.pathname.match(
    /^\/v1\/admin\/identities\/([^/]+)\/registry$/,
  );
  if (authorityAdminRegistryMatch && request.method === "POST") {
    const identityId = validateIdentityId(
      decodeURIComponent(authorityAdminRegistryMatch[1]),
    );
    await requireDirectGennyAssertion(
      request,
      env,
      identityId,
      "identity.admin",
    );
    const stub = env.IDENTITIES.getByName(identityId);
    const registryResult = await registerCanonicalIdentity(
      env,
      stub,
      identityId,
    );
    return jsonResponse({
      status: "ok",
      identity_registry: registryResult,
    });
  }


  return null; // no registry route matched — the Worker continues routing
}
