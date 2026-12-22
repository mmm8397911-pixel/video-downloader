// تطبيق «مبروك» على الموبايل: بيشتغل من غير نت، وبيستقبل الصور اللي بتتبعت له من واتساب أو المعرض (مشاركة).
var CACHE = "mabrouk-v12";
var FILES = ["./", "./index.html", "./app-192.png", "./app-512.png", "../icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== "mabrouk-shared"; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  // صور جاية من «مشاركة» (واتساب، المعرض...)
  if (e.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    e.respondWith((async function () {
      var form = await e.request.formData();
      var files = form.getAll("images");
      var c = await caches.open("mabrouk-shared");
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        await c.put("./shared/" + i, new Response(f, { headers: { "Content-Type": f.type || "image/jpeg", "X-Name": encodeURIComponent(f.name || ("photo-" + i + ".jpg")) } }));
      }
      return Response.redirect("./?shared=" + files.length, 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // الصفحة: من النت الأول (عشان التحديثات)، ولو مفيش نت من المحفوظ
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
