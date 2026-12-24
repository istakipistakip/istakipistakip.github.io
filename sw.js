// İşTakip Mobil — çevrimdışı önbellek. Uygulama dosyaları değişince SURUM'u artırın.
// Açılış hızlı olsun diye uygulama dosyaları ÖNCE ÖNBELLEKTEN verilir (internet beklenmez).
// Yeni sürüm (bu dosyadaki SURUM değişince) arka planda indirilir; hazır olunca
// sayfa "Yeni sürüm yüklendi" notunu gösterir.
const SURUM = "istakip-mobil-v502";
const DOSYALAR = ["./", "index.html", "lib/qrcode.min.js", "lib/jszip.min.js", "manifest.json", "leaflet.js", "leaflet.css", "ikon-180.png", "ikon-192.png", "ikon-512.png", "jspdf.min.js", "DejaVuSans-tr.ttf", "DejaVuSans-Bold-tr.ttf", "maplibre-gl.js", "maplibre-gl.css", "leaflet-rotate.js", "pdf.min.js", "pdf.worker.min.js", "iti-cizim.html"];
const KARE = "istakip-kare-1", KARE_MAX = 1500; let kareN = 0;
async function kareKirp(){ if(++kareN % 50) return; const c = await caches.open(KARE), k = await c.keys(); for(let i = 0; i < k.length - KARE_MAX; i++) await c.delete(k[i]); }
self.addEventListener("install", e => {
  // tarayıcının HTTP önbelleği atlanır: yeni sürümün dosyaları gerçekten yeni gelsin
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("istakip-mobil-") && k !== SURUM).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Uygulamanın kendi dosyaları + harita kareleri (ayrı önbellek, sürüm değişince silinmez).
self.addEventListener("fetch", e => {
  if(e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // v369: harita kareleri (uydu / yer adları / sokak) telefonda saklanır — bakılan yerler internete gitmeden gelir
  if((url.hostname === "server.arcgisonline.com" && url.pathname.includes("/tile/")) || url.hostname.endsWith(".tile.openstreetmap.org")){
    e.respondWith((async () => {
      let c = null; try{ c = await caches.open(KARE); const hit = await c.match(url.href); if(hit) return hit; }catch(_){}
      let r; try{ r = await fetch(url.href, { mode: "cors", credentials: "omit" }); }catch(_){ return fetch(e.request); }
      if(r.ok && c){ try{ c.put(url.href, r.clone()).then(kareKirp).catch(() => {}); }catch(_){} }
      return r;
    })()); return;
  }
  if(url.origin !== self.location.origin) return;
  if(url.pathname.endsWith("/erisim.json")) return;   // engel listesi hep güncel okunur
  const sayfa = e.request.mode === "navigate";
  e.respondWith((async () => {
    const c = await caches.open(SURUM);
    const hit = sayfa ? (await c.match("index.html")) || (await c.match("./")) : await c.match(e.request, { ignoreSearch: true });
    if(hit) return hit;
    try{
      const r = await fetch(e.request);
      if(r && r.ok && !sayfa) c.put(e.request, r.clone());
      return r;
    }catch(err){
      return (await c.match("index.html")) || Response.error();
    }
  })());
});
// v461: bildirimler (Günün Özeti 16:30, deneme). İçerik cihaza şifreli gelir; dokununca uygulama açılır.
self.addEventListener("push", e => {
  let d = {}; try{ d = e.data ? e.data.json() : {}; }catch(_){ d = {}; }
  const ozet = String(d.u || "").includes("ozet");
  e.waitUntil(self.registration.showNotification(d.t || "İşTakip", { body: d.b || "", icon: "ikon-192.png", badge: "ikon-192.png", tag: ozet ? "ozet" : "deneme-" + Date.now(), data: d }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const d = e.notification.data || {};
  let url = d.u || "./"; if(d.m) url += (url.includes("?") ? "&" : "?") + "m=" + encodeURIComponent(String(d.m).slice(0, 1000));
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for(const c of cs){ if(c.url.startsWith(self.registration.scope)){ try{ c.postMessage({ bil9: d }); }catch(_){} try{ return await c.focus(); }catch(_){ return; } } }
    return self.clients.openWindow(url);
  })());
});
