var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var encoder = new TextEncoder();
var html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GENNY Seed Lab</title>
<style>
:root{color-scheme:dark;font-family:system-ui,-apple-system,sans-serif;background:#090f1b;color:#e8edf7}
*{box-sizing:border-box}
body{margin:0}
header{border-bottom:1px solid #27344a;padding:20px max(22px,calc((100vw - 1050px)/2))}
main{max-width:1050px;margin:auto;padding:35px 22px}
h1{font-size:clamp(30px,5vw,48px);margin:8px 0}
h2{font-size:18px}
p{color:#aab8cd;line-height:1.55}
.brand{font-weight:800;letter-spacing:.13em;color:#85b6ff}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px}
.card{background:#131d2d;border:1px solid #2c3c52;border-radius:14px;padding:22px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.value{font-size:28px;font-weight:750;margin-top:8px}
.small{font-size:13px;color:#aab8cd}
button,a.button{border:1px solid #5072a5;border-radius:9px;padding:11px 15px;background:#204374;color:white;text-decoration:none;cursor:pointer}
button:disabled{opacity:.45;cursor:not-allowed}
.status{display:inline-flex;gap:8px;align-items:center;color:#f4c987}
.dot{width:9px;height:9px;background:#dba955;border-radius:50%}
footer{margin-top:28px;color:#8d9fb7;font-size:13px}
@media(max-width:550px){.grid{grid-template-columns:1fr}.top{align-items:flex-start;flex-direction:column}}
</style>
</head>
<body>
<header><div class="top"><span class="brand">GENNY / SEED LAB</span><a class="button" href="/logout">Sign out</a></div></header>
<main>
<div class="small">GENESIS RESEARCH \u2022 SEED-0</div>
<h1>Our own neural network.</h1>
<p>Private training laboratory. Watch real experiments, inspect results, and follow the learning process together.</p>
<div class="card" style="margin:22px 0">
<div class="top"><h2>Local training machine</h2><span class="status"><span class="dot"></span><span id="status">Checking...</span></span></div>
<p id="detail">Waiting for verified machine telemetry.</p>
</div>
<div class="grid">
<div class="card"><div class="small">Trainable parameters</div><div class="value">110,126</div></div>
<div class="card"><div class="small">Training progress</div><div class="value" id="steps">\u2014</div></div>
<div class="card"><div class="small">Training loss</div><div class="value" id="loss">\u2014</div></div>
<div class="card"><div class="small">Validation loss</div><div class="value" id="validation">\u2014</div></div>
</div>
<div class="card" style="margin-top:14px">
<div class="top">
<h2>Actual learning curve</h2>
<span class="small" id="curve-caption">Loading training history...</span>
</div>
<p>Measured prediction error during training. Lower loss means fewer prediction errors on the measured examples.</p>
<div style="display:flex;gap:20px;flex-wrap:wrap;margin-bottom:12px;font-size:13px">
<span style="color:#78b7ff">\u25CF Training loss</span>
<span style="color:#e9b66b">\u25CF Validation loss</span>
</div>
<svg id="learning-curve" viewBox="0 0 660 240"
 style="width:100%;height:auto;display:block"
 role="img" aria-label="Actual training and validation loss over training steps">
<text x="330" y="115" fill="#aab8cd" text-anchor="middle" font-size="14">
Loading verified measurements...
</text>
</svg>
</div>
<div class="card" style="margin-top:14px">
<h2>Training controls</h2>
<p>Remote execution is locked until GENNY Auth capability checks and the Mac training agent are connected.</p>

<div id="seed-training-panel" style="margin-top:14px">
  <label for="seed-training-steps">Training steps (1-3000)</label>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px">
    <input id="seed-training-steps" type="number" min="1" max="3000"
      step="1" value="300" style="width:110px;padding:10px;border-radius:8px">
    <button id="seed-prepare-training" type="button">
      Prepare training request
    </button>
  </div>

  <p class="small" id="seed-training-message" role="status"
    aria-live="polite">
    Training requires an approved GENNY Auth signed action.
    Preparing a request does not start training.
  </p>

  <details id="seed-training-authorization" style="margin-top:12px">
    <summary>GENNY Auth signed training authorization</summary>
    <p class="small">
      First prepare the exact request. GENNY Auth must approve that
      request using the existing scoped authority system.
      Never enter passwords, API keys, or login session tokens here.
    </p>

    <div class="small" style="margin:8px 0">
      Exact request for GENNY Auth:
    </div>
    <pre id="seed-training-intent" style="white-space:pre-wrap;
      overflow-wrap:anywhere;max-height:220px;overflow:auto;
      padding:10px;border:1px solid #7775;border-radius:8px"></pre>

    <label for="seed-training-proof" class="small">
      Approved signed action packet (JSON)
    </label>
    <textarea id="seed-training-proof" rows="5"
      spellcheck="false" autocomplete="off"
      placeholder="Paste only the short-lived GENNY Auth training action packet"
      style="width:100%;box-sizing:border-box;margin-top:8px;
      padding:10px;border-radius:8px"></textarea>

    <button id="seed-submit-training" type="button" disabled
      style="margin-top:10px">
      Start authorized training
    </button>
  </details>

  <div style="margin-top:16px">
    <button id="seed-refresh-training-jobs" type="button">
      Refresh training jobs
    </button>
    <pre id="seed-training-jobs" class="small"
      style="white-space:pre-wrap;overflow-wrap:anywhere;
      max-height:240px;overflow:auto;margin-top:8px"></pre>
  </div>
</div>
</div>
<footer>Genesis signature: Seneca Barrios Garcia IV \u2022 No simulated training metrics</footer>
</main>
<script>

/* GENNY_SEED_BROWSER_TRAINING_UI_V1 */
let seedPreparedIntent = null;
let seedPreparedSteps = null;
let seedIdempotencyKey = null;
let seedSubmitting = false;

function seedMessage(message) {
  document.getElementById('seed-training-message').textContent =
    String(message);
}

function seedTrainingSteps() {
  const steps = Number(
    document.getElementById('seed-training-steps').value
  );
  if (!Number.isInteger(steps) || steps < 1 || steps > 3000) {
    throw Error('Choose between 1 and 3000 whole training steps.');
  }
  return steps;
}

function seedInvalidatePrepared() {
  seedPreparedIntent = null;
  seedPreparedSteps = null;
  seedIdempotencyKey = null;
  document.getElementById('seed-training-intent').textContent = '';
  document.getElementById('seed-submit-training').disabled = true;
  seedMessage('Steps changed. Prepare a new signed training request.');
}

async function seedPrepareTraining() {
  const button = document.getElementById('seed-prepare-training');
  button.disabled = true;
  try {
    const steps = seedTrainingSteps();
    const response = await fetch(
      '/api/training/intent?steps=' + encodeURIComponent(steps),
      {credentials:'same-origin',cache:'no-store'}
    );

    if (response.status === 401) {
      location.href = '/login';
      return;
    }

    const result = await response.json();

    if (!response.ok) {
      throw Error(result.error || 'Training intent unavailable.');
    }

    seedPreparedIntent = result;
    seedPreparedSteps = steps;
    seedIdempotencyKey =
      crypto.randomUUID().replace(/-/g, '');

    document.getElementById('seed-training-intent').textContent =
      JSON.stringify(result, null, 2);

    document.getElementById('seed-training-authorization').open = true;

    seedMessage(
      'Request prepared for ' + steps + ' steps. ' +
      'GENNY Auth signed approval is required before submission.'
    );

    seedUpdateSubmitAvailability();
  } catch (error) {
    seedMessage('Unable to prepare training: ' + error.message);
  } finally {
    button.disabled = false;
  }
}

function seedParseApprovedPacket() {
  const raw = document.getElementById('seed-training-proof').value.trim();

  if (!raw) {
    throw Error('A signed GENNY Auth action packet is required.');
  }

  const parsed = JSON.parse(raw);
  const packet =
    parsed && typeof parsed === 'object' &&
    (parsed.submission || parsed.signed_action || parsed);

  if (!packet || typeof packet !== 'object' ||
      Array.isArray(packet)) {
    throw Error('Invalid signed action packet.');
  }

  const fields = [
    'assertion',
    'identity_scope',
    'target_principal_id',
    'execution_request_id',
    'request_sha256',
    'action_id',
    'parent_assertion'
  ];

  for (const field of fields) {
    if (typeof packet[field] !== 'string' ||
        packet[field].trim().length === 0) {
      throw Error('Signed action packet is missing ' + field + '.');
    }
  }

  if (packet.identity_scope !== 'genny-seed-lab') {
    throw Error('Signed action has the wrong identity scope.');
  }

  if (seedPreparedIntent &&
      seedPreparedIntent.request_sha256 &&
      packet.request_sha256.toLowerCase() !==
      String(seedPreparedIntent.request_sha256).toLowerCase()) {
    throw Error('Signed action does not match the prepared request.');
  }

  return packet;
}

function seedUpdateSubmitAvailability() {
  let ready = false;

  try {
    ready = !!seedPreparedIntent &&
      seedPreparedSteps === seedTrainingSteps() &&
      !!seedIdempotencyKey;

    if (ready) {
      seedParseApprovedPacket();
    }
  } catch (_) {
    ready = false;
  }

  document.getElementById('seed-submit-training').disabled =
    !ready || seedSubmitting;
}

async function seedSubmitTraining() {
  if (seedSubmitting) return;

  seedSubmitting = true;
  seedUpdateSubmitAvailability();

  try {
    if (!seedPreparedIntent ||
        seedPreparedSteps !== seedTrainingSteps()) {
      throw Error('Prepare the exact training request first.');
    }

    const packet = seedParseApprovedPacket();

    const submission = Object.assign({}, packet, {
      model_name: 'genny-seed-0',
      steps: seedPreparedSteps,
      client_idempotency_key: seedIdempotencyKey
    });

    seedMessage('Submitting signed training action...');

    const response = await fetch('/api/training/submit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(submission)
    });

    if (response.status === 401) {
      location.href = '/login';
      return;
    }

    const result = await response.json();

    if (!response.ok) {
      throw Error(
        result.error || result.reason ||
        'GENNY Auth did not approve this training request.'
      );
    }

    document.getElementById('seed-training-proof').value = '';
    seedPreparedIntent = null;
    seedPreparedSteps = null;
    seedIdempotencyKey = null;

    seedMessage(
      'Signed training request accepted. ' +
      'The bounded Mac training agent will process the job.'
    );

    await seedRefreshTrainingJobs();
  } catch (error) {
    seedMessage('Training not started: ' + error.message);
  } finally {
    seedSubmitting = false;
    seedUpdateSubmitAvailability();
  }
}

async function seedRefreshTrainingJobs() {
  const view = document.getElementById('seed-training-jobs');

  try {
    const response = await fetch('/api/training/jobs', {
      credentials:'same-origin',
      cache:'no-store'
    });

    if (response.status === 401) {
      location.href = '/login';
      return;
    }

    const result = await response.json();

    if (!response.ok) {
      throw Error(result.error || 'Job history unavailable.');
    }

    const jobs = Array.isArray(result.jobs) ? result.jobs :
      (Array.isArray(result) ? result : []);

    view.textContent = jobs.length ? jobs.map(function(job) {
      return [
        String(job.job_id || 'Job'),
        String(job.status || 'unknown'),
        String(job.steps || '?') + ' steps'
      ].join(' | ');
    }).join('
') : 'No training jobs submitted yet.';
  } catch (error) {
    view.textContent = 'Training history: ' + error.message;
  }
}

document.getElementById('seed-prepare-training')
  .addEventListener('click', seedPrepareTraining);

document.getElementById('seed-submit-training')
  .addEventListener('click', seedSubmitTraining);

document.getElementById('seed-refresh-training-jobs')
  .addEventListener('click', seedRefreshTrainingJobs);

document.getElementById('seed-training-steps')
  .addEventListener('input', seedInvalidatePrepared);

document.getElementById('seed-training-proof')
  .addEventListener('input', seedUpdateSubmitAvailability);

seedRefreshTrainingJobs();
setInterval(seedRefreshTrainingJobs, 15000);

async function refresh(){
 try{
  const r=await fetch('/api/status',{credentials:'same-origin',cache:'no-store'});
  if(r.status===401){location.href='/login';return}
  if(!r.ok)throw Error('Status unavailable');
  const d=await r.json();
  document.getElementById('status').textContent=d.machine_status;
  document.getElementById('detail').textContent=d.message;
  for(const [id,key] of [['steps','training_steps'],['loss','training_loss'],['validation','validation_loss']]){
   document.getElementById(id).textContent=d[key]??'\u2014';
  }
 }catch(e){document.getElementById('status').textContent='Unavailable'}
}

const seedSvgNS='http://www.w3.org/2000/svg';

function seedSvg(tag,attributes={},content=null){
 const el=document.createElementNS(seedSvgNS,tag);
 for(const [key,value] of Object.entries(attributes))
  el.setAttribute(key,String(value));
 if(content!==null)el.textContent=String(content);
 return el;
}

async function refreshHistory(){
 const caption=document.getElementById('curve-caption');
 const svg=document.getElementById('learning-curve');
 try{
  const response=await fetch('/api/history',{
   credentials:'same-origin',cache:'no-store'
  });
  if(response.status===401){location.href='/login';return}
  if(!response.ok)throw Error('History unavailable');

  const data=await response.json();
  const points=(data.metrics||[]).map(item=>({
   step:Number(item.step),
   train:Number(item.training_loss),
   validation:Number(item.validation_loss)
  })).filter(item=>
   Number.isFinite(item.step)&&
   Number.isFinite(item.train)&&
   Number.isFinite(item.validation)
  );

  if(!points.length){
   caption.textContent='No completed measurements yet';
   return;
  }

  const W=660,H=240,L=52,R=18,T=14,B=37;
  const first=points[0].step;
  const last=points[points.length-1].step;
  const span=Math.max(1,last-first);
  const maximum=Math.max(
   0.1,...points.flatMap(item=>[item.train,item.validation])
  )*1.08;

  const x=step=>L+(step-first)/span*(W-L-R);
  const y=value=>T+(1-value/maximum)*(H-T-B);

  svg.replaceChildren();

  for(let i=0;i<=4;i++){
   const yy=T+i*(H-T-B)/4;
   svg.append(seedSvg('line',{
    x1:L,y1:yy,x2:W-R,y2:yy,
    stroke:'#3b4b62','stroke-width':1
   }));
   svg.append(seedSvg('text',{
    x:L-8,y:yy+4,'text-anchor':'end',
    fill:'#9baec8','font-size':11
   },(maximum*(1-i/4)).toFixed(2)));
  }

  for(const value of [first,last]){
   svg.append(seedSvg('text',{
    x:x(value),y:H-10,
    'text-anchor':'middle',fill:'#9baec8','font-size':12
   },'Step '+value));
  }

  for(const [key,color] of [
   ['train','#78b7ff'],
   ['validation','#e9b66b']
  ]){
   const coords=points.map(point=>
    x(point.step).toFixed(2)+','+y(point[key]).toFixed(2)
   ).join(' ');

   svg.append(seedSvg('polyline',{
    points:coords,fill:'none',stroke:color,
    'stroke-width':3,'stroke-linecap':'round',
    'stroke-linejoin':'round'
   }));

   for(const point of points)
    svg.append(seedSvg('circle',{
     cx:x(point.step),cy:y(point[key]),
     r:3,fill:color
    }));
  }

  const run=data.run||{};
  caption.textContent=String(points.length)+
   ' verified measurements \xB7 '+
   String(run.current_step||last)+' / '+
   String(run.total_steps||last)+' steps';

 }catch(error){
  caption.textContent='Training history temporarily unavailable';
 }
}

refresh();refreshHistory();setInterval(refresh,15000);setInterval(refreshHistory,30000);
<\/script>
</body></html>`;
function response(body, status = 200, headers = {}) {
  const h = new Headers({
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  });
  new Headers(headers).forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") h.append(key, value);
    else h.set(key, value);
  });
  return new Response(body, { status, headers: h });
}
__name(response, "response");
function json(obj, status = 200) {
  return response(JSON.stringify(obj), status, { "content-type": "application/json; charset=utf-8" });
}
__name(json, "json");
function redirect(url, headers = {}) {
  return response(null, 302, { location: url, ...headers });
}
__name(redirect, "redirect");
function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}
__name(randomBytes, "randomBytes");
function b64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64, "b64");
function unb64(s) {
  let x = s.replace(/-/g, "+").replace(/_/g, "/");
  x += "=".repeat((4 - x.length % 4) % 4);
  return Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
}
__name(unb64, "unb64");
async function sha256(s) {
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s))));
}
__name(sha256, "sha256");
async function sign(s, key) {
  const k = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode(s))));
}
__name(sign, "sign");
async function sealed(obj, key) {
  const payload = b64(encoder.encode(JSON.stringify(obj)));
  return payload + "." + await sign(payload, key);
}
__name(sealed, "sealed");
async function unseal(value, key) {
  if (!value || !key) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = value.slice(0, dot), tag = value.slice(dot + 1);
  const expected = await sign(payload, key);
  if (tag.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < tag.length; i++) diff |= tag.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(unb64(payload)));
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}
__name(unseal, "unseal");
function cookie(req, name) {
  const raw = req.headers.get("cookie") || "";
  const part = raw.split(";").map((x) => x.trim()).find((x) => x.startsWith(name + "="));
  return part ? part.slice(name.length + 1) : null;
}
__name(cookie, "cookie");
function setCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}
__name(setCookie, "setCookie");
function clearCookie(name) {
  return setCookie(name, "", 0);
}
__name(clearCookie, "clearCookie");
function envReady(env) {
  return !!(env.OIDC_CLIENT_SECRET && env.SESSION_SIGNING_KEY);
}
__name(envReady, "envReady");
function issuer(env) {
  return (env.OIDC_ISSUER || "https://login.gennyauth.com").replace(/\/$/, "");
}
__name(issuer, "issuer");
async function session(req, env) {
  return unseal(cookie(req, "seed_session"), env.SESSION_SIGNING_KEY);
}
__name(session, "session");
var index_default = {
  async fetch(req, env) {
    try {
      const url = new URL(req.url);
      const path = url.pathname;
      if (path === "/health") {
        return json({ service: "genny-seed-lab", configuration_ready: envReady(env), status: "initialized" });
      }
      if (!envReady(env)) return json({ error: "server_configuration_incomplete" }, 503);
      if (path === "/login") {
        const state = b64(randomBytes(32));
        const verifier = b64(randomBytes(32));
        const nonce = b64(randomBytes(32));
        const pending = await sealed({ state, verifier, nonce, exp: Date.now() + 6e5 }, env.SESSION_SIGNING_KEY);
        const auth = new URL(issuer(env) + "/v1/oidc/authorize");
        auth.searchParams.set("response_type", "code");
        auth.searchParams.set("client_id", env.OIDC_CLIENT_ID);
        auth.searchParams.set("redirect_uri", env.OIDC_REDIRECT_URI);
        auth.searchParams.set("scope", "openid profile email");
        auth.searchParams.set("state", state);
        auth.searchParams.set("nonce", nonce);
        auth.searchParams.set("code_challenge", await sha256(verifier));
        auth.searchParams.set("code_challenge_method", "S256");
        return redirect(auth.toString(), { "set-cookie": setCookie("seed_pending", pending, 600) });
      }
      if (path === "/auth/callback") {
        const pending = await unseal(cookie(req, "seed_pending"), env.SESSION_SIGNING_KEY);
        if (!pending || !url.searchParams.get("state") || url.searchParams.get("state") !== pending.state || !url.searchParams.get("code")) return json({ error: "invalid_oauth_callback" }, 400);
        const form = new URLSearchParams({
          grant_type: "authorization_code",
          code: url.searchParams.get("code"),
          redirect_uri: env.OIDC_REDIRECT_URI,
          client_id: env.OIDC_CLIENT_ID,
          code_verifier: pending.verifier
        });
        const basic = btoa(env.OIDC_CLIENT_ID + ":" + env.OIDC_CLIENT_SECRET);
        const token = await fetch(issuer(env) + "/v1/oidc/token", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "authorization": "Basic " + basic },
          body: form.toString()
        });
        if (!token.ok) return json({ error: "token_exchange_failed" }, 401);
        const credentials = await token.json();
        if (!credentials.access_token) return json({ error: "missing_access_token" }, 401);
        const user = await fetch(issuer(env) + "/v1/oidc/userinfo", {
          headers: { authorization: "Bearer " + credentials.access_token }
        });
        if (!user.ok) return json({ error: "userinfo_failed" }, 401);
        const profile = await user.json();
        if (!profile.sub) return json({ error: "missing_subject" }, 401);
        const email = String(profile.email || "").toLowerCase().trim();
        const allowed2 = String(env.ALLOWED_GOOGLE_EMAILS || "").split(",").map((x) => x.toLowerCase().trim()).filter(Boolean);
        if (!email || profile.email_verified !== true || !allowed2.includes(email)) {
          return json({ error: "account_not_authorized" }, 403);
        }
        const signed = await sealed({
          sub: profile.sub,
          email: profile.email || null,
          exp: Date.now() + 8 * 60 * 60 * 1e3
        }, env.SESSION_SIGNING_KEY);
        const h = new Headers({ location: "/" });
        h.append("set-cookie", setCookie("seed_session", signed, 28800));
        h.append("set-cookie", clearCookie("seed_pending"));
        return new Response(null, { status: 302, headers: h });
      }
      if (path === "/logout") {
        const h = new Headers({ location: "/login" });
        h.append("set-cookie", clearCookie("seed_session"));
        h.append("set-cookie", clearCookie("seed_pending"));
        return new Response(null, { status: 302, headers: h });
      }
      if (path === "/api/agent/heartbeat") {
        if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
        if (!env.DB || !env.SEED_AGENT_TOKEN)
          return json({ error: "agent_not_configured" }, 503);
        const supplied = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
        if (!supplied || supplied.length > 256)
          return json({ error: "unauthorized" }, 401);
        const expected = await sha256(env.SEED_AGENT_TOKEN);
        const actual = await sha256(supplied);
        if (expected.length !== actual.length)
          return json({ error: "unauthorized" }, 401);
        let diff = 0;
        for (let i = 0; i < expected.length; i++)
          diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
        if (diff !== 0) return json({ error: "unauthorized" }, 401);
        let body;
        try {
          body = await req.json();
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (!body || body.machine_id !== "seneca-mac" || !["ready", "training", "idle"].includes(body.status))
          return json({ error: "invalid_heartbeat" }, 400);
        await env.DB.prepare(
          "INSERT INTO seed_machines (machine_id,status,last_seen_at,updated_at) VALUES ('seneca-mac',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(machine_id) DO UPDATE SET status=excluded.status,last_seen_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP"
        ).bind(body.status).run();
        return json({ ok: true, machine_id: "seneca-mac" });
      }
      if (path === "/api/agent/training/claim" || path === "/api/agent/training/finish") {
        if (req.method !== "POST")
          return json({ error: "method_not_allowed" }, 405);
        if (!env.DB || !env.SEED_AGENT_TOKEN)
          return json({ error: "service_unavailable" }, 503);
        const authorization = req.headers.get("authorization") || "";
        const bearer = /^Bearer\s+(\S+)$/i.exec(authorization);
        if (!bearer)
          return json({ error: "unauthorized" }, 401);
        const suppliedDigest = await sha256(bearer[1]);
        const expectedDigest = await sha256(env.SEED_AGENT_TOKEN);
        let difference = suppliedDigest.length ^ expectedDigest.length;
        const maximum = Math.max(
          suppliedDigest.length,
          expectedDigest.length
        );
        for (let i = 0; i < maximum; i++) {
          difference |= (suppliedDigest.charCodeAt(i) || 0) ^ (expectedDigest.charCodeAt(i) || 0);
        }
        if (difference !== 0)
          return json({ error: "unauthorized" }, 401);
        if (path === "/api/agent/training/claim") {
          const candidate = await env.DB.prepare("SELECT job_id,model_name,steps,parent_assertion,auth_execution_request_id,request_sha256 FROM seed_training_jobs WHERE machine_id='seneca-mac' AND parent_assertion IS NOT NULL AND parent_assertion<>'' AND status='queued' AND attempt_count<3 AND auth_verified_at IS NOT NULL AND length(auth_decision_sha256)=64 AND length(request_sha256)=64 ORDER BY requested_at ASC,job_id ASC LIMIT 1").first();
          if (!candidate)
            return json({ ok: true, job: null });
          if (candidate.model_name !== "GENNY Seed-0" || !Number.isInteger(candidate.steps) || candidate.steps < 1 || candidate.steps > 3e3)
            return json({ error: "invalid_queued_job" }, 409);
          const claimed = await env.DB.prepare(
            "UPDATE seed_training_jobs SET status='leased',claimed_by='seneca-mac',lease_expires_at=unixepoch()+1200,attempt_count=attempt_count+1,updated_at=unixepoch() WHERE job_id=? AND status='queued' AND auth_verified_at IS NOT NULL AND attempt_count<3"
          ).bind(candidate.job_id).run();
          if (!claimed.success || Number(claimed.meta?.changes) !== 1)
            return json({ ok: true, job: null, retry: true });
          return json({
            ok: true,
            job: {
              job_id: candidate.job_id,
              model: "GENNY Seed-0",
              steps: candidate.steps
            }
          });
        }
        let submitted;
        try {
          submitted = await req.json();
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        const jobId = String(submitted?.job_id || "");
        const status = String(submitted?.status || "");
        const runId = String(submitted?.run_id || "");
        const failureReason = String(
          submitted?.failure_reason || ""
        ).slice(0, 160);
        if (!/^[A-Za-z0-9_-]{8,100}$/.test(jobId) || !["completed", "failed"].includes(status) || status === "completed" && !/^seed0-[A-Za-z0-9_-]{12,90}$/.test(runId))
          return json({ error: "invalid_completion" }, 400);
        const result = await env.DB.prepare(
          "UPDATE seed_training_jobs SET status=?,result_run_id=?,failure_reason=?,finished_at=unixepoch(),updated_at=unixepoch() WHERE job_id=? AND machine_id='seneca-mac' AND claimed_by='seneca-mac' AND status='leased' AND auth_verified_at IS NOT NULL AND lease_expires_at>=unixepoch()"
        ).bind(
          status,
          status === "completed" ? runId : null,
          status === "failed" ? failureReason : null,
          jobId
        ).run();
        if (!result.success || Number(result.meta?.changes) !== 1)
          return json({ error: "job_not_claimed_or_lease_expired" }, 409);
        return json({ ok: true, job_id: jobId, status });
      }
      const current = await session(req, env);
      const allowed = String(env.ALLOWED_GOOGLE_EMAILS || "").split(",").map((x) => x.toLowerCase().trim()).filter(Boolean);
      if (current && !allowed.includes(String(current.email || "").toLowerCase().trim())) {
        return json({ error: "account_not_authorized" }, 403);
      }
      if (!current) {
        if (path.startsWith("/api/")) return json({ error: "authentication_required" }, 401);
        return redirect("/login");
      }
      if (path === "/api/status") {
        if (!env.DB) return json({ error: "database_unavailable" }, 503);
        const machine = await env.DB.prepare(
          "SELECT machine_id,status,last_seen_at FROM seed_machines WHERE machine_id=?"
        ).bind("seneca-mac").first();
        const run = await env.DB.prepare(
          "SELECT run_id,status,total_steps,current_step,training_loss,validation_loss,updated_at FROM seed_training_runs ORDER BY updated_at DESC LIMIT 1"
        ).first();
        const lastSeen = machine?.last_seen_at ? Date.parse(machine.last_seen_at.replace(" ", "T") + "Z") : NaN;
        const online = Number.isFinite(lastSeen) && Date.now() - lastSeen >= 0 && Date.now() - lastSeen < 9e4;
        return json({
          machine_status: online ? machine.status === "training" ? "Training" : "Online" : "Offline",
          message: online ? "Verified Mac heartbeat received." : "No recent verified Mac heartbeat.",
          last_seen_at: machine?.last_seen_at || null,
          training_steps: run ? String(run.current_step) + " / " + String(run.total_steps) : null,
          training_loss: run?.training_loss ?? null,
          validation_loss: run?.validation_loss ?? null,
          latest_run_status: run?.status || null,
          remote_training_enabled: false
        });
      }
      if (path === "/api/training/intent") {
        if (req.method !== "GET")
          return json({ error: "method_not_allowed" }, 405);
        const steps = Number(url.searchParams.get("steps") || 300);
        if (!Number.isInteger(steps) || steps < 1 || steps > 3e3)
          return json({ error: "invalid_steps" }, 400);
        const action = JSON.stringify({
          kind: "seed.train",
          model: "GENNY Seed-0",
          machine_id: "seneca-mac",
          steps
        });
        const digestBytes = new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(action)
          )
        );
        const actionSha256 = Array.from(
          digestBytes,
          (b) => b.toString(16).padStart(2, "0")
        ).join("");
        return json({
          model: "GENNY Seed-0",
          machine_id: "seneca-mac",
          steps,
          identity_scope: "genny-seed-lab",
          capability: "genny.seed.train",
          tool: "genny-seed.training",
          action,
          action_sha256: actionSha256,
          signed_authorization_required: true,
          browser_training_enabled: false
        });
      }
      if (path === "/api/training/submit") {
        if (req.method !== "POST")
          return json({ error: "method_not_allowed" }, 405);
        if (!env.DB)
          return json({ error: "database_unavailable" }, 503);
        const origin = req.headers.get("origin");
        if (origin !== url.origin)
          return json({ error: "invalid_origin" }, 403);
        if (!(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json"))
          return json({ error: "content_type_required" }, 415);
        const length = Number(req.headers.get("content-length") || 0);
        if (length > 16e3)
          return json({ error: "request_too_large" }, 413);
        let body;
        try {
          const raw = await req.text();
          if (raw.length > 16e3)
            return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw);
          const parentAssertion2 = String(body?.parent_assertion || "").trim();
          const parentExecutionRequestId2 = String(body?.execution_request_id || "").trim();
          const parentRequestSha2562 = String(body?.request_sha256 || "").trim().toLowerCase();
          if (!parentAssertion2 || !parentExecutionRequestId2 || !/^[a-f0-9]{64}$/.test(parentRequestSha2562)) {
            return json({
              error: "invalid_parent_authority_binding"
            }, 403);
          }
        } catch {
          return json({ error: "invalid_json" }, 400);
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          return json({ error: "invalid_request" }, 400);
        const steps = body.steps;
        if (!Number.isInteger(steps) || steps < 1 || steps > 3e3)
          return json({ error: "invalid_steps" }, 400);
        const currentPrincipal = String(current?.sub || "");
        if (!currentPrincipal)
          return json({ error: "principal_binding_unavailable" }, 403);
        const assertion = String(body.assertion || "");
        const idempotencyKey = String(body.client_idempotency_key || "");
        if (assertion.length > 12e3 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(assertion))
          return json({ error: "invalid_signed_assertion" }, 403);
        if (!/^[A-Za-z0-9_-]{16,80}$/.test(idempotencyKey))
          return json({ error: "invalid_idempotency_key" }, 400);
        const action = JSON.stringify({
          kind: "seed.train",
          model: "GENNY Seed-0",
          machine_id: "seneca-mac",
          steps
        });
        async function digestHex(value) {
          const bytes = new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(value)
            )
          );
          return Array.from(
            bytes,
            (b) => b.toString(16).padStart(2, "0")
          ).join("");
        }
        __name(digestHex, "digestHex");
        const actionSha256 = await digestHex(action);
        const expected = {
          identity_scope: String(body.identity_scope || ""),
          target_principal_id: String(body.target_principal_id || ""),
          capability: "genny.seed.train",
          execution_request_id: String(body.execution_request_id || ""),
          request_sha256: String(body.request_sha256 || "").toLowerCase(),
          action_id: String(body.action_id || ""),
          tool: "genny-seed.training",
          action_sha256: actionSha256
        };
        if (expected.identity_scope !== "genny-seed-lab")
          return json({ error: "invalid_training_authority_scope" }, 403);
        if (!expected.identity_scope || expected.identity_scope.length > 128 || !expected.target_principal_id || expected.target_principal_id.length > 128 || !/^[A-Za-z0-9._:-]{8,128}$/.test(
          expected.execution_request_id
        ) || !/^[a-f0-9]{64}$/.test(expected.request_sha256) || !/^[A-Za-z0-9._:-]{8,128}$/.test(
          expected.action_id
        ))
          return json({ error: "invalid_action_binding" }, 400);
        let verification;
        try {
          const headers = {
            "content-type": "application/json",
            "accept": "application/json"
          };
          if (env.GENNY_AUTH_INTROSPECT_TOKEN)
            headers.authorization = "Bearer " + env.GENNY_AUTH_INTROSPECT_TOKEN;
          let parentAuthorization;
          const seedParentIntrospectionFetch = /* @__PURE__ */ __name((url2, options) => {
            if (env.GENNY_AUTH_SERVICE) {
              return env.GENNY_AUTH_SERVICE.fetch(url2, options);
            }
            return fetch(url2, options);
          }, "seedParentIntrospectionFetch");
          try {
            const parentAuthorizationResponse = await seedParentIntrospectionFetch(
              "https://login.gennyauth.com/v1/execution/requests/introspect",
              {
                method: "POST",
                headers: {
                  "content-type": "application/json"
                },
                body: JSON.stringify({
                  assertion: parentAssertion,
                  identity_scope: "genny-seed-lab",
                  target_principal_id: "seneca",
                  capability: "execute.local",
                  execution_request_id: parentExecutionRequestId,
                  request_sha256: parentRequestSha256
                })
              }
            );
            parentAuthorization = await parentAuthorizationResponse.json().catch(() => null);
            if (!parentAuthorizationResponse.ok || !parentAuthorization?.active) {
              return json({
                error: "parent_authorization_not_verified"
              }, 403);
            }
          } catch {
            return json({
              error: "parent_authorization_unavailable"
            }, 503);
          }
          if (parentAuthorization.identity_scope !== "genny-seed-lab" || parentAuthorization.target_principal_id !== "seneca" || parentAuthorization.capability !== "execute.local" || parentAuthorization.execution_request_id !== parentExecutionRequestId || parentAuthorization.request_sha256 !== parentRequestSha256) {
            return json({
              error: "parent_authorization_scope_mismatch"
            }, 403);
          }
          const authResponse = await seedParentIntrospectionFetch(
            "https://login.gennyauth.com/v1/execution/actions/introspect",
            {
              method: "POST",
              headers,
              body: JSON.stringify({
                assertion,
                ...expected
              }),
              signal: AbortSignal.timeout(8e3)
            }
          );
          if (!authResponse.ok)
            return json({ error: "authorization_not_verified" }, 403);
          verification = await authResponse.json();
        } catch {
          return json({ error: "authorization_unavailable" }, 503);
        }
        if (!verification || verification.active !== true || verification.assertion_type !== "execution_action" || verification.initiator_principal_id !== currentPrincipal || verification.target_principal_id !== currentPrincipal || verification.identity_scope !== "genny-seed-lab" || verification.capability !== "genny.seed.train" || !Number.isSafeInteger(verification.exp) || verification.exp * 1e3 <= Date.now())
          return json({ error: "authorization_denied" }, 403);
        for (const [field, value] of Object.entries(expected)) {
          if (verification[field] !== value)
            return json({ error: "authorization_scope_mismatch" }, 403);
        }
        const proofDigest = await digestHex(assertion);
        const jobId = crypto.randomUUID();
        try {
          const result = await env.DB.prepare("INSERT INTO seed_training_jobs (job_id,machine_id,model_name,steps,requested_by_principal,auth_execution_request_id,auth_decision_sha256,request_sha256,client_idempotency_key,status,auth_verified_at,parent_assertion) VALUES (?,'seneca-mac','GENNY Seed-0',?,?,?,?,?,?,'queued',unixepoch(,?))").bind(
            jobId,
            steps,
            currentPrincipal,
            expected.execution_request_id,
            proofDigest,
            expected.request_sha256,
            idempotencyKey,
            parentAssertion
          ).run();
          if (!result.success || Number(result.meta?.changes) !== 1)
            return json({ error: "queue_write_failed" }, 503);
        } catch {
          return json({
            error: "duplicate_authorization_or_request"
          }, 409);
        }
        return json({
          ok: true,
          job_id: jobId,
          status: "queued",
          machine_id: "seneca-mac",
          steps
        }, 202);
      }
      if (path === "/api/training/jobs") {
        if (req.method !== "GET")
          return json({ error: "method_not_allowed" }, 405);
        if (!env.DB)
          return json({ error: "database_unavailable" }, 503);
        const result = await env.DB.prepare(
          "SELECT job_id,model_name,steps,status,requested_at,started_at,finished_at,result_run_id FROM seed_training_jobs WHERE machine_id='seneca-mac' ORDER BY requested_at DESC LIMIT 20"
        ).all();
        return json({ jobs: result.results || [] });
      }
      if (path === "/api/history") {
        if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
        if (!env.DB) return json({ error: "database_unavailable" }, 503);
        const run = await env.DB.prepare(
          "SELECT run_id,model_name,status,current_step,total_steps FROM seed_training_runs ORDER BY updated_at DESC LIMIT 1"
        ).first();
        if (!run) return json({ run: null, metrics: [] });
        const result = await env.DB.prepare(
          "SELECT step,training_loss,validation_loss FROM seed_training_metrics WHERE run_id=? ORDER BY step ASC LIMIT 1200"
        ).bind(run.run_id).all();
        return json({ run, metrics: result?.results || [] });
      }
      if (path === "/api/me") {
        return json({ sub: current.sub, email: current.email, role: "authenticated_viewer" });
      }
      if (req.method !== "GET" && req.method !== "HEAD") return json({ error: "method_not_allowed" }, 405);
      if (path === "/") return response(html, 200, { "content-type": "text/html; charset=utf-8" });
      return json({ error: "not_found" }, 404);
    } catch (e) {
      return json({ error: "internal_error" }, 500);
    }
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
