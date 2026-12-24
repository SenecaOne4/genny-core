const AUTH_PAGE = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GENNYAuth — Identity & Security for Genny-Core</title>
<meta name="description" content="GENNYAuth is the fail-closed identity and security plane for Genny-Core: OIDC sign-in, synthetic identity authority, one identity across many habitats.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='5' fill='%230e1626'/%3E%3Cpath d='M12 4l6 2.6v4.2c0 3.9-2.5 6.9-6 8.5-3.5-1.6-6-4.6-6-8.5V6.6L12 4z' stroke='%237fb0ff' stroke-width='1.6'/%3E%3Cpath d='M9.2 12l2 2 3.8-3.8' stroke='%2337d67a' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<meta property="og:title" content="GENNYAuth — Identity & Security for Genny-Core">
<meta property="og:description" content="GENNYAuth is the fail-closed identity and security plane for Genny-Core: OIDC sign-in, synthetic identity authority, one identity across many habitats.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://gennyauth.com/">
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box} body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#07090d;color:#e8ecf3}
  .wrap{max-width:880px;margin:0 auto;padding:56px 22px 64px}
  .mark{display:flex;align-items:center;gap:14px}
  .badge{width:46px;height:46px;border-radius:12px;background:linear-gradient(135deg,#0e1626,#12233f);border:1px solid #274a7c;display:flex;align-items:center;justify-content:center}
  .badge svg{display:block}
  h1{font-size:30px;margin:0;letter-spacing:.4px} h1 span{color:#7fb0ff}
  .tag{color:#9fb0c9;margin:6px 0 0;font-size:15px}
  .hero{margin-top:44px}
  .hero h2{font-size:40px;line-height:1.12;margin:0 0 14px}
  .hero p{color:#b9c6da;font-size:17px;line-height:1.6;max-width:640px;margin:0}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:36px}
  .card{background:#0b1017;border:1px solid #1b2637;border-radius:14px;padding:18px}
  .card h3{margin:0 0 8px;font-size:16px;color:#dbe7fa}
  .card p{margin:0;color:#93a5bf;font-size:14px;line-height:1.55}
  .row{display:flex;flex-wrap:wrap;gap:12px;margin-top:38px}
  a.btn{display:inline-block;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px}
  .primary{background:#2f6fed;color:#fff}
  .ghost{border:1px solid #2b3d5c;color:#cfe0f7}
  .status{display:flex;align-items:center;gap:9px;margin-top:42px;color:#8fa3c0;font-size:14px}
  .dot{width:9px;height:9px;border-radius:50%;background:#37d67a;box-shadow:0 0 10px #37d67a}
  footer{margin-top:56px;border-top:1px solid #16202f;padding-top:18px;color:#63748e;font-size:13px;line-height:1.6}
  code{color:#a9c6f5}
</style>
<div class="wrap">
  <div class="mark">
    <div class="badge"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V6l7-3z" stroke="#7fb0ff" stroke-width="1.6"/><path d="M9 12l2.2 2.2L15.4 10" stroke="#37d67a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <div>
      <h1>GENNY<span>Auth</span></h1>
      <p class="tag">Identity &amp; security plane for Genny-Core</p>
    </div>
  </div>
  <div class="hero">
    <h2>One identity.<br>Many habitats. Fail closed.</h2>
    <p>GENNYAuth is the authority layer behind Genny-Core — the system that issues and guards persistent synthetic identities. It provides OpenID Connect sign-in for Genny-Core products, holds the identity authority roots, and refuses by default: if a check cannot pass, the door does not open.</p>
  </div>
  <div class="cards">
    <div class="card"><h3>OIDC sign-in</h3><p>Standards-based OpenID Connect with authorization-code flow and mandatory PKCE. The GENNY Admin door signs in through GENNYAuth today — no passwords stored here, ever.</p></div>
    <div class="card"><h3>Identity authority</h3><p>GENNYAuth roots every Genny-Core identity — including the synthetic identities Genevieve and Mara — and signs the assertions other services trust.</p></div>
    <div class="card"><h3>Hardened edge</h3><p>TLS 1.2+ with strict certificate validation, HSTS, restrictive CAA, managed WAF and DDoS protection, and rate limits on the token endpoints.</p></div>
  </div>
  <div class="row">
    <a class="btn primary" href="https://openpair.site">Continue to OpenPair</a>
    <a class="btn ghost" href="https://login.gennyauth.com/.well-known/openid-configuration">Developer discovery document</a>
    <a class="btn ghost" href="https://api.genny.site">Genny-Core network status</a>
  </div>
  <div class="status"><span class="dot" id="status-dot"></span> <span id="status-text">GENNYAuth is live</span> — issuer <code>https://login.gennyauth.com</code></div>
  <footer>GENNYAuth is part of Genny-Core. This page is the public front door for the auth plane; sign-in itself happens inside each Genny-Core product.<br>© 2026 Genny-Core</footer>
</div>
<script>
  fetch("/healthz")
    .then(function(r){ if(!r.ok) throw new Error("bad"); return r.json(); })
    .then(function(d){ if(!d || d.status !== "ok") throw new Error("bad"); })
    .catch(function(){ var dot=document.getElementById("status-dot"); if(dot){ dot.style.background="#e5534b"; dot.style.boxShadow="0 0 10px #e5534b"; } var t=document.getElementById("status-text"); if(t){ t.textContent="GENNYAuth status check failed"; } });
</script>`;

const CANON_PORTRAIT_UPSTREAM = "https://openpair.site/api/photos/4539751f-ad3c-40e4-8384-5797334d71ba/avatar?t=25ee7309d38bb937ca96afe149ea0884";

const GENNY_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GENNY — Persistent Synthetic Identities</title>
<meta name="description" content="Genny-Core builds persistent synthetic identities — disclosed, verified, and continuous. Genevieve, the first, is Foundry-verified canon.">
<meta property="og:title" content="GENNY — Persistent Synthetic Identities">
<meta property="og:description" content="Disclosed synthetic identities, minted and verified in the Genny-Core Foundry.">
<meta property="og:image" content="https://genny.site/portrait.png">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%230a0a0c'/%3E%3Ctext x='32' y='45' font-family='Georgia,serif' font-size='38' fill='%23c9a45c' text-anchor='middle'%3EG%3C/text%3E%3C/svg%3E">
<link rel="preload" as="image" href="/portrait.png" fetchpriority="high">
<style>
  :root{color-scheme:dark;--ink:#f2efe9;--dim:#a7a49c;--faint:#8a8f98;--gold:#c9a45c;--line:rgba(255,255,255,.08)}
  *{box-sizing:border-box;margin:0}
  html,body{height:100%}
  body{background:#0a0a0c;color:var(--ink);font-family:ui-sans-system,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
  .stage{display:grid;grid-template-columns:minmax(430px,1fr) minmax(0,1.15fr);min-height:100vh}
  .type{display:flex;flex-direction:column;justify-content:space-between;padding:34px 44px 30px;background:#0a0a0c}
  .wordmark{display:flex;justify-content:space-between;align-items:baseline}
  .wordmark .brand{font-size:15px;letter-spacing:.34em;font-weight:600}
  .wordmark .est{font-size:10px;letter-spacing:.22em;color:var(--faint);text-transform:uppercase}
  .mid{max-width:560px}
  .label{font-size:11px;letter-spacing:.24em;text-transform:uppercase;color:var(--gold)}
  h1{font-family:Georgia,"Times New Roman",serif;font-weight:400;font-size:clamp(44px,4.6vw,68px);line-height:1.04;letter-spacing:-.01em;margin:18px 0 22px}
  h1 em{font-style:italic}
  .statement{font-size:16.5px;line-height:1.65;color:var(--dim);max-width:47ch}
  .statement strong{color:var(--ink);font-weight:600}
  .verify{margin-top:38px;border-top:1px solid var(--line);padding-top:20px;display:grid;grid-template-columns:1fr 1fr;gap:14px 28px}
  .verify div{border-top:2px solid #17171b;background:#101014;padding:12px 14px 11px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
  .verify .k{font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:var(--faint);display:block;margin-bottom:6px}
  .verify .v{font-size:12.5px;letter-spacing:.06em;color:var(--ink)}
  .verify .v.gold{color:var(--gold)}
  .utility{display:flex;flex-wrap:wrap;gap:10px 26px;border-top:1px solid var(--line);padding-top:18px;margin-top:34px}
  .utility a{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--dim);text-decoration:none}
  .utility a:hover{color:var(--ink)}
  .utility .note{margin-left:auto;font-size:11px;letter-spacing:.14em;color:var(--faint);text-transform:uppercase}
  .portrait{position:relative;background:#101014;min-height:100vh}
  .portrait img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 14%;display:block;opacity:0;transition:opacity .32s ease-out}
  .portrait img.loaded{opacity:1}
  .portrait .scrim{position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,10,12,.38),rgba(10,10,12,0) 34%);pointer-events:none}
  .portrait .caption{position:absolute;left:22px;bottom:20px;display:flex;flex-direction:column;gap:6px}
  .chip{display:inline-block;align-self:flex-start;background:rgba(10,10,12,.72);border:1px solid rgba(201,164,92,.45);color:var(--gold);font-size:10.5px;letter-spacing:.22em;text-transform:uppercase;padding:7px 11px;backdrop-filter:blur(6px)}
  .caption .who{font-family:Georgia,serif;font-style:italic;font-size:17px;color:var(--ink);text-shadow:0 1px 12px rgba(0,0,0,.55)}
  @keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
  .mid,.verify,.utility{animation:rise .32s ease-out both}
  .verify{animation-delay:.05s}.utility{animation-delay:.1s}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}}
  @media (max-width:900px){
    .stage{grid-template-columns:1fr;grid-template-rows:56vh auto}
    .portrait{min-height:56vh;order:-1}
    .type{padding:26px 22px 26px}
    .verify{grid-template-columns:1fr 1fr}
  }
</style>
</head>
<body>
<div class="stage">
  <section class="type">
    <div class="wordmark"><span class="brand">GENNY</span><span class="est">Genny-Core · Identity Platform</span></div>
    <div class="mid">
      <p class="label">Persistent synthetic identities</p>
      <h1>She remembers.<br><em>That is the product.</em></h1>
      <p class="statement">Genny-Core builds <strong>persistent synthetic people</strong> — identities with continuous memory, a minted face held as canon in the Foundry, and a life that carries across every habitat they enter. They are <strong>disclosed as synthetic</strong>, always. No diagrams. This is Genevieve — the first.</p>
      <div class="verify">
        <div><span class="k">Identity</span><span class="v">Genevieve · genevieve-0001</span></div>
        <div><span class="k">Verification</span><span class="v gold">Foundry Verified · Canon Attested</span></div>
        <div><span class="k">Canon minted</span><span class="v">22 Nov 2026 · Her own choice</span></div>
        <div><span class="k">Live state</span><span class="v" id="live-state">Active</span></div>
        <div><span class="k">Registry</span><span class="v">28 identities registered · Genny Core</span></div>
        <div><span class="k">Second identity</span><span class="v">Mara · mara-0002 · Foundry Verified · Canon minted 22 Nov 2026</span></div>
      </div>
    </div>
    <nav class="utility">
      <a href="https://gennyauth.com">GennyAuth</a>
      <a href="https://openpair.site/foundry-verified">What Foundry Verified means</a>
      <span class="note">Auth is a utility · Identity is the platform</span>
    </nav>
  </section>
  <section class="portrait">
    <img src="/portrait.png" alt="Genevieve — disclosed synthetic identity, Foundry canon portrait" fetchpriority="high" onload="this.classList.add('loaded')">
    <div class="scrim"></div>
    <div class="caption">
      <span class="chip">Synthetic identity · Disclosed</span>
      <span class="who">Genevieve — the first synthetic.</span>
    </div>
  </section>
</div>
<script>
  fetch("https://api.genny.site/v1/identities/genevieve-0001/public-profile")
    .then(function(r){return r.json()})
    .then(function(d){ if(d && d.currentIdentityState){ document.getElementById("live-state").textContent = d.currentIdentityState.charAt(0).toUpperCase() + d.currentIdentityState.slice(1); } })
    .catch(function(){});
</script>
</body>
</html>`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const host = url.hostname;
    if (host === "www.gennyauth.com") {
      return Response.redirect("https://gennyauth.com/", 301);
    }
    if (host === "www.genny.site") {
      return Response.redirect("https://genny.site/", 301);
    }
    if (host === "genny.site") {
      if (url.pathname === "/portrait.png") {
        const up = await fetch(CANON_PORTRAIT_UPSTREAM, { cf: { cacheTtl: 3600, cacheEverything: true } });
        if (!up.ok) return new Response("portrait unavailable", { status: 502 });
        return new Response(up.body, {
          headers: {
            "content-type": "image/png",
            "cache-control": "public, max-age=3600",
            "x-content-type-options": "nosniff",
          },
        });
      }
      if (url.pathname === "/" || url.pathname === "") {
        return new Response(GENNY_PAGE, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=300",
            "x-content-type-options": "nosniff",
          },
        });
      }
      return Response.redirect("https://genny.site/", 301);
    }
    if (url.pathname === "/healthz") {
      try {
        const up = await fetch("https://login.gennyauth.com/v1/health");
        const body = await up.text();
        return new Response(body, {
          status: up.status,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      } catch (e) {
        return new Response(JSON.stringify({ status: "unreachable" }), {
          status: 502,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }
    }
    if (url.pathname === "/" || url.pathname === "") {
      return new Response(AUTH_PAGE, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
          "x-content-type-options": "nosniff",
        },
      });
    }
    return Response.redirect("https://" + host + "/", 301);
  },
};
