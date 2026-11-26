const headers = {
 'content-type': 'text/html;charset=utf-8',
 'cache-control': 'private, no-store',
 'referrer-policy': 'no-referrer',
 'x-content-type-options': 'nosniff',
 'x-robots-tag': 'noindex, nofollow, nosnippet'
};

function contactPage(content,status=200,extraHeaders={}) {
 return new Response(`<!doctype html><html lang="de-AT"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="theme-color" content="#0e2538">
 <title>Kontakt · Foama Wien</title><link rel="icon" type="image/svg+xml" href="/icons/foama-mark.svg">
 <script src="/src/site-theme.js?v=0.12.18"></script>
 <link rel="stylesheet" href="/style.css?v=0.12.18">
 <link rel="stylesheet" href="/site-pages.css?v=0.12.18"></head>
 <body><div class="app site-page site-info-page">
 <header class="header site-header">
  <a class="brand home-brand" href="/" aria-label="Foama Wien Abfahrtsmonitor">
   <img class="brand-mark" src="/icons/foama-mark.svg?v=0.12.18" width="44" height="44" alt="">
   <span class="brand-copy"><strong class="site-brand-name">foama<span class="accent">-wien</span></strong><span class="brand-tagline">Öffis, die du noch erreichst.</span></span>
  </a>
  <a class="small-btn site-header-link" href="/impressum.html">Zum Impressum</a>
 </header>
 <main class="site-prose site-panel"><h1>Kontakt</h1>${content}</main>
 <footer class="site-footer"><nav class="related-apps" aria-label="Weitere Informationen">
  <a href="/willkommen.html">Willkommen bei Foama</a><a href="/licenses.html">Daten &amp; Lizenzen</a>
 </nav></footer></div></body></html>`,
 {status,headers:{...headers,...extraHeaders}});
}

export function imprintContact(request,env) {
 if(request.method!=='POST')return contactPage('<p>Die Kontaktdaten lassen sich im Impressum aufrufen.</p>',405,{allow:'POST'});
 const origin=request.headers.get('origin');
 const site=request.headers.get('sec-fetch-site');
 const mode=request.headers.get('sec-fetch-mode');
 // Require a same-site form activation. Browsers without Fetch Metadata use Origin.
 const sameOrigin=origin===new URL(request.url).origin;
 if((origin&&origin!=='null'&&!sameOrigin)||(site&&site!=='same-origin')||(!site&&!sameOrigin)||
    (mode&&(mode!=='navigate'||request.headers.get('sec-fetch-user')!=='?1'))) {
  return contactPage('<p>Bitte öffne die Kontaktdaten über die Schaltfläche im Impressum.</p>',403);
 }

 let contact;
 try{contact=JSON.parse(env.FOAMA_IMPRINT_CONTACT||'null');}catch{}
 const {phone,email}=contact||{};
 if(typeof phone!=='string'||typeof email!=='string'||!/^\+[1-9]\d{6,14}$/.test(phone)||
    email.length>254||!/^[\w.%+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
  return contactPage('<p>Die Kontaktdaten sind gerade nicht verfügbar. Bitte versuche es später erneut.</p>',503);
 }
 return contactPage(`<dl class="imprint-contacts">
  <dt>Telefon</dt><dd><a href="tel:${phone}">${phone}</a></dd>
  <dt>E-Mail</dt><dd><a href="mailto:${email}">${email}</a></dd>
 </dl>`);
}
