#!/usr/bin/env python3
"""GENNYAuth security-agent watcher (Sentinel, built 2026-11-23).

Read-only drift watch over the auth path, per the Nov 20, 2026 design
(Daniel Boissonneault's MITM flag). Five monitors:

  M1 zone drift        — SSL mode / TLS floor / HSTS / DNS / Worker routes
                         on gennyauth.com, gennyauth.site, genny.site
  M2 discovery + JWKS  — fingerprint of the issuer's discovery document
                         and signing keys (any change CRITICAL)
  M3 control tables    — oidc_clients / oidc_client_redirects / grants /
                         principals in GENNYAuth D1 (any change CRITICAL:
                         a new client, redirect, or grant is the concrete
                         hijack vector)
  M4 Worker scripts    — sha256 of the gennyauth and genny-core-network
                         script bodies (any change CRITICAL)
  M5 outside-in probes — issuer health + a negative token-endpoint probe;
                         an acceptance or a silent issuer is CRITICAL.
                         A silent issuer is confirmed by re-probe, then by
                         a CONTROL LEG (2026-11-24): non-issuer hosts probed
                         in the same run — if a control answers, the silence
                         is the issuer's (CRITICAL stands); if every control
                         is also unreachable, the failure is the watcher's
                         own outbound path (WARN degraded, issuer unknown)

The watcher NEVER changes auth config. It prints one JSON verdict and
appends one line to auth-watch-log.jsonl beside this script.

Usage:
  python3 auth_watch.py            — compare against the baseline
  python3 auth_watch.py --baseline — (re)write the baseline from live state
"""
import hashlib
import io
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request

HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE_PATH = os.path.join(HERE, "auth-watch-baseline.json")
LOG_PATH = os.path.join(HERE, "auth-watch-log.jsonl")

# Showcase copy: live Cloudflare identifiers are supplied via the
# environment, never hardcoded. Domain names are public facts and stay.
AID = os.environ.get("GENNYAUTH_WATCH_ACCOUNT_ID", "")
AUTH_DB = os.environ.get("GENNYAUTH_WATCH_D1_ID", "")
ZONES = {
    "gennyauth.com": os.environ.get("GENNYAUTH_WATCH_ZONE_GENNYAUTH_COM", ""),
    "gennyauth.site": os.environ.get("GENNYAUTH_WATCH_ZONE_GENNYAUTH_SITE", ""),
    "genny.site": os.environ.get("GENNYAUTH_WATCH_ZONE_GENNY_SITE", ""),
}
ISSUER = "https://login.gennyauth.com"
UA = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
CF = "https://api.cloudflare.com/client/v4"


def cf_api(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = dict(UA)
    if payload is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(CF + path, data=data, method=method, headers=headers)
    add_surrogate_to_request(req, "custom.cloudflare-dns", allowed_hosts=["api.cloudflare.com"])
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode())


def d1(sql):
    out = cf_api("POST", f"/accounts/{AID}/d1/database/{AUTH_DB}/query", {"sql": sql})
    if not out.get("success"):
        raise RuntimeError(f"d1 query failed: {out.get('errors')}")
    return out["result"][0]["results"]


def http(method, url, data=None, headers=None):
    h = dict(UA)
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:
        return 0, f"<unreachable: {e}>"


def canon(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


def fp(obj):
    return hashlib.sha256(canon(obj).encode()).hexdigest()


def script_body(name):
    req = urllib.request.Request(
        f"{CF}/accounts/{AID}/workers/scripts/{name}",
        headers={"User-Agent": "Mozilla/5.0", "Accept": "multipart/form-data"})
    add_surrogate_to_request(req, "custom.cloudflare-dns", allowed_hosts=["api.cloudflare.com"])
    raw = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
    m = re.search(r'name="[^"]+\.js"[^\n]*\n(?:[^\n]*\n)*?\r?\n', raw)
    if not m:
        m = re.search(r"\r?\n\r?\n", raw)
    start = m.end()
    end = raw.rfind("\r\n--")
    return raw[start:end]


def collect():
    state = {}

    zones = {}
    for zname, zid in ZONES.items():
        settings = {}
        for sid in ("ssl", "min_tls_version", "always_use_https", "tls_1_3", "security_header"):
            r = cf_api("GET", f"/zones/{zid}/settings/{sid}")
            settings[sid] = (r.get("result") or {}).get("value")
        dns = cf_api("GET", f"/zones/{zid}/dns_records?per_page=100")
        records = sorted(
            f"{d['name']}|{d['type']}|{d.get('content')}|{d.get('proxied')}"
            for d in (dns.get("result") or []))
        routes = cf_api("GET", f"/zones/{zid}/workers/routes")
        rts = sorted(
            f"{r['pattern']}->{r.get('script')}"
            for r in (routes.get("result") or []))
        zones[zname] = {"settings": settings, "dns": records, "routes": rts}
    state["zones"] = zones

    def fetch_json_doc(path, want_key):
        # One retry on a transient bad read, so a network hiccup never
        # becomes the fingerprint (learned at build: a rate-limit body
        # baselined as the JWKS and fired a false CRITICAL next run).
        for _ in range(2):
            _, body = http("GET", f"{ISSUER}{path}")
            try:
                doc = json.loads(body)
                if want_key in doc:
                    return body, doc
            except Exception:
                pass
        return "<fetch-error>", None

    discovery, _ddoc = fetch_json_doc("/.well-known/openid-configuration", "issuer")
    jwks, jdoc = fetch_json_doc("/.well-known/jwks.json", "keys")
    state["discovery_fetch_ok"] = _ddoc is not None
    state["jwks_fetch_ok"] = jdoc is not None
    state["discovery_fp"] = hashlib.sha256(discovery.encode()).hexdigest()
    state["jwks_fp"] = hashlib.sha256(jwks.encode()).hexdigest()
    state["jwks_kids"] = (sorted(k["kid"] for k in jdoc.get("keys", []))
                          if jdoc else ["<fetch-error>"])

    state["control"] = {
        "oidc_clients": d1("SELECT id, secret_hash, service_principal_id, identity_scope, status FROM oidc_clients ORDER BY id"),
        "oidc_client_redirects": d1("SELECT client_id, redirect_uri, status FROM oidc_client_redirects ORDER BY client_id, redirect_uri"),
        "grants": d1("SELECT id, principal_id, identity_scope, capability, effect, revoked_at FROM grants ORDER BY id"),
        "principals": d1("SELECT id, status FROM principals ORDER BY id"),
    }

    scripts = {}
    for name in ("gennyauth", "genny-core-network"):
        try:
            scripts[name] = hashlib.sha256(script_body(name).encode()).hexdigest()
        except Exception as e:
            scripts[name] = f"<error: {e}>"
    state["scripts"] = scripts

    h_status, h_body = http("GET", f"{ISSUER}/v1/health")
    probe_status, probe_body = http(
        "POST", f"{ISSUER}/v1/oidc/token",
        data=b"grant_type=refresh_token&refresh_token=watcher-negative-probe",
        headers={"Content-Type": "application/x-www-form-urlencoded"})
    probe_error = None
    try:
        probe_error = json.loads(probe_body).get("error")
    except Exception:
        probe_error = "<non-json>"
    state["probes"] = {
        "health_status": h_status,
        "health_ok": '"ok"' in h_body,
        "token_probe_status": probe_status,
        "token_probe_error": probe_error,
    }
    return state


def diff_keys(old, new, path=""):
    out = []
    if isinstance(old, dict) and isinstance(new, dict):
        for k in sorted(set(old) | set(new)):
            if k not in old:
                out.append(f"{path}{k}: added")
            elif k not in new:
                out.append(f"{path}{k}: removed")
            elif old[k] != new[k]:
                out.extend(diff_keys(old[k], new[k], f"{path}{k}."))
    elif isinstance(old, list) and isinstance(new, list):
        so, sn = {canon(x) for x in old}, {canon(x) for x in new}
        for x in sorted(sn - so):
            out.append(f"{path} added: {x[:160]}")
        for x in sorted(so - sn):
            out.append(f"{path} removed: {x[:160]}")
    else:
        out.append(f"{path} changed: {str(old)[:60]} -> {str(new)[:60]}")
    return out


def main():
    now = datetime.now(timezone.utc).isoformat()
    if "--baseline" in sys.argv:
        state = collect()
        doc = {"baselined_at": now,
               "note": "Baseline re-written by Sentinel 2026-11-30, AFTER that day's authorized changes: the batch-2/3 genesis registrations (female-0029..female-0040; 36 owner grants = 12 identities x delegate.authority/identity.admin/revoke.authority, principal seneca) are IN this baseline, not drift. Prior baseline (2026-11-23 build; last rebaseline 2026-11-25, 147 rows) carried the gennyauth root-page deploy + genny-admin-prod OIDC registration the same way.",
               "state": state}
        io.open(BASELINE_PATH, "w", encoding="utf-8").write(json.dumps(doc, indent=1, sort_keys=True))
        print(json.dumps({"status": "BASELINED", "at": now}))
        return 0

    findings = []
    try:
        base = json.load(io.open(BASELINE_PATH, encoding="utf-8"))["state"]
    except Exception as e:
        print(json.dumps({"status": "WARN", "findings": [f"watch degraded: no baseline ({e})"]}))
        return 1
    try:
        cur = collect()
    except Exception as e:
        verdict = {"status": "WARN", "at": now, "findings": [f"watch degraded: collection failed ({e})"]}
        print(json.dumps(verdict))
        with io.open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(verdict) + "\n")
        return 1

    if not cur.get("discovery_fetch_ok", True):
        findings.append(("WARN", "watch degraded: M2 discovery document unreachable from watcher (fetch failed) — not a change"))
    elif cur["discovery_fp"] != base["discovery_fp"]:
        findings.append(("CRITICAL", "M2 discovery document changed"))
    if not cur.get("jwks_fetch_ok", True):
        findings.append(("WARN", "watch degraded: M2 JWKS unreachable from watcher (fetch failed) — not a change"))
    elif cur["jwks_fp"] != base["jwks_fp"]:
        findings.append(("CRITICAL", f"M2 JWKS changed (kids {base.get('jwks_kids')} -> {cur.get('jwks_kids')})"))
    if fp(cur["control"]) != fp(base["control"]):
        for d in diff_keys(base["control"], cur["control"], "M3 "):
            findings.append(("CRITICAL", d))
    for name, h in cur["scripts"].items():
        if isinstance(h, str) and h.startswith("<error"):
            findings.append(("WARN", f"watch degraded: M4 script fetch failed for {name} — not drift"))
        elif h != base["scripts"].get(name):
            findings.append(("CRITICAL", f"M4 Worker script drift: {name}"))
    if fp(cur["zones"]) != fp(base["zones"]):
        for d in diff_keys(base["zones"], cur["zones"], "M1 "):
            sev = "WARN"
            for zname, z in cur["zones"].items():
                s = z["settings"]
                ssl = (s.get("ssl") or {}).get("mode") if isinstance(s.get("ssl"), dict) else s.get("ssl")
                if ssl not in ("strict", "full_strict") or str(s.get("min_tls_version")) in ("1.0", "1.1"):
                    sev = "CRITICAL"
            findings.append((sev, d))
    p, bp = cur["probes"], base["probes"]
    if p["health_status"] != 200 or not p["health_ok"]:
        # One confirmation re-probe before a silent issuer may be called
        # CRITICAL: two VM-side transients on 2026-11-23 (M5 status 0,
        # M2 fetch-error) fired false CRITICALs against a healthy issuer.
        import time as _time
        _time.sleep(20)
        hs2, hb2 = http("GET", f"{ISSUER}/v1/health")
        if hs2 == 200 and '"ok"' in hb2:
            findings.append(("WARN", f"watch degraded: M5 health probe transient (status {p['health_status']}), issuer confirmed up on re-probe"))
        else:
            # Control leg (2026-11-24, Sentinel's named gap): the watcher
            # cannot tell its own broken outbound path from a down issuer
            # by looking at the issuer alone. Probe hosts that are NOT the
            # issuer — the apex landing (a different Worker) and one
            # unrelated reference host. Any control answering proves the
            # path works, so the issuer's silence is real and CRITICAL
            # stands; every control unreachable proves the failure is
            # local to the watcher, so the run degrades to WARN with the
            # issuer's state honestly unknown. (Four false fetch-level
            # alarms on 2026-11-23/24 bought this leg.)
            # Alt-host leg (2026-11-24, second gap, bought by the 21:26Z
            # false CRITICAL): the controls answering does NOT prove the
            # watcher's path to the issuer HOSTNAME is healthy — that run
            # had apex+reference at 200 while login.gennyauth.com failed
            # twice, and the issuer answered 200 from this desk ~90s
            # later. api.gennyauth.com serves the SAME Worker under a
            # different hostname: if it answers, the Worker is up and the
            # silence is per-host path failure on the watcher's side —
            # WARN degraded, never CRITICAL.
            controls = {}
            for cname, curl_ in (("apex", "https://gennyauth.com/"),
                                 ("reference", "https://www.cloudflare.com/")):
                cs, _cb = http("GET", curl_)
                controls[cname] = cs
            alt_status, alt_body = http("GET", "https://api.gennyauth.com/v1/health")
            if alt_status == 200 and '"ok"' in alt_body:
                findings.append(("WARN", f"watch degraded: M5 issuer health probe failed (status {p['health_status']}, re-probe {hs2}) but the same Worker answers 200 at api.gennyauth.com — per-host path failure local to watcher, issuer up"))
            elif any(s != 0 for s in controls.values()):
                # Second-stack leg (2026-11-24, bought by the sim run of
                # the alt-host leg): the watcher's urllib path to BOTH
                # gennyauth Worker hostnames failed in simulation while
                # apex+reference answered and curl from this same VM got
                # 200 from the issuer in 0.3s. Every false M5 alarm on
                # record shares that shape — urllib silent, curl fine.
                # So before any M5 CRITICAL, confirm with a different
                # HTTP stack: curl. Curl answering = the watcher's own
                # client path is the failure (WARN). Both stacks silent
                # while controls answer = issuer-side, CRITICAL stands.
                import subprocess as _sp
                try:
                    _r = _sp.run(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
                                  "-m", "15", "-A", "Mozilla/5.0", f"{ISSUER}/v1/health"],
                                 capture_output=True, text=True, timeout=20)
                    curl_status = int(_r.stdout.strip() or 0)
                except Exception:
                    curl_status = 0
                if curl_status == 200:
                    findings.append(("WARN", f"watch degraded: M5 issuer health probe failed via watcher client (status {p['health_status']}, re-probe {hs2}, alt host {alt_status}) but curl from the same host answers 200 — watcher client-path failure, issuer up"))
                else:
                    findings.append(("CRITICAL", f"M5 issuer health probe failed (status {p['health_status']}, re-probe {hs2}); alt host api.gennyauth.com status {alt_status}; curl confirmation status {curl_status}; control probes answered {controls} — silence is issuer-side"))
            else:
                findings.append(("WARN", f"watch degraded: M5 health probe failed (status {p['health_status']}, re-probe {hs2}) and control probes unreachable {controls} — failure local to watcher path, issuer state unknown"))
    if p["token_probe_status"] != bp["token_probe_status"] or p["token_probe_error"] != bp["token_probe_error"]:
        sev = "CRITICAL" if (p["token_probe_status"] and p["token_probe_status"] < 300) else "WARN"
        findings.append((sev, f"M5 token-endpoint probe changed: {bp['token_probe_status']}/{bp['token_probe_error']} -> {p['token_probe_status']}/{p['token_probe_error']}"))

    status = "CRITICAL" if any(s == "CRITICAL" for s, _ in findings) else ("WARN" if findings else "OK")
    verdict = {"status": status, "at": now, "findings": [f"{s}: {m}" for s, m in findings]}
    print(json.dumps(verdict))
    with io.open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(json.dumps(verdict) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
