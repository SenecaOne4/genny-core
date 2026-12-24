import crypto from "node:crypto";

function b64urlDecode(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Buffer.from(s, "base64");
}

function arg(name) {
  const i = process.argv.indexOf(name);
  if (i === -1 || !process.argv[i + 1]) throw new Error(`Missing ${name}`);
  return process.argv[i + 1];
}

const token = arg("--assertion");
const expectedIdentity = arg("--identity");
const expectedCapability = arg("--capability");
const minimumAal = Number(arg("--min-aal"));

const issuer = "https://gennyauth.site";
const audience = "genny-core";

const [h, p, s] = token.split(".");
if (!h || !p || !s) throw new Error("Malformed assertion");

const header = JSON.parse(b64urlDecode(h));
const payload = JSON.parse(b64urlDecode(p));

if (header.alg !== "ES256") throw new Error("Invalid algorithm");
if (!header.kid) throw new Error("Missing kid");

const jwksRes = await fetch(`${issuer}/.well-known/jwks.json`);
if (!jwksRes.ok) throw new Error(`JWKS fetch failed: ${jwksRes.status}`);

const jwks = await jwksRes.json();
const jwk = jwks.keys?.find(k => k.kid === header.kid);
if (!jwk) throw new Error("Unknown signing key");

const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });

const validSignature = crypto.verify(
  "sha256",
  Buffer.from(`${h}.${p}`),
  { key: publicKey, dsaEncoding: "ieee-p1363" },
  b64urlDecode(s)
);

if (!validSignature) throw new Error("INVALID SIGNATURE");

const now = Math.floor(Date.now() / 1000);

if (payload.iss !== issuer) throw new Error("Invalid issuer");
if (payload.aud !== audience) throw new Error("Invalid audience");
if (payload.nbf && now < payload.nbf) throw new Error("Assertion not active");
if (!payload.exp || now >= payload.exp) throw new Error("Assertion expired");
if (payload.identity_scope !== expectedIdentity) throw new Error("Identity scope mismatch");
if (!payload.capabilities?.includes(expectedCapability)) throw new Error("Capability denied");
if (!Number.isFinite(payload.aal) || payload.aal < minimumAal) {
  throw new Error("Insufficient assurance level");
}

console.log(JSON.stringify({
  verified: true,
  sub: payload.sub,
  sid: payload.sid,
  did: payload.did,
  jti: payload.jti,
  provenance: payload.provenance,
  aal: payload.aal,
  identity_scope: payload.identity_scope,
  capability: expectedCapability,
  iss: payload.iss,
  aud: payload.aud,
  iat: payload.iat,
  nbf: payload.nbf,
  exp: payload.exp
}));
